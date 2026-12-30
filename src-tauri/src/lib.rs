mod reopen;

use std::{
    collections::{hash_map::DefaultHasher, HashSet},
    fs,
    hash::{Hash, Hasher},
    io::Read,
    path::{Component, Path, PathBuf},
    sync::{
        atomic::{AtomicUsize, Ordering},
        Mutex,
    },
};

use base64::{engine::general_purpose::STANDARD, Engine};
use encoding_rs::{Encoding, EUC_KR, UTF_16BE, UTF_16LE};
use reopen::{OpenDocuments, REOPEN};
use tauri::{Manager, State};
use tauri_plugin_updater::{Update, UpdaterExt};

const MAX_DOCUMENT_BYTES: u64 = 10 * 1024 * 1024;
const MAX_IMAGE_BYTES: u64 = 8 * 1024 * 1024;
const MAX_LIBRARY_FILES: usize = 500;
const MAX_LIBRARY_DEPTH: u32 = 8;
/// Directory entries checked while looking for an image by its name.
const MAX_IMAGE_SCAN: usize = 20_000;
const MAX_SEARCH_HITS: usize = 80;
const MAX_BACKLINKS: usize = 40;
const MAX_HITS_PER_FILE: usize = 5;
/// Characters kept from one note when the folder budget allows it.
const MAX_SEARCH_CHARS: usize = 200_000;
/// Characters kept from one note even in a large folder, until the index budget is spent.
const MIN_INDEXED_CHARS: usize = 80_000;
/// Characters stored for the whole folder. This caps the in-memory search index.
const MAX_INDEX_CHARS: usize = 40_000_000;
const MAX_SEARCH_PREFIX: u64 = 1024 * 1024;
const MAX_PEEK_BYTES: u64 = 48 * 1024;
const MAX_NOTE_TAGS: usize = 24;
const MAX_TAG_CHARS: usize = 48;

/// What a window shows: a note, and the folder in the sidebar.
#[derive(Clone, Default, serde::Serialize, serde::Deserialize)]
struct Shown {
    document: Option<PathBuf>,
    folder: Option<PathBuf>,
}

struct Startup(Mutex<Shown>);
struct ReadyUpdate(std::sync::Mutex<Option<(Update, Vec<u8>)>>);

fn encoding_error() -> String {
    "This document is not UTF-8, UTF-16, or Korean (CP949) text".into()
}

fn decode_with(encoding: &'static Encoding, bytes: &[u8]) -> Result<String, String> {
    let (text, _, had_errors) = encoding.decode(bytes);
    if had_errors {
        return Err(encoding_error());
    }
    Ok(text.into_owned())
}

fn decode_text(bytes: &[u8]) -> Result<String, String> {
    let text = if bytes.starts_with(&[0xEF, 0xBB, 0xBF]) {
        std::str::from_utf8(&bytes[3..])
            .map(|value| value.to_string())
            .map_err(|_| encoding_error())?
    } else if bytes.starts_with(&[0xFF, 0xFE]) {
        decode_with(UTF_16LE, &bytes[2..])?
    } else if bytes.starts_with(&[0xFE, 0xFF]) {
        decode_with(UTF_16BE, &bytes[2..])?
    } else if let Ok(value) = std::str::from_utf8(bytes) {
        value.to_string()
    } else {
        decode_with(EUC_KR, bytes)?
    };
    Ok(text.trim_start_matches('\u{feff}').to_string())
}

fn is_markdown(path: &Path) -> bool {
    path.extension()
        .and_then(|ext| ext.to_str())
        .is_some_and(|ext| ext.eq_ignore_ascii_case("md") || ext.eq_ignore_ascii_case("markdown"))
}

fn read_document_path(path: &Path) -> Result<Document, String> {
    if !is_markdown(path) {
        return Err("Choose a .md or .markdown file".into());
    }
    let stamp = stamp_of(&fs::metadata(path).map_err(|error| error.to_string())?);
    if stamp.len > MAX_DOCUMENT_BYTES {
        return Err("The document exceeds the 10 MB limit".into());
    }
    let bytes = fs::read(path).map_err(|error| error.to_string())?;
    let text = decode_text(&bytes)?;
    let canonical = path.canonicalize().map_err(|error| error.to_string())?;
    Ok(Document {
        name: path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned(),
        path: canonical.to_string_lossy().into_owned(),
        text,
        stamp,
    })
}

fn read_document_link(document: &Path, link: &str) -> Result<Document, String> {
    let link = link.trim();
    let relative = Path::new(link);
    if link.is_empty()
        || link.contains(':')
        || link.starts_with("//")
        || relative.is_absolute()
        || relative
            .components()
            .any(|component| matches!(component, Component::Prefix(_)))
    {
        return Err("Choose a .md or .markdown file".into());
    }
    let parent = document.parent().ok_or("Invalid document path")?;
    read_document_path(&parent.join(link.replace('\\', "/")))
}

fn mime_for(path: &Path) -> Option<&'static str> {
    match path
        .extension()
        .and_then(|ext| ext.to_str())
        .unwrap_or("")
        .to_ascii_lowercase()
        .as_str()
    {
        "png" => Some("image/png"),
        "jpg" | "jpeg" => Some("image/jpeg"),
        "gif" => Some("image/gif"),
        "webp" => Some("image/webp"),
        "avif" => Some("image/avif"),
        "bmp" => Some("image/bmp"),
        // Shown through <img>, where an SVG cannot run scripts or load files.
        "svg" => Some("image/svg+xml"),
        _ => None,
    }
}

/// Images load from the note's folder. When the note is inside the folder open
/// in the viewer, they may come from anywhere in that folder.
fn resolve_image(
    document: &Path,
    image_path: &str,
    library: Option<&Path>,
) -> Result<PathBuf, String> {
    if !is_markdown(document) || image_path.contains(':') || Path::new(image_path).is_absolute() {
        return Err("Invalid image path".into());
    }
    let base = document
        .canonicalize()
        .map_err(|error| error.to_string())?
        .parent()
        .ok_or("Invalid document path")?
        .to_path_buf();
    let relative = PathBuf::from(image_path.replace('\\', "/"));
    if relative
        .components()
        .any(|component| matches!(component, Component::Prefix(_) | Component::RootDir))
    {
        return Err("Invalid image path".into());
    }
    let allowed = library
        .and_then(|root| root.canonicalize().ok())
        .filter(|root| base.starts_with(root))
        .unwrap_or_else(|| base.clone());
    let image = base
        .join(relative)
        .canonicalize()
        .map_err(|error| error.to_string())?;
    if !image.starts_with(&allowed) {
        return Err("Image is outside the document folder".into());
    }
    if mime_for(&image).is_none() {
        return Err("Unsupported image type".into());
    }
    Ok(image)
}

/// `![[photo.png]]` names an image that may sit in another folder, such as
/// `attachments`. The match closest to the top of the opened folder wins.
fn find_image_by_name(library: &Path, name: &str) -> Option<PathBuf> {
    let wanted = name.to_lowercase();
    if wanted.contains(['/', '\\', ':']) || mime_for(Path::new(&wanted)).is_none() {
        return None;
    }
    let mut folders = vec![library.canonicalize().ok()?];
    let mut visited = 0;
    for _ in 0..=MAX_LIBRARY_DEPTH {
        let mut deeper = Vec::new();
        for folder in folders {
            let Ok(entries) = fs::read_dir(&folder) else {
                continue;
            };
            let mut entries: Vec<_> = entries.filter_map(Result::ok).collect();
            entries.sort_by_key(|entry| entry.file_name());
            for entry in entries {
                visited += 1;
                if visited > MAX_IMAGE_SCAN {
                    return None;
                }
                let name = entry.file_name().to_string_lossy().into_owned();
                match entry.file_type() {
                    Ok(kind) if kind.is_file() && name.to_lowercase() == wanted => {
                        return Some(entry.path());
                    }
                    Ok(kind) if kind.is_dir() && !skip_directory(&name) => {
                        deeper.push(entry.path());
                    }
                    _ => {}
                }
            }
        }
        folders = deeper;
    }
    None
}

fn skip_directory(name: &str) -> bool {
    name.starts_with('.')
        || matches!(
            name.to_ascii_lowercase().as_str(),
            "node_modules" | "target" | "dist"
        )
}

struct WalkState {
    truncated: bool,
    file_limit: bool,
    depth_limit: bool,
}

struct CollectedLibrary {
    root: PathBuf,
    paths: Vec<PathBuf>,
    truncated: bool,
    file_limit: bool,
    depth_limit: bool,
}

fn list_library(directory: &Path) -> Result<LibraryListing, String> {
    let collected = collect_markdown(directory)?;
    let files = collected
        .paths
        .iter()
        .map(|path| file_with_title(&collected.root, path))
        .collect();
    Ok(LibraryListing {
        root: collected.root.to_string_lossy().into_owned(),
        files,
        truncated: collected.truncated,
        file_limit: collected.file_limit,
        depth_limit: collected.depth_limit,
    })
}

