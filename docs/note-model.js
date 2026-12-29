// Note titles, tags, aliases, wiki targets, and embeddable sections. Rust in
// src-tauri/src/lib.rs follows the same title, tag, alias, and wiki rules.
// Both sides are checked against tests/fixtures/note-model.json.
(function (root) {
  'use strict';

  const MAX_NOTE_TAGS = 24;
  const MAX_TAG_CHARS = 48;
  // These caps are the contract in tests/fixtures/note-model.json under "limits".
  const LIMITS = {
    libraryFiles: 500,
    libraryDepth: 8,
    searchHits: 80,
    hitsPerFile: 5,
    backlinks: 40,
    searchChars: 200000,
    indexChars: 40000000,
    indexFloor: 80000,
    embedLines: 80,
    embedChars: 4000
  };

  function cleanTitle(value) {
    const collapsed = value.trim().replace(/\s+/g, ' ');
    const chars = [...collapsed];
    if (chars.length <= 120) return collapsed;
    return `${chars.slice(0, 119).join('')}…`;
  }

  function unquoteTitle(value) {
    if (value.length >= 2) {
      const quote = value[0];
      if ((quote === '"' || quote === "'") && value.endsWith(quote)) return value.slice(1, -1);
    }
    return value;
  }

  function quotedBody(value) {
    if (value.length < 2) return null;
    const quote = value[0];
    if ((quote !== '"' && quote !== "'") || !value.endsWith(quote)) return null;
    const inner = value.slice(1, -1);
    if (inner.includes(quote)) return null;
    return inner;
  }

  function splitCommas(value) {
    const parts = [];
    let start = 0;
    let quote = '';
    for (let index = 0; index < value.length; index += 1) {
      const ch = value[index];
      if (quote) {
        if (ch === quote) quote = '';
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        continue;
      }
      if (ch === ',') {
        parts.push(value.slice(start, index));
        start = index + 1;
      }
    }
    parts.push(value.slice(start));
    return parts;
  }

  function splitTagValue(value) {
    const trimmed = value.trim();
    let inner = trimmed;
    let bracketed = false;
    if (trimmed.length >= 2 && trimmed.startsWith('[') && trimmed.endsWith(']')) {
      inner = trimmed.slice(1, -1).trim();
      bracketed = true;
    }
    if (!bracketed) {
      const body = quotedBody(inner);
      if (body !== null) return body ? [body] : [];
    }
    return splitCommas(inner).map((part) => unquoteTitle(part.trim())).filter(Boolean);
  }

  function addTag(tags, seen, value) {
    if (tags.length >= MAX_NOTE_TAGS) return;
    const collapsed = value.trim().replace(/\s+/g, ' ');
    if (!collapsed || [...collapsed].length > MAX_TAG_CHARS) return;
    const key = collapsed.toLocaleLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    tags.push(collapsed);
  }

  const MATTER_FIELD = /^([\p{L}\p{N}_][\p{L}\p{N}_. -]*):\s*(.*)$/u;

  // The value of an unfinished `[` or `{` runs on until its closing bracket.
  function flowCloser(raw) {
    const closer = raw.startsWith('[') ? ']' : (raw.startsWith('{') ? '}' : '');
    return closer && !raw.endsWith(closer) ? closer : '';
  }

  // Front matter is a list of `key: value` lines. Only the title, tags, and
  // aliases are read. Comments, nested values, and lists under other keys are
  // skipped, and a line that cannot be YAML leaves the block in the note.
  function validFrontMatter(text) {
    const match = /^---\r?\n(?:([\s\S]*?)\r?\n)?---(?:\r?\n|$)/.exec(text);
    if (!match) return null;
    const fields = [];
    const tags = [];
    const aliases = [];
    const seen = new Set();
    const aliasSeen = new Set();
    let listKey = '';
    let started = false;
    const lines = (match[1] || '').split(/\r?\n/);
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const item = /^\s*-(?:\s+([\s\S]*))?$/.exec(line);
      if (started && item) {
        const value = unquoteTitle((item[1] || '').trim());
        if (listKey === 'aliases') addTag(aliases, aliasSeen, value);
        else if (listKey === 'tags') addTag(tags, seen, value);
        continue;
      }
      if (started && /^[ \t]/.test(line)) continue;
      const field = MATTER_FIELD.exec(line);
      if (!field) return null;
      started = true;
      listKey = '';
      const key = field[1].trimEnd().toLowerCase();
      let raw = field[2].trim();
      const closer = flowCloser(raw);
      while (closer && !raw.endsWith(closer)) {
        index += 1;
        if (index >= lines.length) return null;
        raw = `${raw} ${lines[index].trim()}`.trimEnd();
      }
      const list = key === 'tags' || key === 'tag' ? 'tags' : (key === 'aliases' || key === 'alias' ? 'aliases' : '');
      if (list && !raw) listKey = list;
      else if (list === 'tags') for (const part of splitTagValue(raw)) addTag(tags, seen, part);
      else if (list === 'aliases') for (const part of splitTagValue(raw)) addTag(aliases, aliasSeen, part);
      // `title: >` starts a block of text. It is not a title.
      fields.push([key, /^[>|][+-]?$/.test(raw) ? '' : unquoteTitle(raw)]);
    }
    return { fields, body: text.slice(match[0].length), tags, aliases };
  }

  function setextHeading(line, underline) {
    const indent = line.length - line.trimStart().length;
    const text = line.trim();
    if (indent >= 4 || !text || /^[#>*+\-`|]/.test(text)) return '';
    const marks = underline.trim();
    const markIndent = underline.length - underline.trimStart().length;
    if (markIndent > 3 || !marks || !/^=+$/.test(marks)) return '';
    return cleanTitle(text);
  }

  // Tracks ``` and ~~~ blocks. `inside` covers the fence lines and the code.
  function nextFence(line, fence) {
    const match = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (!match) return { fence, inside: Boolean(fence) };
    const marker = match[1][0];
    if (!fence) return { fence: { marker, length: match[1].length }, inside: true };
    const closes = fence.marker === marker && match[1].length >= fence.length && match[2].trim() === '';
    return { fence: closes ? null : fence, inside: true };
  }

  function firstHeading(text) {
    const lines = text.split(/\r?\n/);
    let fence = null;
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      const state = nextFence(line, fence);
      fence = state.fence;
      if (state.inside) continue;
      const atx = /^( {0,3})(#{1,6})[ \t]+(.*)$/.exec(line);
      if (atx) {
        const heading = atx[3].trim().replace(/\s+#+\s*$/, '').trim();
        if (heading) return cleanTitle(heading);
        continue;
      }
      if (index + 1 < lines.length) {
        const setext = setextHeading(line, lines[index + 1]);
        if (setext) return setext;
      }
    }
    return '';
  }

  function noteMeta(text) {
    const matter = validFrontMatter(text);
    if (matter) {
      const title = matter.fields.find(([key, value]) => key === 'title' && value)?.[1];
      return { title: title ? cleanTitle(title) : firstHeading(matter.body), tags: matter.tags, aliases: matter.aliases };
    }
    return { title: firstHeading(text), tags: [], aliases: [] };
  }

  function previewDocument(text) {
    const matter = validFrontMatter(text);
    const rawTitle = matter?.fields.find(([key, value]) => key === 'title' && value)?.[1] || '';
    return {
      title: rawTitle ? cleanTitle(rawTitle) : '',
      tags: matter ? matter.tags : [],
      body: matter ? matter.body : text
    };
  }

  function withoutMarkdownExtension(value) {
    return value.replace(/\.(md|markdown)$/i, '');
  }

  function matchLibraryFile(files, target, fromRelative) {
    let wanted = String(target || '').trim().replace(/\\/g, '/');
    while (wanted.startsWith('./')) wanted = wanted.slice(2);
    if (!wanted) return { file: null, ambiguous: false };
    const wantedKey = withoutMarkdownExtension(wanted).toLocaleLowerCase();
    let matches;
    if (wanted.includes('/')) {
      const exact = files.filter((file) => file.relative.replace(/\\/g, '/') === wanted);
      matches = exact.length
        ? exact
        : files.filter((file) => withoutMarkdownExtension(file.relative.replace(/\\/g, '/')).toLocaleLowerCase() === wantedKey);
    } else {
      matches = files.filter((file) => withoutMarkdownExtension(file.name || file.relative.split('/').pop()).toLocaleLowerCase() === wantedKey);
      if (!matches.length) {
        matches = files.filter((file) => (file.aliases || []).some((alias) => alias.toLocaleLowerCase() === wantedKey));
      }
    }
    if (!matches.length) return { file: null, ambiguous: false };
    if (matches.length === 1) return { file: matches[0], ambiguous: false };
    const origin = String(fromRelative || '').replace(/\\/g, '/');
    const directory = origin.split('/').slice(0, -1).join('/');
    const sameDirectory = matches.filter((file) => file.relative.replace(/\\/g, '/').split('/').slice(0, -1).join('/') === directory);
    const pool = sameDirectory.length ? sameDirectory : matches;
    const file = pool.slice().sort((left, right) => left.relative.length - right.relative.length || left.relative.localeCompare(right.relative))[0];
    return { file, ambiguous: pool.length > 1 };
  }

  function findLibraryFile(files, target, fromRelative) {
    return matchLibraryFile(files, target, fromRelative).file;
  }

  function maskInlineCode(line) {
    let masked = '';
    let index = 0;
    while (index < line.length) {
      if (line[index] === '`') {
        let ticks = 1;
        while (line[index + ticks] === '`') ticks += 1;
        let cursor = index + ticks;
        let end = -1;
        while (cursor < line.length) {
          if (line[cursor] === '`') {
            let close = 1;
            while (line[cursor + close] === '`') close += 1;
            if (close === ticks) {
              end = cursor + close;
              break;
            }
            cursor += close;
            continue;
          }
          cursor += 1;
        }
        if (end !== -1) {
          masked += ' '.repeat(end - index);
          index = end;
          continue;
        }
      }
      masked += line[index];
      index += 1;
    }
    return masked;
  }

  function isImageFile(target) {
    const file = String(target || '').split('#')[0].trim().replace(/\\/g, '/');
    return /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i.test(file);
  }

  function safeDecode(value) {
    try { return decodeURIComponent(value); } catch { return value; }
  }

  // The destination of a Markdown link that starts right after `](`.
  function linkDestination(line, from) {
    let index = from;
    while (line[index] === ' ' || line[index] === '\t') index += 1;
    if (line[index] === '<') {
      const end = line.indexOf('>', index);
      return end === -1 ? '' : line.slice(index + 1, end);
    }
    const start = index;
    let depth = 0;
    for (; index < line.length; index += 1) {
      const ch = line[index];
      if (ch === ' ' || ch === '\t') break;
      if (ch === '(') depth += 1;
      if (ch === ')') {
        if (!depth) break;
        depth -= 1;
      }
    }
    return index < line.length ? line.slice(start, index) : '';
  }

  // The note path in a Markdown link, or '' when the link leaves the folder.
  function notePath(destination) {
    const path = safeDecode(destination.split(/[?#]/)[0]).replace(/\\/g, '/').trim();
    if (!path || path.startsWith('/') || path.includes(':')) return '';
    return /\.(md|markdown)$/i.test(path) ? path : '';
  }

  // Links to other notes, outside code: [[name]] targets, and relative Markdown
  // links, which carry `path: true` because they are resolved from the note.
  function noteLinks(text) {
    const lines = text.split(/\r?\n/);
    let fence = null;
    const found = [];
    for (let number = 0; number < lines.length; number += 1) {
      const line = lines[number];
      const state = nextFence(line, fence);
      fence = state.fence;
      if (state.inside) continue;
      if (!line.includes('[[') && !line.includes('](')) continue;
      const masked = maskInlineCode(line);
      const trimmed = line.trim();
      const chars = [...trimmed];
      const snippet = chars.length > 160 ? `${chars.slice(0, 157).join('')}…` : trimmed;
      let index = 0;
      while (index + 1 < masked.length) {
        if (masked.startsWith('[[', index)) {
          const end = masked.indexOf(']]', index + 2);
          if (end !== -1) {
            const target = masked.slice(index + 2, end).split('|')[0].split('#')[0].trim();
            const image = index > 0 && masked[index - 1] === '!' && isImageFile(target);
            if (target && !image) found.push({ line: number + 1, target, path: false, snippet });
            index = end + 2;
            continue;
          }
        }
        if (masked.startsWith('](', index)) {
          const target = notePath(linkDestination(masked, index + 2));
          if (target) found.push({ line: number + 1, target, path: true, snippet });
          index += 2;
          continue;
        }
        index += 1;
      }
    }
    return found;
  }

  // Joins a relative link to the folder of `fromRelative`. A link that climbs
  // out of the opened folder is null.
  function resolveRelative(fromRelative, link) {
    const stack = String(fromRelative || '').replace(/\\/g, '/').split('/').slice(0, -1).filter(Boolean);
    for (const part of String(link || '').split(/[\\/]/)) {
      if (!part || part === '.') continue;
      if (part === '..') {
        if (!stack.length) return null;
        stack.pop();
        continue;
      }
      if (part.includes(':')) return null;
      stack.push(part);
    }
    return stack.join('/');
  }

  function matchNoteLink(files, link, fromRelative) {
    if (!link.path) return matchLibraryFile(files, link.target, fromRelative);
    const wanted = resolveRelative(fromRelative, link.target);
    if (!wanted) return { file: null, ambiguous: false };
    const relative = (file) => file.relative.replace(/\\/g, '/');
    const key = wanted.toLocaleLowerCase();
    const file = files.find((item) => relative(item) === wanted)
      || files.find((item) => relative(item).toLocaleLowerCase() === key);
    return { file: file || null, ambiguous: false };
  }

  // Every heading outside code, with the line where it starts and where its text ends.
  function headingLines(lines) {
    const found = [];
    let fence = null;
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      const state = nextFence(line, fence);
      fence = state.fence;
      if (state.inside) continue;
      const atx = /^( {0,3})(#{1,6})[ \t]+(.*)$/.exec(line);
      if (atx) {
        const title = atx[3].trim().replace(/\s+#+\s*$/, '').trim();
        found.push({ start: index, bodyStart: index + 1, level: atx[2].length, title });
        continue;
      }
      const underline = /^ {0,3}(=+|-+)[ \t]*$/.exec(lines[index + 1] || '');
      if (underline && line.trim() && !/^(?: {4}|\t| {0,3}(?:[#>*+\-`|]|\d+[.)] ))/.test(line)) {
        found.push({ start: index, bodyStart: index + 2, level: underline[1][0] === '=' ? 1 : 2, title: line.trim() });
        index += 1;
      }
    }
    return found;
  }

  function findSection(body, wanted) {
    const lines = String(body || '').split(/\r?\n/);
    const headings = headingLines(lines);
    const at = headings.findIndex((heading) => heading.title && sameHeading(heading.title, wanted));
    if (at === -1) return null;
    const next = headings.slice(at + 1).find((heading) => heading.level <= headings[at].level);
    return { lines, start: headings[at].start, bodyStart: headings[at].bodyStart, end: next ? next.start : lines.length };
  }

  // The same rule as GitHub, so a table of contents written for GitHub works:
  // punctuation is dropped and every space becomes its own hyphen.
  function slugify(value) {
    const slug = String(value || '').trim().toLocaleLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\s-]/gu, '')
      .replace(/\s/g, '-');
    return slug || 'section';
  }

  // Ignores how punctuation and spaces were written, for hand-written links.
  function looseSlug(value) {
    return slugify(value).replace(/[-_]+/g, '-').replace(/^-|-$/g, '');
  }

  function sameHeading(title, wanted) {
    return title.toLocaleLowerCase() === wanted.toLocaleLowerCase() || looseSlug(title) === looseSlug(wanted);
  }

  function takeChars(text, limit) {
    const chars = [...String(text || '')];
    if (chars.length <= limit) return chars.join('');
    return chars.slice(0, limit).join('');
  }

  function capEmbed(slice) {
    const lines = String(slice || '').split(/\r?\n/);
    const cutLines = lines.length > LIMITS.embedLines;
    let capped = lines.slice(0, LIMITS.embedLines).join('\n');
    const chars = [...capped];
    const cutChars = chars.length > LIMITS.embedChars;
    if (cutChars) capped = `${chars.slice(0, LIMITS.embedChars - 1).join('')}…`;
    else if (cutLines) capped = `${capped}\n…`;
    return { text: capped, truncated: cutLines || cutChars };
  }

  // The heading line is included. A missing heading is reported instead of a blank embed.
  function embedSection(text, heading) {
    const body = previewDocument(text).body;
    const wanted = String(heading || '').trim();
    if (!wanted) {
      const capped = capEmbed(body);
      return { text: capped.text, missing: false, truncated: capped.truncated };
    }
    const section = findSection(body, wanted);
    if (!section) return { text: '', missing: true, truncated: false };
    const capped = capEmbed(section.lines.slice(section.start, section.end).join('\n'));
    return { text: capped.text, missing: false, truncated: capped.truncated };
  }

  function indexedLimit(budget, filesLeft) {
    if (!budget || !filesLeft) return 0;
    const share = Math.floor(budget / filesLeft);
    const floor = Math.min(share, LIMITS.indexFloor);
    const reserved = floor * (filesLeft - 1);
    return Math.min(Math.max(budget - reserved, Math.min(floor, budget)), LIMITS.searchChars);
  }

  function searchHits(text, query) {
    // Most notes do not match. Rule them out before folding every character.
    // A Greek sigma lowercases by position, so those searches take the slow path.
    if (!/[Σσς]/.test(query) && !String(text || '').toLocaleLowerCase().includes(String(query || '').toLocaleLowerCase())) return [];
    const chars = [...String(text || '')];
    const folded = [];
    for (let index = 0; index < chars.length; index += 1) {
      for (const lower of chars[index].toLocaleLowerCase()) folded.push({ index, char: lower });
    }
    const needle = [...String(query || '').toLocaleLowerCase()];
    const matches = [];
    if (!needle.length) return matches;
    let cursor = 0;
    while (matches.length < LIMITS.hitsPerFile && cursor + needle.length <= folded.length) {
      let matched = true;
      for (let offset = 0; offset < needle.length; offset += 1) {
        if (folded[cursor + offset].char !== needle[offset]) {
          matched = false;
          break;
        }
      }
      if (!matched) {
        cursor += 1;
        continue;
      }
      const start = folded[cursor].index;
      let line = 1;
      let lineStart = 0;
      for (let index = 0; index < start; index += 1) {
        if (chars[index] === '\n') {
          line += 1;
          lineStart = index + 1;
        }
      }
      let lineEnd = chars.length;
      for (let index = start; index < chars.length; index += 1) {
        if (chars[index] === '\n') {
          lineEnd = index;
          break;
        }
      }
      const raw = chars.slice(lineStart, lineEnd);
      const at = start - lineStart;
      let snippet;
      if (raw.length <= 160) snippet = raw.join('').trim();
      else {
        const from = Math.max(0, at - 50);
        const to = Math.min(raw.length, at + 80);
        snippet = `${from > 0 ? '…' : ''}${raw.slice(from, to).join('')}${to < raw.length ? '…' : ''}`;
      }
      matches.push({ line, snippet });
      cursor += Math.max(needle.length, 1);
    }
    return matches;
  }

  function noteExcerpt(text, heading) {
    const preview = previewDocument(text);
    const wanted = String(heading || '').trim();
    const section = wanted ? findSection(preview.body, wanted) : null;
    const source = section ? section.lines.slice(section.bodyStart, section.end).join('\n') : preview.body;
    const plain = source
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/<!--[\s\S]*?-->|%%[\s\S]*?%%|<\/?[a-z][^<>\n]*>/gi, ' ')
      .replace(/!\[\[[^\]\n]*]]|!\[[^\]]*]\([^)]*\)/g, ' ')
      .replace(/\[\[(?:[^\]|\n]*\|)?([^\]|\n]*)]]/g, '$1')
      .replace(/\[([^\]]*)]\([^)]*\)/g, '$1')
      .replace(/^#{1,6}[ \t]+/gm, '')
      .replace(/[*~`>#]+|(?<![\p{L}\p{N}])[_-]+|[_-]+(?![\p{L}\p{N}])/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const chars = [...plain];
    if (chars.length <= 220) return plain;
    return `${chars.slice(0, 219).join('')}…`;
  }

  root.NoteModel = {
    limits: LIMITS,
    noteMeta,
    previewDocument,
    findLibraryFile,
    matchLibraryFile,
    isImageFile,
    noteLinks,
    matchNoteLink,
    resolveRelative,
    safeDecode,
    slugify,
    looseSlug,
    noteExcerpt,
    embedSection,
    indexedLimit,
    takeChars,
    searchHits
  };
})(globalThis);
