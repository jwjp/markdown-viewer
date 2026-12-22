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

  function validFrontMatter(text) {
    const match = /^---\r?\n(?:([\s\S]*?)\r?\n)?---(?:\r?\n|$)/.exec(text);
    if (!match) return null;
    const fields = [];
    const tags = [];
    const aliases = [];
    const seen = new Set();
    const aliasSeen = new Set();
    let listOpen = false;
    let listKey = '';
    for (const line of (match[1] || '').split(/\r?\n/)) {
      if (!line.trim()) continue;
      if (listOpen) {
        const item = /^\s*-\s+([\s\S]*)$/.exec(line);
        if (item) {
          const value = unquoteTitle(item[1].trim());
          if (listKey === 'aliases') addTag(aliases, aliasSeen, value);
          else addTag(tags, seen, value);
          continue;
        }
        listOpen = false;
        listKey = '';
      }
      const field = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
      if (!field) return null;
      const key = field[1].toLowerCase();
      const raw = field[2].trim();
      if ((key === 'tags' || key === 'tag' || key === 'aliases' || key === 'alias') && !raw) {
        listOpen = true;
        listKey = key === 'aliases' || key === 'alias' ? 'aliases' : 'tags';
        fields.push([key, '']);
        continue;
      }
      if (key === 'tags' || key === 'tag') {
        for (const part of splitTagValue(raw)) addTag(tags, seen, part);
      }
      if (key === 'aliases' || key === 'alias') {
        for (const part of splitTagValue(raw)) addTag(aliases, aliasSeen, part);
      }
      fields.push([key, unquoteTitle(raw)]);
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

  function firstHeading(text) {
    const lines = text.split(/\r?\n/);
    let fence = null;
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      const fenceMatch = /^( {0,3})(`{3,}|~{3,})(.*)$/.exec(line);
      if (fenceMatch) {
        const marker = fenceMatch[2][0];
        if (!fence) fence = { marker, length: fenceMatch[2].length };
        else if (fence.marker === marker && fenceMatch[2].length >= fence.length && fenceMatch[3].trim() === '') fence = null;
        continue;
      }
      if (fence) continue;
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
    return /\.(png|jpe?g|gif|webp)$/i.test(file);
  }

  function wikiFileTargets(text) {
    const lines = text.split(/\r?\n/);
    let fence = null;
    const found = [];
    for (let number = 0; number < lines.length; number += 1) {
      const line = lines[number];
      const fenceMatch = /^( {0,3})(`{3,}|~{3,})(.*)$/.exec(line);
      if (fenceMatch) {
        const marker = fenceMatch[2][0];
        if (!fence) fence = { marker, length: fenceMatch[2].length };
        else if (fence.marker === marker && fenceMatch[2].length >= fence.length && fenceMatch[3].trim() === '') fence = null;
        continue;
      }
      if (fence) continue;
      const pattern = /\[\[([^\]\n]+?)\]\]/g;
      let match;
      const masked = maskInlineCode(line);
      while ((match = pattern.exec(masked))) {
        const raw = match[1];
        const pipe = raw.indexOf('|');
        const head = (pipe === -1 ? raw : raw.slice(0, pipe)).trim();
        const filePart = head.split('#')[0].trim();
        if (!filePart) continue;
        if (match.index > 0 && masked[match.index - 1] === '!' && isImageFile(filePart)) continue;
        const snippet = line.trim();
        found.push({
          line: number + 1,
          target: filePart,
          snippet: snippet.length > 160 ? `${snippet.slice(0, 157)}…` : snippet
        });
      }
    }
    return found;
  }

  function sectionBody(body, heading) {
    const wanted = String(heading || '').trim().toLocaleLowerCase();
    if (!wanted) return '';
    const lines = String(body || '').split(/\r?\n/);
    let start = -1;
    let level = 0;
    for (let index = 0; index < lines.length; index += 1) {
      const atx = /^( {0,3})(#{1,6})[ \t]+(.*)$/.exec(lines[index]);
      if (!atx) continue;
      const title = atx[3].trim().replace(/\s+#+\s*$/, '').trim();
      if (start === -1) {
        if (title.toLocaleLowerCase() === wanted) {
          start = index + 1;
          level = atx[2].length;
        }
        continue;
      }
      if (atx[2].length <= level) return lines.slice(start, index).join('\n');
    }
    return start === -1 ? '' : lines.slice(start).join('\n');
  }

  function slugify(value) {
    const slug = String(value || '').trim().toLocaleLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, '')
      .replace(/\s+/g, '-');
    return slug || 'section';
  }

  function sameHeading(title, wanted) {
    if (title.toLocaleLowerCase() === wanted.toLocaleLowerCase()) return true;
    const slug = slugify(title);
    return slug === slugify(wanted) || slug === wanted.trim().toLocaleLowerCase();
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
    const lines = String(body || '').split(/\r?\n/);
    let start = -1;
    let level = 0;
    let end = lines.length;
    for (let index = 0; index < lines.length; index += 1) {
      const atx = /^( {0,3})(#{1,6})[ \t]+(.*)$/.exec(lines[index]);
      if (!atx) continue;
      const title = atx[3].trim().replace(/\s+#+\s*$/, '').trim();
      if (start === -1) {
        if (title && sameHeading(title, wanted)) {
          start = index;
          level = atx[2].length;
        }
        continue;
      }
      if (atx[2].length <= level) {
        end = index;
        break;
      }
    }
    if (start === -1) return { text: '', missing: true, truncated: false };
    const capped = capEmbed(lines.slice(start, end).join('\n'));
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
    const section = sectionBody(preview.body, heading);
    const source = section || preview.body || '';
    const plain = source
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`[^`]*`/g, ' ')
      .replace(/!\[[^\]]*]\([^)]*\)/g, ' ')
      .replace(/\[[^\]]*]\([^)]*\)/g, ' ')
      .replace(/^#{1,6}[ \t]+/gm, '')
      .replace(/[*_~>#-]+/g, ' ')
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
    wikiFileTargets,
    noteExcerpt,
    embedSection,
    indexedLimit,
    takeChars,
    searchHits
  };
})(globalThis);