fn collect_markdown(directory: &Path) -> Result<CollectedLibrary, String> {
    let root = directory
        .canonicalize()
        .map_err(|error| error.to_string())?;
    if !root.is_dir() {
        return Err("Choose a folder".into());
    }
    let mut paths = Vec::new();
    let mut seen = HashSet::new();
    let mut state = WalkState {
        truncated: false,
        file_limit: false,
        depth_limit: false,
    };
    walk_library(&root, &root, 0, &mut paths, &mut seen, &mut state)?;
    paths.sort_by(|left, right| {
        relative_path(&root, left)
            .to_lowercase()
            .cmp(&relative_path(&root, right).to_lowercase())
    });
    Ok(CollectedLibrary {
        root,
        paths,
        truncated: state.truncated,
        file_limit: state.file_limit,
        depth_limit: state.depth_limit,
    })
}

fn walk_library(
    root: &Path,
    directory: &Path,
    depth: u32,
    files: &mut Vec<PathBuf>,
    seen: &mut HashSet<PathBuf>,
    state: &mut WalkState,
) -> Result<(), String> {
    if files.len() >= MAX_LIBRARY_FILES {
        state.truncated = true;
        state.file_limit = true;
        return Ok(());
    }
    if depth > MAX_LIBRARY_DEPTH {
        state.truncated = true;
        state.depth_limit = true;
        return Ok(());
    }
    let canonical = match directory.canonicalize() {
        Ok(path) if path.starts_with(root) && seen.insert(path.clone()) => path,
        _ => return Ok(()),
    };
    let entries = match fs::read_dir(&canonical) {
        Ok(entries) => entries,
        Err(error) if depth == 0 => return Err(error.to_string()),
        Err(_) => return Ok(()),
    };
    let mut paths: Vec<_> = entries.filter_map(Result::ok).collect();
    paths.sort_by_key(|entry| entry.file_name());
    for entry in paths {
        if files.len() >= MAX_LIBRARY_FILES {
            state.truncated = true;
            state.file_limit = true;
            break;
        }
        let name = entry.file_name();
        let name = name.to_string_lossy();
        if skip_directory(&name) {
            continue;
        }
        let path = entry.path();
        let Ok(file_type) = entry.file_type() else {
            continue;
        };
        if file_type.is_symlink() {
            let Ok(target) = path.canonicalize() else {
                continue;
            };
            if !target.starts_with(root) {
                continue;
            }
            if target.is_dir() {
                walk_library(root, &target, depth + 1, files, seen, state)?;
            } else if is_markdown(&target) {
                files.push(target);
            }
            continue;
        }
        if file_type.is_dir() {
            walk_library(root, &path, depth + 1, files, seen, state)?;
        } else if file_type.is_file() && is_markdown(&path) {
            let Ok(canonical_file) = path.canonicalize() else {
                continue;
            };
            if canonical_file.starts_with(root) {
                files.push(canonical_file);
            }
        }
    }
    Ok(())
}

fn relative_path(root: &Path, path: &Path) -> String {
    path.strip_prefix(root)
        .unwrap_or(path)
        .to_string_lossy()
        .replace('\\', "/")
}

fn library_file(
    root: &Path,
    path: &Path,
    title: String,
    tags: Vec<String>,
    aliases: Vec<String>,
) -> LibraryFile {
    LibraryFile {
        name: path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned(),
        path: path.to_string_lossy().into_owned(),
        relative: relative_path(root, path),
        title,
        tags,
        aliases,
    }
}

fn file_with_title(root: &Path, path: &Path) -> LibraryFile {
    let (title, tags, aliases) = note_meta_at(path);
    library_file(root, path, title, tags, aliases)
}

struct FolderIndex {
    root: PathBuf,
    signature: u64,
    listing: LibraryListing,
    texts: Vec<Option<String>>,
    partial_index: bool,
}

struct TextCache {
    slot: Mutex<Option<FolderIndex>>,
    reads: AtomicUsize,
}

impl Default for TextCache {
    fn default() -> Self {
        Self {
            slot: Mutex::new(None),
            reads: AtomicUsize::new(0),
        }
    }
}

fn content_signature(paths: &[PathBuf]) -> u64 {
    let mut hasher = DefaultHasher::new();
    paths.len().hash(&mut hasher);
    for path in paths {
        path.hash(&mut hasher);
        match fs::metadata(path) {
            Ok(meta) => {
                meta.len().hash(&mut hasher);
                let modified = meta
                    .modified()
                    .ok()
                    .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
                    .map(|duration| duration.as_nanos())
                    .unwrap_or(0);
                modified.hash(&mut hasher);
            }
            Err(_) => 0u64.hash(&mut hasher),
        }
    }
    hasher.finish()
}

/// Search and backlinks reuse this until a note's path, size, or modification time changes.
fn with_folder_index<T>(
    cache: &TextCache,
    directory: &Path,
    visit: impl FnOnce(&LibraryListing, &[Option<String>], bool) -> T,
) -> Result<T, String> {
    let collected = collect_markdown(directory)?;
    let signature = content_signature(&collected.paths);
    let mut slot = cache
        .slot
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let current = matches!(
        slot.as_ref(),
        Some(saved) if saved.root == collected.root && saved.signature == signature
    );
    if !current {
        let mut files = Vec::with_capacity(collected.paths.len());
        let mut texts = Vec::with_capacity(collected.paths.len());
        let mut budget = MAX_INDEX_CHARS;
        let mut partial_index = false;
        let count = collected.paths.len();
        for (index, path) in collected.paths.iter().enumerate() {
            cache.reads.fetch_add(1, Ordering::Relaxed);
            let read = read_search_text(path);
            let (title, tags, aliases) = read
                .as_ref()
                .map(|note| note_meta(&note.text))
                .unwrap_or_else(|| (String::new(), Vec::new(), Vec::new()));
            let stored = read.map(|note| {
                let limit = indexed_limit(budget, count.saturating_sub(index));
                let full_count = note.text.chars().count();
                let kept = take_chars(note.text, limit);
                if note.cut || kept.chars().count() < full_count {
                    partial_index = true;
                }
                budget = budget.saturating_sub(kept.chars().count());
                kept
            });
            texts.push(stored);
            files.push(library_file(&collected.root, path, title, tags, aliases));
        }
        let root_name = collected.root.to_string_lossy().into_owned();
        *slot = Some(FolderIndex {
            root: collected.root,
            signature,
            listing: LibraryListing {
                root: root_name,
                files,
                truncated: collected.truncated,
                file_limit: collected.file_limit,
                depth_limit: collected.depth_limit,
            },
            texts,
            partial_index,
        });
    }
    let saved = slot.as_ref().expect("folder index");
    Ok(visit(&saved.listing, &saved.texts, saved.partial_index))
}

fn note_meta_at(path: &Path) -> (String, Vec<String>, Vec<String>) {
    let Ok(file) = fs::File::open(path) else {
        return (String::new(), Vec::new(), Vec::new());
    };
    let mut bytes = Vec::new();
    if file.take(16 * 1024).read_to_end(&mut bytes).is_err() {
        return (String::new(), Vec::new(), Vec::new());
    }
    let text = if bytes.len() == 16 * 1024 {
        decode_truncated(&bytes)
    } else {
        decode_text(&bytes).ok()
    };
    text.map(|value| note_meta(&value))
        .unwrap_or_else(|| (String::new(), Vec::new(), Vec::new()))
}

struct NoteMatter {
    title: Option<String>,
    tags: Vec<String>,
    aliases: Vec<String>,
}

fn note_meta(text: &str) -> (String, Vec<String>, Vec<String>) {
    if let Some((matter, body)) = valid_front_matter(text) {
        let title = matter
            .title
            .map(|value| clean_title(&value))
            .or_else(|| first_heading(body))
            .unwrap_or_default();
        return (title, matter.tags, matter.aliases);
    }
    (
        first_heading(text).unwrap_or_default(),
        Vec::new(),
        Vec::new(),
    )
}

fn valid_front_matter(text: &str) -> Option<(NoteMatter, &str)> {
    let body = text
        .strip_prefix("---\r\n")
        .or_else(|| text.strip_prefix("---\n"))?;
    let mut offset = 0;
    for line in body.split_inclusive('\n') {
        let content = line.trim_end_matches(['\r', '\n']);
        if content == "---" {
            let block = &body[..offset];
            if let Some(matter) = parse_front_matter(block) {
                return Some((matter, &body[offset + line.len()..]));
            }
            return None;
        }
        offset += line.len();
    }
    None
}

