use std::{
    collections::HashSet,
    fs,
    path::{Component, Path, PathBuf},
};

use base64::{engine::general_purpose::STANDARD, Engine};
use encoding_rs::{Encoding, EUC_KR, UTF_16BE, UTF_16LE};
use tauri::{Manager, State};
use tauri_plugin_updater::{Update, UpdaterExt};

const MAX_DOCUMENT_BYTES: u64 = 10 * 1024 * 1024;
const MAX_IMAGE_BYTES: u64 = 8 * 1024 * 1024;
const MAX_LIBRARY_FILES: usize = 500;
const MAX_LIBRARY_DEPTH: u32 = 8;

struct StartupFile(Option<PathBuf>);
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
    let size = fs::metadata(path).map_err(|error| error.to_string())?.len();
    if size > MAX_DOCUMENT_BYTES {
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
        _ => None,
    }
}

fn resolve_image(document: &Path, image_path: &str) -> Result<PathBuf, String> {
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
    let image = base
        .join(relative)
        .canonicalize()
        .map_err(|error| error.to_string())?;
    if !image.starts_with(&base) {
        return Err("Image is outside the document folder".into());
    }
    if mime_for(&image).is_none() {
        return Err("Unsupported image type".into());
    }
    Ok(image)
}

fn skip_directory(name: &str) -> bool {
    name.starts_with('.')
        || matches!(
            name.to_ascii_lowercase().as_str(),
            "node_modules" | "target" | "dist"
        )
}

fn list_library(directory: &Path) -> Result<LibraryListing, String> {
    let root = directory
        .canonicalize()
        .map_err(|error| error.to_string())?;
    if !root.is_dir() {
        return Err("Choose a folder".into());
    }
    let mut files = Vec::new();
    let mut seen = HashSet::new();
    let mut truncated = false;
    walk_library(&root, &root, 0, &mut files, &mut seen, &mut truncated)?;
    files.sort_by(|left, right| {
        left.relative
            .to_lowercase()
            .cmp(&right.relative.to_lowercase())
    });
    Ok(LibraryListing {
        root: root.to_string_lossy().into_owned(),
        files,
        truncated,
    })
}

fn walk_library(
    root: &Path,
    directory: &Path,
    depth: u32,
    files: &mut Vec<LibraryFile>,
    seen: &mut HashSet<PathBuf>,
    truncated: &mut bool,
) -> Result<(), String> {
    if files.len() >= MAX_LIBRARY_FILES {
        *truncated = true;
        return Ok(());
    }
    if depth > MAX_LIBRARY_DEPTH {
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
            *truncated = true;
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
                walk_library(root, &target, depth + 1, files, seen, truncated)?;
            } else if is_markdown(&target) {
                push_library_file(root, &target, files);
            }
            continue;
        }
        if file_type.is_dir() {
            walk_library(root, &path, depth + 1, files, seen, truncated)?;
        } else if file_type.is_file() && is_markdown(&path) {
            let Ok(canonical_file) = path.canonicalize() else {
                continue;
            };
            if canonical_file.starts_with(root) {
                push_library_file(root, &canonical_file, files);
            }
        }
    }
    Ok(())
}

fn push_library_file(root: &Path, path: &Path, files: &mut Vec<LibraryFile>) {
    let relative = path
        .strip_prefix(root)
        .unwrap_or(path)
        .to_string_lossy()
        .replace('\\', "/");
    files.push(LibraryFile {
        name: path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned(),
        path: path.to_string_lossy().into_owned(),
        relative,
    });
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
}

#[derive(serde::Serialize)]
struct LibraryFile {
    name: String,
    path: String,
    relative: String,
}

#[derive(serde::Serialize)]
struct LibraryListing {
    root: String,
    files: Vec<LibraryFile>,
    truncated: bool,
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

#[tauri::command]
fn startup_document(state: State<'_, StartupFile>) -> Result<Option<Document>, String> {
    state
        .0
        .as_ref()
        .filter(|path| path.is_file())
        .map(|path| read_document_path(path))
        .transpose()
}

#[tauri::command]
fn startup_open(state: State<'_, StartupFile>) -> Result<Option<Opened>, String> {
    let Some(path) = state.0.as_ref().filter(|path| path.exists()) else {
        return Ok(None);
    };
    open_any(path.to_string_lossy().into_owned()).map(Some)
}

#[tauri::command]
fn read_document(path: String) -> Result<Document, String> {
    read_document_path(Path::new(&path))
}

#[tauri::command]
fn read_linked_document(document_path: String, link: String) -> Result<Document, String> {
    read_document_link(Path::new(&document_path), &link)
}

#[tauri::command]
fn list_markdown_files(directory: String) -> Result<LibraryListing, String> {
    list_library(Path::new(&directory))
}

#[tauri::command]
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

#[tauri::command]
fn read_relative_image(document_path: String, image_path: String) -> Result<String, String> {
    let image = resolve_image(Path::new(&document_path), &image_path)?;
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
    let updater = app.updater().map_err(|error| error.to_string())?;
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

#[tauri::command]
fn install_update(state: State<'_, ReadyUpdate>) -> Result<(), String> {
    let mut ready = state.0.lock().map_err(|error| error.to_string())?;
    let (update, bytes) = ready.as_ref().ok_or("No update has been downloaded")?;
    update.install(bytes).map_err(|error| error.to_string())?;
    *ready = None;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let startup_file = std::env::args_os()
        .skip(1)
        .map(PathBuf::from)
        .find(|path| path.is_dir() || is_markdown(path));
    tauri::Builder::default()
        .manage(StartupFile(startup_file))
        .manage(ReadyUpdate(std::sync::Mutex::new(None)))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            startup_document,
            startup_open,
            read_document,
            read_linked_document,
            list_markdown_files,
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

        let image = resolve_image(&document, "img/a.png").unwrap();
        assert!(image.ends_with("a.png"));
        assert!(resolve_image(&document, "../secret.png").is_err());
        assert!(resolve_image(&document, "img/../../secret.png").is_err());
        assert!(resolve_image(&document, "C:/Windows/win.ini").is_err());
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
}