/// Front matter is a list of `key: value` lines. Only the title, tags, and
/// aliases are read. Comments, nested values, and lists under other keys are
/// skipped, and a line that cannot be YAML makes the block invalid.
fn parse_front_matter(block: &str) -> Option<NoteMatter> {
    #[derive(Clone, Copy, PartialEq)]
    enum List {
        None,
        Tags,
        Aliases,
    }
    let mut title = None;
    let mut tags = Vec::new();
    let mut aliases = Vec::new();
    let mut seen = HashSet::new();
    let mut alias_seen = HashSet::new();
    let mut open_list = List::None;
    let mut started = false;
    let mut lines = block.lines();
    while let Some(line) = lines.next() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        if started {
            if let Some(item) = list_item(line) {
                match open_list {
                    List::Tags => add_tag(&mut tags, &mut seen, &item),
                    List::Aliases => add_tag(&mut aliases, &mut alias_seen, &item),
                    List::None => {}
                }
                continue;
            }
            if line.starts_with([' ', '\t']) {
                continue;
            }
        }
        let (key, raw) = line.split_once(':')?;
        if !key.starts_with(|ch: char| ch.is_alphanumeric() || ch == '_')
            || !key
                .chars()
                .all(|ch| ch.is_alphanumeric() || matches!(ch, '_' | '.' | ' ' | '-'))
        {
            return None;
        }
        started = true;
        open_list = List::None;
        let key = key.trim_end().to_lowercase();
        let mut raw = raw.trim().to_string();
        // The value of an unfinished `[` or `{` runs on until its closing bracket.
        let closer = match raw.chars().next() {
            Some('[') => Some(']'),
            Some('{') => Some('}'),
            _ => None,
        };
        if let Some(closer) = closer {
            while !raw.ends_with(closer) {
                let next = lines.next()?.trim();
                if !next.is_empty() {
                    raw.push(' ');
                    raw.push_str(next);
                }
            }
        }
        let list = match key.as_str() {
            "tags" | "tag" => List::Tags,
            "aliases" | "alias" => List::Aliases,
            _ => List::None,
        };
        if raw.is_empty() {
            open_list = list;
            continue;
        }
        // `title: >` starts a block of text. It is not a title.
        let block_text = matches!(raw.as_str(), ">" | "|" | ">-" | "|-" | ">+" | "|+");
        if key == "title" && title.is_none() && !block_text {
            title = Some(unquote(&raw)).filter(|value| !value.is_empty());
        }
        for part in split_tag_value(&raw) {
            match list {
                List::Tags => add_tag(&mut tags, &mut seen, &part),
                List::Aliases => add_tag(&mut aliases, &mut alias_seen, &part),
                List::None => {}
            }
        }
    }
    Some(NoteMatter {
        title,
        tags,
        aliases,
    })
}

fn list_item(line: &str) -> Option<String> {
    let rest = line.trim().strip_prefix('-')?;
    (rest.is_empty() || rest.starts_with(char::is_whitespace)).then(|| unquote(rest.trim()))
}

fn add_tag(tags: &mut Vec<String>, seen: &mut HashSet<String>, value: &str) {
    if tags.len() >= MAX_NOTE_TAGS {
        return;
    }
    let collapsed = value.split_whitespace().collect::<Vec<_>>().join(" ");
    if collapsed.is_empty() || collapsed.chars().count() > MAX_TAG_CHARS {
        return;
    }
    if !seen.insert(collapsed.to_lowercase()) {
        return;
    }
    tags.push(collapsed);
}

fn split_tag_value(value: &str) -> Vec<String> {
    let trimmed = value.trim();
    let (inner, bracketed) =
        if trimmed.len() >= 2 && trimmed.starts_with('[') && trimmed.ends_with(']') {
            (trimmed[1..trimmed.len() - 1].trim(), true)
        } else {
            (trimmed, false)
        };
    if !bracketed {
        if let Some(body) = quoted_body(inner) {
            return vec![body.to_string()];
        }
    }
    split_commas(inner)
        .into_iter()
        .map(|part| unquote(part.trim()))
        .filter(|part| !part.is_empty())
        .collect()
}

fn quoted_body(value: &str) -> Option<&str> {
    let quote = value.chars().next()?;
    if quote != '"' && quote != '\'' {
        return None;
    }
    if value.chars().count() < 2 || !value.ends_with(quote) {
        return None;
    }
    let inner = &value[quote.len_utf8()..value.len() - quote.len_utf8()];
    if inner.contains(quote) {
        return None;
    }
    Some(inner)
}

fn split_commas(value: &str) -> Vec<&str> {
    let mut parts = Vec::new();
    let mut start = 0;
    let mut quote: Option<char> = None;
    for (index, ch) in value.char_indices() {
        if let Some(open) = quote {
            if ch == open {
                quote = None;
            }
            continue;
        }
        if ch == '"' || ch == '\'' {
            quote = Some(ch);
            continue;
        }
        if ch == ',' {
            parts.push(&value[start..index]);
            start = index + ch.len_utf8();
        }
    }
    parts.push(&value[start..]);
    parts
}

fn unquote(value: &str) -> String {
    let bytes = value.as_bytes();
    if bytes.len() >= 2 {
        let quote = bytes[0];
        if (quote == b'"' || quote == b'\'') && bytes[bytes.len() - 1] == quote {
            return value[1..value.len() - 1].to_string();
        }
    }
    value.to_string()
}

fn clean_title(value: &str) -> String {
    let collapsed = value.split_whitespace().collect::<Vec<_>>().join(" ");
    if collapsed.chars().count() <= 120 {
        return collapsed;
    }
    let mut owned = collapsed.chars().take(119).collect::<String>();
    owned.push('…');
    owned
}

fn first_heading(text: &str) -> Option<String> {
    let lines: Vec<&str> = text.lines().collect();
    let mut fence: Option<(char, usize)> = None;
    let mut index = 0;
    while index < lines.len() {
        let line = lines[index];
        if let Some((marker, length)) = fence_marker(line) {
            let rest = line.trim_start_matches(' ');
            let tail: String = rest.chars().skip(length).collect();
            match fence {
                None => fence = Some((marker, length)),
                Some((open, open_length))
                    if open == marker && length >= open_length && tail.trim().is_empty() =>
                {
                    fence = None;
                }
                _ => {}
            }
            index += 1;
            continue;
        }
        if fence.is_none() {
            if let Some(heading) = atx_heading(line) {
                return Some(heading);
            }
            if index + 1 < lines.len() {
                if let Some(heading) = setext_heading(line, lines[index + 1]) {
                    return Some(heading);
                }
            }
        }
        index += 1;
    }
    None
}

fn atx_heading(line: &str) -> Option<String> {
    let rest = line.trim_start_matches(' ');
    if line.len() - rest.len() > 3 || !rest.starts_with('#') {
        return None;
    }
    let hashes = rest.chars().take_while(|ch| *ch == '#').count();
    if !(1..=6).contains(&hashes) {
        return None;
    }
    let after = rest.chars().nth(hashes)?;
    if after != ' ' && after != '\t' {
        return None;
    }
    let heading = strip_atx_closing(rest[hashes..].trim());
    if heading.is_empty() {
        return None;
    }
    Some(clean_title(heading))
}

/// Closing `#` runs count only when whitespace comes before them, matching
/// CommonMark and `docs/note-model.js`.
fn strip_atx_closing(heading: &str) -> &str {
    let trimmed = heading.trim();
    let bytes = trimmed.as_bytes();
    let mut end = bytes.len();
    while end > 0 && bytes[end - 1] == b'#' {
        end -= 1;
    }
    if end == bytes.len() || end == 0 {
        return trimmed;
    }
    if trimmed[..end]
        .chars()
        .next_back()
        .is_some_and(|ch| ch.is_whitespace())
    {
        return trimmed[..end].trim_end();
    }
    trimmed
}

fn setext_heading(line: &str, underline: &str) -> Option<String> {
    let indent = line.len() - line.trim_start_matches(' ').len();
    let text = line.trim();
    if indent >= 4 || text.is_empty() {
        return None;
    }
    let first = text.chars().next()?;
    if matches!(first, '#' | '>' | '-' | '*' | '+' | '`' | '|') {
        return None;
    }
    let marks = underline.trim();
    let mark_indent = underline.len() - underline.trim_start_matches(' ').len();
    if mark_indent > 3 || marks.is_empty() {
        return None;
    }
    if marks.chars().all(|ch| ch == '=') {
        return Some(clean_title(text));
    }
    None
}

fn indexed_limit(budget: usize, files_left: usize) -> usize {
    if budget == 0 || files_left == 0 {
        return 0;
    }
    let share = budget / files_left;
    let floor = share.min(MIN_INDEXED_CHARS);
    let reserved = floor.saturating_mul(files_left.saturating_sub(1));
    budget
        .saturating_sub(reserved)
        .max(floor.min(budget))
        .min(MAX_SEARCH_CHARS)
}

fn take_chars(text: String, limit: usize) -> String {
    if text.chars().count() <= limit {
        return text;
    }
    text.chars().take(limit).collect()
}

struct SearchText {
    text: String,
    cut: bool,
}

fn read_search_text(path: &Path) -> Option<SearchText> {
    let metadata = fs::metadata(path).ok()?;
    if !metadata.is_file() || metadata.len() > MAX_DOCUMENT_BYTES {
        return None;
    }
    let file = fs::File::open(path).ok()?;
    let mut bytes = Vec::new();
    let prefix_cut = metadata.len() > MAX_SEARCH_PREFIX;
    file.take(MAX_SEARCH_PREFIX).read_to_end(&mut bytes).ok()?;
    let text = if prefix_cut {
        decode_truncated(&bytes)?
    } else {
        decode_text(&bytes).ok()?
    };
    let count = text.chars().count();
    Some(SearchText {
        text: text.chars().take(MAX_SEARCH_CHARS).collect(),
        cut: prefix_cut || count > MAX_SEARCH_CHARS,
    })
}

fn utf8_trimmed(bytes: &[u8]) -> Option<&str> {
    let mut end = bytes.len();
    for _ in 0..4 {
        if let Ok(text) = std::str::from_utf8(&bytes[..end]) {
            return Some(text);
        }
        if end == 0 {
            break;
        }
        end -= 1;
    }
    None
}

fn decode_truncated(bytes: &[u8]) -> Option<String> {
    if bytes.starts_with(&[0xEF, 0xBB, 0xBF]) {
        return utf8_trimmed(&bytes[3..]).map(str::to_string);
    }
    if bytes.starts_with(&[0xFF, 0xFE]) || bytes.starts_with(&[0xFE, 0xFF]) {
        let end = bytes.len() - (bytes.len() % 2);
        return (end >= 2)
            .then(|| decode_text(&bytes[..end]).ok())
            .flatten();
    }
    if let Some(text) = utf8_trimmed(bytes) {
        return Some(text.to_string());
    }
    let mut end = bytes.len();
    for _ in 0..2 {
        if let Ok(text) = decode_with(EUC_KR, &bytes[..end]) {
            return Some(text);
        }
        if end == 0 {
            break;
        }
        end -= 1;
    }
    None
}

fn lowercase_chars(value: &str) -> Vec<char> {
    value.chars().flat_map(char::to_lowercase).collect()
}

fn line_snippet(text: &str, byte_index: usize) -> (usize, String) {
    let line = text[..byte_index]
        .bytes()
        .filter(|byte| *byte == b'\n')
        .count()
        + 1;
    let line_start = text[..byte_index]
        .rfind('\n')
        .map(|index| index + 1)
        .unwrap_or(0);
    let line_end = text[byte_index..]
        .find('\n')
        .map(|index| byte_index + index)
        .unwrap_or(text.len());
    let raw = &text[line_start..line_end];
    let chars: Vec<char> = raw.chars().collect();
    let snippet = if chars.len() <= 160 {
        raw.trim().to_string()
    } else {
        let at = text[line_start..byte_index].chars().count();
        let start = at.saturating_sub(50);
        let end = (at + 80).min(chars.len());
        let mut owned = String::new();
        if start > 0 {
            owned.push('…');
        }
        owned.extend(chars[start..end].iter());
        if end < chars.len() {
            owned.push('…');
        }
        owned
    };
    (line, snippet)
}

fn find_in_text(text: &str, needle: &[char]) -> Vec<(usize, String)> {
    if needle.is_empty() {
        return Vec::new();
    }
    let chars: Vec<(usize, char)> = text.char_indices().collect();
    let mut folded = Vec::new();
    for (index, (_, ch)) in chars.iter().enumerate() {
        for lower in ch.to_lowercase() {
            folded.push((index, lower));
        }
    }
    let mut matches = Vec::new();
    let mut cursor = 0;
    while matches.len() < MAX_HITS_PER_FILE && cursor + needle.len() <= folded.len() {
        let matched = folded[cursor..cursor + needle.len()]
            .iter()
            .zip(needle.iter())
            .all(|(item, expected)| item.1 == *expected);
        if matched {
            let byte = chars[folded[cursor].0].0;
            matches.push(line_snippet(text, byte));
            cursor += needle.len();
        } else {
            cursor += 1;
        }
    }
    matches
}

fn search_in_library(
    directory: &Path,
    query: &str,
    cache: &TextCache,
) -> Result<SearchReport, String> {
    let query = query.trim();
    if query.chars().count() < 2 {
        return Ok(SearchReport {
            hits: Vec::new(),
            hit_limit: false,
            partial_index: false,
        });
    }
    let needle = lowercase_chars(query);
    with_folder_index(cache, directory, |listing, texts, partial_index| {
        let mut hits = Vec::new();
        let mut hit_limit = false;
        for (file, text) in listing.files.iter().zip(texts.iter()) {
            if hits.len() >= MAX_SEARCH_HITS {
                hit_limit = true;
                break;
            }
            let Some(text) = text else {
                continue;
            };
            for (line, snippet) in find_in_text(text, &needle) {
                if hits.len() >= MAX_SEARCH_HITS {
                    hit_limit = true;
                    break;
                }
                hits.push(SearchHit {
                    path: file.path.clone(),
                    relative: file.relative.clone(),
                    line,
                    snippet,
                });
            }
            if hit_limit {
                break;
            }
        }
        SearchReport {
            hits,
            hit_limit,
            partial_index,
        }
    })
}

fn strip_md_ext(value: &str) -> &str {
    for extension in [".markdown", ".md"] {
        // `get` is None inside a multi-byte character, as in `회의록 2026`.
        let split = value.len().saturating_sub(extension.len());
        if value
            .get(split..)
            .is_some_and(|tail| tail.eq_ignore_ascii_case(extension))
        {
            return &value[..split];
        }
    }
    value
}

fn normalize_wiki_target(value: &str) -> String {
    let mut text = value.trim().replace('\\', "/");
    while let Some(stripped) = text.strip_prefix("./") {
        text = stripped.to_string();
    }
    text
}

struct WikiResolution {
    index: usize,
    /// Shown by the viewer page. Here only the shared fixtures check it.
    #[cfg_attr(not(test), allow(dead_code))]
    ambiguous: bool,
}

fn wiki_choice(
    files: &[LibraryFile],
    from_relative: &str,
    matches: Vec<usize>,
) -> Option<WikiResolution> {
    if matches.is_empty() {
        return None;
    }
    if matches.len() == 1 {
        return Some(WikiResolution {
            index: matches[0],
            ambiguous: false,
        });
    }
    let from_dir = from_relative
        .rsplit_once('/')
        .map(|(dir, _)| dir)
        .unwrap_or("");
    let same: Vec<usize> = matches
        .iter()
        .copied()
        .filter(|index| {
            let relative = files[*index].relative.replace('\\', "/");
            let dir = relative.rsplit_once('/').map(|(dir, _)| dir).unwrap_or("");
            dir == from_dir
        })
        .collect();
    let pool = if same.is_empty() { &matches } else { &same };
    let index = pool.iter().copied().min_by(|left, right| {
        let left_name = &files[*left].relative;
        let right_name = &files[*right].relative;
        left_name
            .len()
            .cmp(&right_name.len())
            .then(left_name.cmp(right_name))
    })?;
    Some(WikiResolution {
        index,
        ambiguous: pool.len() > 1,
    })
}

fn resolve_wiki(
    files: &[LibraryFile],
    from_relative: &str,
    target: &str,
) -> Option<WikiResolution> {
    let wanted = normalize_wiki_target(target);
    if wanted.is_empty() {
        return None;
    }
    let wanted_key = strip_md_ext(&wanted).to_lowercase();
    if wanted.contains('/') {
        let exact: Vec<usize> = files
            .iter()
            .enumerate()
            .filter_map(|(index, file)| {
                (file.relative.replace('\\', "/") == wanted).then_some(index)
            })
            .collect();
        let matches = if exact.is_empty() {
            files
                .iter()
                .enumerate()
                .filter_map(|(index, file)| {
                    let relative = file.relative.replace('\\', "/");
                    (strip_md_ext(&relative).to_lowercase() == wanted_key).then_some(index)
                })
                .collect()
        } else {
            exact
        };
        return wiki_choice(files, from_relative, matches);
    }
    let base = wanted_key;
    let mut matches: Vec<usize> = files
        .iter()
        .enumerate()
        .filter_map(|(index, file)| {
            (strip_md_ext(&file.name).to_lowercase() == base).then_some(index)
        })
        .collect();
    if matches.is_empty() {
        matches = files
            .iter()
            .enumerate()
            .filter_map(|(index, file)| {
                file.aliases
                    .iter()
                    .any(|alias| alias.to_lowercase() == base)
                    .then_some(index)
            })
            .collect();
    }
    wiki_choice(files, from_relative, matches)
}

fn mask_inline_code(line: &str) -> String {
    let bytes = line.as_bytes();
    let mut masked = vec![0u8; bytes.len()];
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'`' {
            let mut ticks = 1;
            while index + ticks < bytes.len() && bytes[index + ticks] == b'`' {
                ticks += 1;
            }
            let mut cursor = index + ticks;
            let mut closed = None;
            while cursor < bytes.len() {
                if bytes[cursor] == b'`' {
                    let mut close = 1;
                    while cursor + close < bytes.len() && bytes[cursor + close] == b'`' {
                        close += 1;
                    }
                    if close == ticks {
                        closed = Some(cursor + close);
                        break;
                    }
                    cursor += close;
                    continue;
                }
                cursor += 1;
            }
            if let Some(end) = closed {
                masked[index..end].fill(b' ');
                index = end;
                continue;
            }
        }
        masked[index] = bytes[index];
        index += 1;
    }
    String::from_utf8(masked).unwrap_or_else(|_| line.to_string())
}

fn fence_marker(line: &str) -> Option<(char, usize)> {
    let rest = line.trim_start_matches(' ');
    if line.len() - rest.len() > 3 {
        return None;
    }
    let marker = rest.chars().next()?;
    if marker != '`' && marker != '~' {
        return None;
    }
    let length = rest.chars().take_while(|ch| *ch == marker).count();
    (length >= 3).then_some((marker, length))
}

fn is_local_image(target: &str) -> bool {
    let normalized = target.replace('\\', "/");
    let lower = normalized.to_lowercase();
    [
        ".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".bmp", ".svg",
    ]
    .iter()
    .any(|extension| lower.ends_with(extension))
}

struct NoteLink {
    line: usize,
    target: String,
    /// A relative Markdown link. It is resolved from the note, not by name.
    path: bool,
    snippet: String,
}

fn percent_decode(value: &str) -> String {
    let bytes = value.as_bytes();
    let mut decoded = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'%' {
            let digit = |at: usize| {
                bytes
                    .get(at)
                    .and_then(|byte| (*byte as char).to_digit(16))
                    .map(|digit| digit as u8)
            };
            let (Some(high), Some(low)) = (digit(index + 1), digit(index + 2)) else {
                return value.to_string();
            };
            decoded.push(high * 16 + low);
            index += 3;
        } else {
            decoded.push(bytes[index]);
            index += 1;
        }
    }
    String::from_utf8(decoded).unwrap_or_else(|_| value.to_string())
}

/// The destination of a Markdown link, given the text right after `](`.
fn link_destination(rest: &str) -> &str {
    let rest = rest.trim_start_matches([' ', '\t']);
    if let Some(inner) = rest.strip_prefix('<') {
        return inner.find('>').map_or("", |end| &inner[..end]);
    }
    let mut depth = 0;
    for (index, ch) in rest.char_indices() {
        match ch {
            ' ' | '\t' => return &rest[..index],
            '(' => depth += 1,
            ')' if depth == 0 => return &rest[..index],
            ')' => depth -= 1,
            _ => {}
        }
    }
    ""
}

/// The note path in a Markdown link, or None when the link leaves the folder.
fn note_path(destination: &str) -> Option<String> {
    let path = destination.split(['?', '#']).next().unwrap_or("");
    let path = percent_decode(path).replace('\\', "/").trim().to_string();
    let note = !path.starts_with('/') && !path.contains(':') && is_markdown(Path::new(&path));
    note.then_some(path)
}

fn note_links(text: &str) -> Vec<NoteLink> {
    let mut links = Vec::new();
    let mut fence: Option<(char, usize)> = None;
    for (number, line) in text.lines().enumerate() {
        if let Some((marker, length)) = fence_marker(line) {
            let rest = line.trim_start_matches(' ');
            let tail = rest.chars().skip(length).collect::<String>();
            match fence {
                None => fence = Some((marker, length)),
                Some((open, open_length))
                    if open == marker && length >= open_length && tail.trim().is_empty() =>
                {
                    fence = None;
                }
                _ => {}
            }
            continue;
        }
        if fence.is_some() || !(line.contains("[[") || line.contains("](")) {
            continue;
        }
        let masked = mask_inline_code(line);
        let bytes = masked.as_bytes();
        let mut push = |target: String, path: bool| {
            let trimmed = line.trim();
            let snippet = if trimmed.chars().count() <= 160 {
                trimmed.to_string()
            } else {
                let mut owned = trimmed.chars().take(157).collect::<String>();
                owned.push('…');
                owned
            };
            links.push(NoteLink {
                line: number + 1,
                target,
                path,
                snippet,
            });
        };
        let mut index = 0;
        while index + 1 < bytes.len() {
            if bytes[index] == b'[' && bytes[index + 1] == b'[' {
                if let Some(end) = masked[index + 2..].find("]]") {
                    let raw = &masked[index + 2..index + 2 + end];
                    let head = raw.split('|').next().unwrap_or(raw);
                    let target = head.split('#').next().unwrap_or(head).trim();
                    let image = index > 0 && bytes[index - 1] == b'!' && is_local_image(target);
                    if !target.is_empty() && !image {
                        push(target.to_string(), false);
                    }
                    index += 2 + end + 2;
                    continue;
                }
            }
            if bytes[index] == b']' && bytes[index + 1] == b'(' {
                if let Some(target) = note_path(link_destination(&masked[index + 2..])) {
                    push(target, true);
                }
                index += 2;
                continue;
            }
            index += 1;
        }
    }
    links
}

/// Joins a relative link to the folder of `from_relative`. A link that climbs
/// out of the opened folder is None.
fn resolve_relative(from_relative: &str, link: &str) -> Option<String> {
    let from = from_relative.replace('\\', "/");
    let mut stack: Vec<&str> = from.split('/').filter(|part| !part.is_empty()).collect();
    stack.pop();
    for part in link.split(['/', '\\']) {
        match part {
            "" | "." => {}
            ".." => {
                stack.pop()?;
            }
            _ if part.contains(':') => return None,
            _ => stack.push(part),
        }
    }
    Some(stack.join("/"))
}

fn resolve_note_link(files: &[LibraryFile], from_relative: &str, link: &NoteLink) -> Option<usize> {
    if !link.path {
        return resolve_wiki(files, from_relative, &link.target).map(|found| found.index);
    }
    let wanted = resolve_relative(from_relative, &link.target)?;
    let key = wanted.to_lowercase();
    files
        .iter()
        .position(|file| file.relative == wanted)
        .or_else(|| {
            files
                .iter()
                .position(|file| file.relative.to_lowercase() == key)
        })
}

fn backlinks_for(
    directory: &Path,
    document: &Path,
    cache: &TextCache,
) -> Result<BacklinkReport, String> {
    let document = document.canonicalize().map_err(|error| error.to_string())?;
    with_folder_index(cache, directory, |listing, texts, _partial| {
        let Some(current) = listing
            .files
            .iter()
            .position(|file| Path::new(&file.path) == document)
        else {
            return BacklinkReport {
                hits: Vec::new(),
                hit_limit: false,
            };
        };
        let mut hits = Vec::new();
        let mut hit_limit = false;
        for (index, file) in listing.files.iter().enumerate() {
            if hits.len() >= MAX_BACKLINKS {
                hit_limit = true;
                break;
            }
            if index == current {
                continue;
            }
            let Some(text) = texts.get(index).and_then(Option::as_ref) else {
                continue;
            };
            let link = note_links(text).into_iter().find(|link| {
                resolve_note_link(&listing.files, &file.relative, link) == Some(current)
            });
            if let Some(link) = link {
                hits.push(BacklinkHit {
                    path: file.path.clone(),
                    relative: file.relative.clone(),
                    line: link.line,
                    snippet: link.snippet,
                });
            }
        }
        BacklinkReport { hits, hit_limit }
    })
}

fn preferred_document(listing: &LibraryListing) -> Option<Document> {
    let mut indexes: Vec<usize> = (0..listing.files.len()).collect();
    indexes.sort_by_key(|index| {
        let file = &listing.files[*index];
        (
            !file.relative.eq_ignore_ascii_case("readme.md"),
            !file.name.eq_ignore_ascii_case("readme.md"),
            file.relative.to_lowercase(),
        )
    });
    indexes
        .into_iter()
        .find_map(|index| read_document_path(Path::new(&listing.files[index].path)).ok())
}

#[derive(serde::Serialize)]
struct Document {
    name: String,
    path: String,
    text: String,
    /// The file as it was when it was read, so a later change is noticed.
    stamp: NoteStamp,
}

#[derive(serde::Serialize)]
struct LibraryFile {
    name: String,
    path: String,
    relative: String,
    title: String,
    tags: Vec<String>,
    aliases: Vec<String>,
}

#[derive(serde::Serialize)]
struct LibraryListing {
    root: String,
    files: Vec<LibraryFile>,
    truncated: bool,
    file_limit: bool,
    depth_limit: bool,
}

#[derive(serde::Serialize)]
struct SearchHit {
    path: String,
    relative: String,
    line: usize,
    snippet: String,
}

#[derive(serde::Serialize)]
struct SearchReport {
    hits: Vec<SearchHit>,
    hit_limit: bool,
    partial_index: bool,
}

#[derive(serde::Serialize)]
struct BacklinkHit {
    path: String,
    relative: String,
    line: usize,
    snippet: String,
}

#[derive(serde::Serialize)]
struct BacklinkReport {
    hits: Vec<BacklinkHit>,
    hit_limit: bool,
}

#[derive(serde::Serialize)]
#[serde(tag = "kind")]
enum Opened {
    #[serde(rename = "file")]
    File { document: Document },
    #[serde(rename = "directory")]
    Directory {
        library: LibraryListing,
        document: Option<Document>,
    },
}

// `async` commands run off the main thread, so a slow disk or a large folder
// does not freeze the window.
#[tauri::command(async)]
fn startup_open(state: State<'_, Startup>) -> Result<Option<Opened>, String> {
    let shown = state
        .0
        .lock()
        .unwrap_or_else(|error| error.into_inner())
        .clone();
    open_shown(&shown)
}

fn open_shown(shown: &Shown) -> Result<Option<Opened>, String> {
    let document = shown.document.as_ref().filter(|path| path.is_file());
    if let Some(folder) = shown.folder.as_ref().filter(|path| path.is_dir()) {
        let library = list_library(folder)?;
        let document = document
            .and_then(|path| read_document_path(path).ok())
            .or_else(|| preferred_document(&library));
        return Ok(Some(Opened::Directory { library, document }));
    }
    let document = document.map(|path| read_document_path(path)).transpose()?;
    Ok(document.map(|document| Opened::File { document }))
}

/// The page tells what it shows, so that it can be opened again after an update.
#[tauri::command]
fn keep_open(
    document: Option<PathBuf>,
    folder: Option<PathBuf>,
    open: State<'_, OpenDocuments<Shown>>,
) -> Result<(), String> {
    open.set(&Shown { document, folder })
        .map_err(|error| error.to_string())
}

#[tauri::command(async)]
fn read_document(path: String) -> Result<Document, String> {
    read_document_path(Path::new(&path))
}

/// A short prefix for link previews. The full note is read only when it is opened.
#[tauri::command(async)]
fn read_note_prefix(path: String) -> Result<String, String> {
    let path = Path::new(&path);
    if !is_markdown(path) {
        return Err("Choose a .md or .markdown file".into());
    }
    let metadata = fs::metadata(path).map_err(|error| error.to_string())?;
    if !metadata.is_file() || metadata.len() > MAX_DOCUMENT_BYTES {
        return Err("The document exceeds the 10 MB limit".into());
    }
    let file = fs::File::open(path).map_err(|error| error.to_string())?;
    let mut bytes = Vec::new();
    file.take(MAX_PEEK_BYTES)
        .read_to_end(&mut bytes)
        .map_err(|error| error.to_string())?;
    if metadata.len() > MAX_PEEK_BYTES {
        decode_truncated(&bytes).ok_or_else(encoding_error)
    } else {
        decode_text(&bytes)
    }
}

#[derive(serde::Serialize)]
struct NoteStamp {
    modified_ms: u64,
    len: u64,
}

/// Size and modification time of an open note. The viewer reloads when either changes.
#[tauri::command(async)]
fn note_stamp(path: String) -> Result<NoteStamp, String> {
    let path = Path::new(&path);
    if !is_markdown(path) {
        return Err("Choose a .md or .markdown file".into());
    }
    let metadata = fs::metadata(path).map_err(|error| error.to_string())?;
    if !metadata.is_file() {
        return Err("Choose a .md or .markdown file".into());
    }
    Ok(stamp_of(&metadata))
}

fn stamp_of(metadata: &fs::Metadata) -> NoteStamp {
    let modified_ms = metadata
        .modified()
        .ok()
        .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|duration| u64::try_from(duration.as_millis()).unwrap_or(u64::MAX))
        .unwrap_or(0);
    NoteStamp {
        modified_ms,
        len: metadata.len(),
    }
}

#[tauri::command(async)]
fn read_linked_document(document_path: String, link: String) -> Result<Document, String> {
    read_document_link(Path::new(&document_path), &link)
}

#[tauri::command(async)]
fn list_markdown_files(directory: String) -> Result<LibraryListing, String> {
    list_library(Path::new(&directory))
}

#[tauri::command(async)]
fn search_library(
    directory: String,
    query: String,
    cache: State<'_, TextCache>,
) -> Result<SearchReport, String> {
    search_in_library(Path::new(&directory), &query, &cache)
}

#[tauri::command(async)]
fn backlinks(
    directory: String,
    document_path: String,
    cache: State<'_, TextCache>,
) -> Result<BacklinkReport, String> {
    backlinks_for(Path::new(&directory), Path::new(&document_path), &cache)
}

#[tauri::command(async)]
fn open_any(path: String) -> Result<Opened, String> {
    let path = PathBuf::from(path);
    if path.is_dir() {
        let library = list_library(&path)?;
        let document = preferred_document(&library);
        return Ok(Opened::Directory { library, document });
    }
    Ok(Opened::File {
        document: read_document_path(&path)?,
    })
}

#[tauri::command(async)]
fn read_relative_image(
    document_path: String,
    image_path: String,
    library: Option<String>,
    by_name: Option<bool>,
) -> Result<String, String> {
    let document = Path::new(&document_path);
    let library = library.as_deref().map(Path::new);
    let image = resolve_image(document, &image_path, library).or_else(|error| {
        library
            .filter(|root| {
                by_name.unwrap_or(false)
                    && root
                        .canonicalize()
                        .is_ok_and(|root| document.starts_with(root))
            })
            .and_then(|root| find_image_by_name(root, &image_path))
            .ok_or(error)
    })?;
    let mime = mime_for(&image).ok_or("Unsupported image type")?;
    let size = fs::metadata(&image)
        .map_err(|error| error.to_string())?
        .len();
    if size > MAX_IMAGE_BYTES {
        return Err("Image exceeds the 8 MB limit".into());
    }
    let encoded = STANDARD.encode(fs::read(&image).map_err(|error| error.to_string())?);
    Ok(format!("data:{mime};base64,{encoded}"))
}

#[tauri::command]
async fn prepare_update(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let updater = app
        .updater_builder()
        .installer_arg(REOPEN)
        .build()
        .map_err(|error| error.to_string())?;
    let Some(update) = updater.check().await.map_err(|error| error.to_string())? else {
        return Ok(None);
    };

    let bytes = update
        .download(|_, _| {}, || {})
        .await
        .map_err(|error| error.to_string())?;
    let version = update.version.clone();
    let ready = app.state::<ReadyUpdate>();
    *ready.0.lock().map_err(|error| error.to_string())? = Some((update, bytes));
    Ok(Some(version))
}

#[tauri::command(async)]
fn install_update(
    state: State<'_, ReadyUpdate>,
    open: State<'_, OpenDocuments<Shown>>,
) -> Result<(), String> {
    let mut ready = state.0.lock().map_err(|error| error.to_string())?;
    let (update, bytes) = ready.as_ref().ok_or("No update has been downloaded")?;
    // Not being able to open the documents again is no reason to refuse the update.
    let _ = open.keep_for_update();
    // This only returns when the installer could not be started.
    update.install(bytes).map_err(|error| {
        open.forget_update();
        error.to_string()
    })?;
    *ready = None;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut startup = Shown::default();
    let path = std::env::args_os()
        .skip(1)
        .map(PathBuf::from)
        .find(|path| path.is_dir() || is_markdown(path));
    if path.as_ref().is_some_and(|path| path.is_dir()) {
        startup.folder = path;
    } else {
        startup.document = path;
    }
    tauri::Builder::default()
        .manage(Startup(Mutex::new(startup)))
        .manage(TextCache::default())
        .manage(ReadyUpdate(std::sync::Mutex::new(None)))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let open = OpenDocuments::<Shown>::new(app.path().app_config_dir().ok());
            let exists = |path: &Option<PathBuf>| path.as_ref().is_some_and(|path| path.exists());
            if let Some(shown) =
                open.after_update(|shown| exists(&shown.document) || exists(&shown.folder))
            {
                let startup = app.state::<Startup>();
                *startup.0.lock().unwrap_or_else(|error| error.into_inner()) = shown;
            }
            app.manage(open);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            startup_open,
            keep_open,
            read_document,
            read_note_prefix,
            note_stamp,
            read_linked_document,
            list_markdown_files,
            search_library,
            backlinks,
            open_any,
            read_relative_image,
            prepare_update,
            install_update
        ])
        .run(tauri::generate_context!())
        .expect("failed to run Markdown Viewer");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch_dir() -> PathBuf {
        let nanos = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("markdown-viewer-{nanos}"));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn decodes_utf8_utf16_and_cp949() {
        assert_eq!(decode_text(b"\xEF\xBB\xBFhi").unwrap(), "hi");
        assert_eq!(decode_text("안녕".as_bytes()).unwrap(), "안녕");
        assert_eq!(decode_text(&[0xBE, 0xC8, 0xB3, 0xE7]).unwrap(), "안녕");
        let mut utf16 = vec![0xFF, 0xFE];
        utf16.extend("A".encode_utf16().flat_map(|unit| unit.to_le_bytes()));
        assert_eq!(decode_text(&utf16).unwrap(), "A");
        assert!(decode_text(&[0xFF]).is_err());
    }

    #[test]
    fn images_stay_inside_the_document_folder() {
        let dir = scratch_dir();
        let docs = dir.join("docs");
        fs::create_dir_all(docs.join("img")).unwrap();
        let document = docs.join("note.md");
        fs::write(&document, "# Note").unwrap();
        fs::write(docs.join("img").join("a.png"), b"png").unwrap();
        fs::write(dir.join("secret.png"), b"no").unwrap();

        let image = resolve_image(&document, "img/a.png", None).unwrap();
        assert!(image.ends_with("a.png"));
        assert!(resolve_image(&document, "../secret.png", None).is_err());
        assert!(resolve_image(&document, "img/../../secret.png", None).is_err());
        assert!(resolve_image(&document, "C:/Windows/win.ini", None).is_err());

        // The folder open in the viewer widens the reach, but only around the note.
        assert!(resolve_image(&document, "../secret.png", Some(&dir)).is_ok());
        assert!(resolve_image(&document, "../../secret.png", Some(&dir)).is_err());
        assert!(resolve_image(&document, "../secret.png", Some(&docs.join("img"))).is_err());

        let found = find_image_by_name(&dir, "A.png").unwrap();
        assert!(found.ends_with("docs/img/a.png"));
        assert!(find_image_by_name(&dir, "docs/note.md").is_none());
        assert!(find_image_by_name(&dir, "note.md").is_none());
        assert!(find_image_by_name(&docs, "secret.png").is_none());
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn library_lists_markdown_and_skips_dependencies() {
        let dir = scratch_dir();
        fs::create_dir_all(dir.join("nested")).unwrap();
        fs::create_dir_all(dir.join("node_modules")).unwrap();
        fs::write(dir.join("README.md"), "# Home").unwrap();
        fs::write(dir.join("nested").join("b.markdown"), "# Nested").unwrap();
        fs::write(dir.join("node_modules").join("skip.md"), "# Skip").unwrap();
        fs::write(dir.join("notes.txt"), "no").unwrap();

        let listing = list_library(&dir).unwrap();
        assert!(!listing.truncated);
        assert!(listing
            .files
            .iter()
            .any(|file| file.relative == "README.md"));
        assert!(listing
            .files
            .iter()
            .any(|file| file.relative == "nested/b.markdown"));
        assert!(listing
            .files
            .iter()
            .all(|file| !file.relative.contains("skip.md")));
        let preferred = preferred_document(&listing).unwrap();
        assert_eq!(preferred.text, "# Home");
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn linked_documents_resolve_relative_paths() {
        let dir = scratch_dir();
        fs::create_dir_all(dir.join("sub")).unwrap();
        let document = dir.join("a.md");
        fs::write(&document, "a").unwrap();
        fs::write(dir.join("sub").join("b.md"), "b").unwrap();
        fs::write(dir.join("c.md"), "c").unwrap();

        assert_eq!(read_document_link(&document, "sub/b.md").unwrap().text, "b");
        assert_eq!(
            read_document_link(&dir.join("sub").join("b.md"), "../c.md")
                .unwrap()
                .text,
            "c"
        );
        assert!(read_document_link(&document, "/etc/passwd").is_err());
        assert!(read_document_link(&document, "https://example.com/a.md").is_err());
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn library_search_finds_note_text_and_skips_dependencies() {
        let dir = scratch_dir();
        fs::create_dir_all(dir.join("nested")).unwrap();
        fs::create_dir_all(dir.join("node_modules")).unwrap();
        fs::write(
            dir.join("a.md"),
            "Token one\nToken two\nToken three\nToken four\n",
        )
        .unwrap();
        fs::write(dir.join("nested").join("b.md"), "nothing here").unwrap();
        fs::write(dir.join("node_modules").join("skip.md"), "Token hidden").unwrap();

        let hits = search_in_library(&dir, "TOKEN", &TextCache::default()).unwrap();
        assert_eq!(hits.hits.len(), 4);
        assert!(hits.hits.iter().all(|hit| hit.relative == "a.md"));
        assert_eq!(hits.hits[0].line, 1);
        assert_eq!(hits.hits[1].line, 2);
        assert!(hits.hits[0].snippet.to_lowercase().contains("token"));
        assert!(!hits.hit_limit);
        assert!(search_in_library(&dir, "t", &TextCache::default())
            .unwrap()
            .hits
            .is_empty());
        assert!(search_in_library(&dir, "   ", &TextCache::default())
            .unwrap()
            .hits
            .is_empty());
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn backlinks_follow_wiki_targets_and_skip_code() {
        let dir = scratch_dir();
        fs::create_dir_all(dir.join("nested")).unwrap();
        fs::create_dir_all(dir.join("node_modules")).unwrap();
        let target = dir.join("nested").join("Alpha.md");
        fs::write(&target, "[[Alpha]]\n# Alpha\n").unwrap();
        fs::write(dir.join("Alpha.md"), "# Other alpha\n").unwrap();
        fs::write(
            dir.join("nested").join("linker.md"),
            "See [[Alpha#Heading|the note]]\n",
        )
        .unwrap();
        fs::write(dir.join("pointer.md"), "[[nested/Alpha]]\n").unwrap();
        fs::write(dir.join("elsewhere.md"), "[[Alpha]]\n").unwrap();
        fs::write(dir.join("회의록 2026.md"), "[note](nested/Alpha.md#top)\n").unwrap();
        fs::write(
            dir.join("code.md"),
            "```\n[[Alpha]]\n```\n`[[Alpha]]`\nNo link here.\n",
        )
        .unwrap();
        fs::write(dir.join("node_modules").join("skip.md"), "[[Alpha]]").unwrap();

        let from_nested = backlinks_for(&dir, &target, &TextCache::default()).unwrap();
        let nested_names: Vec<_> = from_nested
            .hits
            .iter()
            .map(|hit| hit.relative.as_str())
            .collect();
        assert_eq!(
            nested_names,
            vec!["nested/linker.md", "pointer.md", "회의록 2026.md"]
        );
        assert_eq!(from_nested.hits[0].line, 1);
        assert!(from_nested.hits[0].snippet.contains("[[Alpha"));
        assert!(from_nested
            .hits
            .iter()
            .all(|hit| hit.relative != "nested/Alpha.md"));
        assert!(!from_nested.hit_limit);

        let from_root = backlinks_for(&dir, &dir.join("Alpha.md"), &TextCache::default()).unwrap();
        assert_eq!(from_root.hits.len(), 1);
        assert_eq!(from_root.hits[0].relative, "elsewhere.md");
        assert!(
            backlinks_for(&dir, &dir.join("code.md"), &TextCache::default())
                .unwrap()
                .hits
                .is_empty()
        );

        fs::write(
            dir.join("alias-target.md"),
            "---\naliases:\n  - Nickname\n---\n# Aliased\n",
        )
        .unwrap();
        fs::write(dir.join("alias-linker.md"), "See [[Nickname]]\n").unwrap();
        let from_alias =
            backlinks_for(&dir, &dir.join("alias-target.md"), &TextCache::default()).unwrap();
        assert_eq!(from_alias.hits.len(), 1);
        assert_eq!(from_alias.hits[0].relative, "alias-linker.md");
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn library_titles_come_from_front_matter_or_the_first_heading() {
        let dir = scratch_dir();
        fs::write(
            dir.join("dated.md"),
            "---\ntitle: \"Team meeting\"\n---\n\n# Ignored\n",
        )
        .unwrap();
        fs::write(dir.join("heading.md"), "Intro\n\n# Hello\n").unwrap();
        fs::write(dir.join("setext.md"), "Setext title\n===\n").unwrap();
        fs::write(dir.join("plain.md"), "no heading\n").unwrap();
        fs::write(dir.join("code.md"), "```\n# Hidden\n```\n\n# Real\n").unwrap();
        fs::write(dir.join("loose.md"), "---\nnot a field\n---\n\n# Kept\n").unwrap();
        fs::write(dir.join("empty.md"), "---\n---\n# After\n").unwrap();
        fs::write(
            dir.join("tagged.md"),
            "---\ntitle: \"Plan\"\ntags: [work, home]\n---\n# Ignored\n",
        )
        .unwrap();
        fs::write(
            dir.join("comma.md"),
            "---\ntags: work, \"home office\"\n---\n# Tasks\n",
        )
        .unwrap();
        fs::write(
            dir.join("listed.md"),
            "---\ntag: \"one tag\"\ntags:\n  - alpha\n  - beta\n  - Alpha\n---\n",
        )
        .unwrap();
        fs::write(dir.join("stray.md"), "---\n- stray\n---\n# Kept\n").unwrap();

        let listing = list_library(&dir).unwrap();
        let title = |name: &str| {
            listing
                .files
                .iter()
                .find(|file| file.name == name)
                .unwrap()
                .title
                .clone()
        };
        let tags_of = |name: &str| {
            listing
                .files
                .iter()
                .find(|file| file.name == name)
                .unwrap()
                .tags
                .clone()
        };
        assert_eq!(title("dated.md"), "Team meeting");
        assert!(tags_of("dated.md").is_empty());
        assert_eq!(title("heading.md"), "Hello");
        assert_eq!(title("setext.md"), "Setext title");
        assert_eq!(title("plain.md"), "");
        assert_eq!(title("code.md"), "Real");
        assert_eq!(title("loose.md"), "Kept");
        assert!(tags_of("loose.md").is_empty());
        assert_eq!(title("empty.md"), "After");
        assert_eq!(title("tagged.md"), "Plan");
        assert_eq!(tags_of("tagged.md"), vec!["work", "home"]);
        assert_eq!(title("comma.md"), "Tasks");
        assert_eq!(tags_of("comma.md"), vec!["work", "home office"]);
        assert_eq!(title("listed.md"), "");
        assert_eq!(tags_of("listed.md"), vec!["one tag", "alpha", "beta"]);
        assert_eq!(title("stray.md"), "Kept");
        assert!(tags_of("stray.md").is_empty());
        let _ = fs::remove_dir_all(dir);
    }

    fn strings(value: &serde_json::Value) -> Vec<String> {
        let items = value.as_array().map(Vec::as_slice).unwrap_or_default();
        items
            .iter()
            .map(|item| item.as_str().unwrap().to_string())
            .collect()
    }

    #[test]
    fn note_model_matches_shared_fixtures() {
        let path =
            PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../tests/fixtures/note-model.json");
        let text = fs::read_to_string(&path).unwrap();
        let fixtures: serde_json::Value = serde_json::from_str(&text).unwrap();
        for case in fixtures["notes"].as_array().unwrap() {
            let name = case["name"].as_str().unwrap();
            let source = case["text"].as_str().unwrap();
            let (title, tags, aliases) = note_meta(source);
            assert_eq!(title, case["title"].as_str().unwrap(), "{name}");
            assert_eq!(tags, strings(&case["tags"]), "{name}");
            assert_eq!(aliases, strings(&case["aliases"]), "{name}");
            let body = valid_front_matter(source)
                .map(|(_, body)| body.to_string())
                .unwrap_or_else(|| source.to_string());
            assert_eq!(body, case["body"].as_str().unwrap(), "{name}");
            let preview_title = valid_front_matter(source)
                .and_then(|(matter, _)| matter.title)
                .map(|value| clean_title(&value))
                .unwrap_or_default();
            assert_eq!(
                preview_title,
                case["previewTitle"].as_str().unwrap(),
                "{name}"
            );
        }
        for case in fixtures["wiki"].as_array().unwrap() {
            let name = case["name"].as_str().unwrap();
            let files: Vec<LibraryFile> = case["files"]
                .as_array()
                .unwrap()
                .iter()
                .map(|file| LibraryFile {
                    name: file["name"].as_str().unwrap().to_string(),
                    path: String::new(),
                    relative: file["relative"].as_str().unwrap().to_string(),
                    title: String::new(),
                    tags: Vec::new(),
                    aliases: strings(&file["aliases"]),
                })
                .collect();
            let found = resolve_wiki(
                &files,
                case["from"].as_str().unwrap(),
                case["target"].as_str().unwrap(),
            );
            let relative = found
                .as_ref()
                .map(|found| files[found.index].relative.as_str());
            assert_eq!(relative, case["resolved"].as_str(), "{name}");
            if let Some(ambiguous) = case["ambiguous"].as_bool() {
                assert_eq!(found.unwrap().ambiguous, ambiguous, "{name}");
            }
        }
        for case in fixtures["links"].as_array().unwrap() {
            let name = case["name"].as_str().unwrap();
            let found: Vec<String> = note_links(case["text"].as_str().unwrap())
                .into_iter()
                .map(|link| match link.path {
                    true => format!("path:{}", link.target),
                    false => link.target,
                })
                .collect();
            assert_eq!(found, strings(&case["targets"]), "{name}");
        }
        for case in fixtures["paths"].as_array().unwrap() {
            let resolved = resolve_relative(
                case["from"].as_str().unwrap(),
                case["link"].as_str().unwrap(),
            );
            assert_eq!(resolved.as_deref(), case["resolved"].as_str(), "{case}");
        }
        let limits = &fixtures["limits"];
        assert_eq!(
            MAX_LIBRARY_FILES,
            limits["libraryFiles"].as_u64().unwrap() as usize
        );
        assert_eq!(
            MAX_LIBRARY_DEPTH,
            limits["libraryDepth"].as_u64().unwrap() as u32
        );
        assert_eq!(
            MAX_SEARCH_HITS,
            limits["searchHits"].as_u64().unwrap() as usize
        );
        assert_eq!(
            MAX_HITS_PER_FILE,
            limits["hitsPerFile"].as_u64().unwrap() as usize
        );
        assert_eq!(
            MAX_BACKLINKS,
            limits["backlinks"].as_u64().unwrap() as usize
        );
        assert_eq!(
            MAX_SEARCH_CHARS,
            limits["searchChars"].as_u64().unwrap() as usize
        );
        assert_eq!(
            MAX_INDEX_CHARS,
            limits["indexChars"].as_u64().unwrap() as usize
        );
        assert_eq!(
            MIN_INDEXED_CHARS,
            limits["indexFloor"].as_u64().unwrap() as usize
        );
        for case in fixtures["index"].as_array().unwrap() {
            let name = case["name"].as_str().unwrap();
            let budget = case["budget"].as_u64().unwrap() as usize;
            let files_left = case["filesLeft"].as_u64().unwrap() as usize;
            let limit = case["limit"].as_u64().unwrap() as usize;
            assert_eq!(indexed_limit(budget, files_left), limit, "{name}");
        }
        for case in fixtures["search"].as_array().unwrap() {
            let name = case["name"].as_str().unwrap();
            let found = find_in_text(
                case["text"].as_str().unwrap(),
                &lowercase_chars(case["query"].as_str().unwrap()),
            );
            let expected = case["hits"].as_array().unwrap();
            assert_eq!(found.len(), expected.len(), "{name}");
            for (hit, item) in found.iter().zip(expected.iter()) {
                assert_eq!(hit.0, item["line"].as_u64().unwrap() as usize, "{name}");
                assert_eq!(hit.1, item["snippet"].as_str().unwrap(), "{name}");
            }
        }
    }

    #[test]
    fn deep_folders_are_marked_when_left_out() {
        let dir = scratch_dir();
        let mut deep = dir.clone();
        for name in ["a", "b", "c", "d", "e", "f", "g", "h", "i"] {
            deep.push(name);
        }
        fs::create_dir_all(&deep).unwrap();
        fs::write(deep.join("late.md"), "# Late\n").unwrap();
        fs::write(dir.join("root.md"), "# Root\n").unwrap();
        let listing = list_library(&dir).unwrap();
        assert!(listing.files.iter().any(|file| file.name == "root.md"));
        assert!(listing.files.iter().all(|file| file.name != "late.md"));
        assert!(listing.depth_limit);
        assert!(listing.truncated);
        assert!(!listing.file_limit);
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn note_stamp_reports_size_and_mtime() {
        let dir = scratch_dir();
        let path = dir.join("note.md");
        fs::write(&path, "hello").unwrap();
        let stamp = note_stamp(path.to_string_lossy().into_owned()).unwrap();
        assert_eq!(stamp.len, 5);
        assert!(stamp.modified_ms > 0);
        fs::write(&path, "hello!").unwrap();
        let next = note_stamp(path.to_string_lossy().into_owned()).unwrap();
        assert_eq!(next.len, 6);
        assert!(note_stamp(dir.join("missing.md").to_string_lossy().into_owned()).is_err());
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn search_keeps_five_matches_and_reads_past_eighty_thousand_characters() {
        let dir = scratch_dir();
        let mut repeated = String::new();
        for _ in 0..8 {
            repeated.push_str("token here\n");
        }
        fs::write(dir.join("many.md"), repeated).unwrap();
        let hits = search_in_library(&dir, "token", &TextCache::default()).unwrap();
        assert_eq!(hits.hits.len(), 5);
        assert!(!hits.hit_limit);

        let mut long = "a\n".repeat(90_000);
        long.push_str("unique-late-token\n");
        fs::write(dir.join("long.md"), long).unwrap();
        let late = search_in_library(&dir, "unique-late-token", &TextCache::default()).unwrap();
        assert_eq!(late.hits.len(), 1);
        assert!(late.hits[0].line > 80_000, "line {}", late.hits[0].line);
        assert!(!late.partial_index);

        fs::write(
            dir.join("huge.md"),
            format!("findme\n{}", "z".repeat(200_001)),
        )
        .unwrap();
        let cut = search_in_library(&dir, "findme", &TextCache::default()).unwrap();
        assert_eq!(cut.hits.len(), 1);
        assert!(cut.partial_index);
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn folder_text_is_read_once_until_a_note_changes() {
        let dir = scratch_dir();
        let target = dir.join("target-note.md");
        fs::write(&target, "# Target\n").unwrap();
        fs::write(dir.join("linker.md"), "See [[target-note]]\nfirst token\n").unwrap();
        let cache = TextCache::default();

        let found = search_in_library(&dir, "first", &cache).unwrap();
        assert_eq!(found.hits.len(), 1);
        let reads = cache.reads.load(Ordering::Relaxed);
        assert!(reads >= 2, "both notes are read to build the index");

        assert_eq!(
            search_in_library(&dir, "first", &cache).unwrap().hits.len(),
            1
        );
        assert_eq!(backlinks_for(&dir, &target, &cache).unwrap().hits.len(), 1);
        assert_eq!(cache.reads.load(Ordering::Relaxed), reads);

        fs::write(
            dir.join("linker.md"),
            "See [[target-note]]\nsecond token is longer\n",
        )
        .unwrap();
        assert!(search_in_library(&dir, "first", &cache)
            .unwrap()
            .hits
            .is_empty());
        assert_eq!(
            search_in_library(&dir, "second", &cache)
                .unwrap()
                .hits
                .len(),
            1
        );
        assert!(cache.reads.load(Ordering::Relaxed) > reads);
        let _ = fs::remove_dir_all(dir);
    }
}
