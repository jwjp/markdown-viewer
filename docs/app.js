(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const desktop = Boolean(window.__TAURI__?.core?.invoke);
  const invoke = window.__TAURI__?.core?.invoke;
  const FONT_SIZES = [15, 16, 17, 18, 20, 22];
  const MEASURES = { narrow: '680px', normal: '820px', wide: '1080px' };
  const ALERTS = {
    NOTE: 'note', TIP: 'tip', IMPORTANT: 'important', WARNING: 'warning', CAUTION: 'caution'
  };
  const ALERT_KEYS = {
    note: 'alertNote', tip: 'alertTip', important: 'alertImportant', warning: 'alertWarning', caution: 'alertCaution'
  };
  const KNOWN_ERRORS = new Map([
    ['Choose a .md or .markdown file', 'invalid'],
    ['The document exceeds the 10 MB limit', 'large'],
    ['This document is not UTF-8 encoded', 'encoding'],
    ['This document is not UTF-8, UTF-16, or Korean (CP949) text', 'encoding']
  ]);
  const words = {
    en: {
      private: 'Files stay local', themeLight: 'Switch to light theme', themeDark: 'Switch to dark theme', themeSystem: 'Use the system theme',
      open: 'Open file', openFolder: 'Open folder', preview: 'Preview', source: 'Source',
      checkUpdates: 'Check for updates', checkingUpdates: 'Checking…', updateAvailable: 'Version {version} is ready to install.',
      installUpdate: 'Install update', installingUpdate: 'Installing the update…', noUpdate: 'You have the latest version.',
      updateFailed: 'Could not check for updates. Check your connection and try again.',
      installFailed: 'The update could not be installed. Please try again.', dismissUpdate: 'Dismiss update notice',
      search: 'Find in document', outline: 'Outline', contents: 'Contents', files: 'Files', onThisPage: 'On this page',
      eyebrow: 'A clear place to read', welcomeTitle: 'Your Markdown, beautifully readable.',
      welcomeCopy: 'Open a Markdown file or a folder of notes. Your documents stay on this device.',
      choose: 'Choose a Markdown file', formats: 'Supports .md and .markdown · UTF-8, UTF-16, or CP949 · Up to 10 MB',
      drop: 'Drop Markdown file to open', invalid: 'Choose a .md or .markdown file.', large: 'The document exceeds the 10 MB limit.',
      encoding: 'This document is not UTF-8, UTF-16, or Korean (CP949) text.', emptyOutline: 'No headings in this document',
      noMatches: 'No matches', imageUnavailable: 'Image unavailable', words: 'words', lines: 'lines',
      back: 'Back', forward: 'Forward', smaller: 'Smaller text', larger: 'Larger text',
      widthNarrow: 'Narrow width', widthNormal: 'Normal width', widthWide: 'Wide width', print: 'Print',
      focus: 'Focus', focusExit: 'Show the bars', closeImage: 'Close image', previousImage: 'Previous image', nextImage: 'Next image',
      copyCode: 'Copy', copied: 'Copied', copyFailed: 'Could not copy the code.',
      recent: 'Recent files', returnToDocument: 'Return to document', emptyFolder: 'That folder has no Markdown files.',
      libraryTruncated: 'Showing the first 500 Markdown files.',
      filterFiles: 'Filter files', filterTags: 'Filter by tag', searching: 'Searching…', noFileHits: 'No matches in this folder',
      quickJump: 'Jump', quickSwitch: 'Open a note', quickSwitchHint: 'Open a note (Ctrl+K)',
      quickSwitchPlaceholder: 'Title, file, or tag', quickSwitchEmpty: 'No matching notes',
      peekOpen: 'Open this note',
      missingNote: 'That note is not in this folder.', footnoteBack: 'Back to reference',
      backlinks: 'Linked from', outgoing: 'Links',
      previousMatch: 'Previous match', nextMatch: 'Next match',
      alertNote: 'Note', alertTip: 'Tip', alertImportant: 'Important', alertWarning: 'Warning', alertCaution: 'Caution'
    },
    ko: {
      private: '파일은 내 기기에', themeLight: '밝은 테마로 전환', themeDark: '어두운 테마로 전환', themeSystem: '시스템 테마로 전환',
      open: '파일 열기', openFolder: '폴더 열기', preview: '미리보기', source: '원문',
      checkUpdates: '업데이트 확인', checkingUpdates: '확인 중…', updateAvailable: '버전 {version} 업데이트를 설치할 수 있습니다.',
      installUpdate: '업데이트 설치', installingUpdate: '업데이트를 설치하는 중…', noUpdate: '최신 버전입니다.',
      updateFailed: '업데이트를 확인할 수 없습니다. 연결을 확인하고 다시 시도하세요.',
      installFailed: '업데이트를 설치하지 못했습니다. 다시 시도하세요.', dismissUpdate: '업데이트 알림 닫기',
      search: '문서에서 찾기', outline: '목차', contents: '내용', files: '파일', onThisPage: '이 문서의 목차',
      eyebrow: '읽기에 집중하는 공간', welcomeTitle: '마크다운을 편안하게 읽으세요.',
      welcomeCopy: '마크다운 파일이나 노트 폴더를 여세요. 문서는 기기 밖으로 전송되지 않습니다.',
      choose: '마크다운 파일 선택', formats: '.md 및 .markdown · UTF-8, UTF-16, CP949 · 최대 10 MB',
      drop: '마크다운 파일을 놓아 여세요', invalid: '.md 또는 .markdown 파일을 선택하세요.', large: '문서 크기가 10 MB를 초과합니다.',
      encoding: 'UTF-8, UTF-16, CP949로 읽을 수 있는 문서가 아닙니다.', emptyOutline: '이 문서에는 제목이 없습니다',
      noMatches: '검색 결과 없음', imageUnavailable: '이미지를 표시할 수 없음', words: '단어', lines: '줄',
      back: '뒤로', forward: '앞으로', smaller: '글자 작게', larger: '글자 크게',
      widthNarrow: '좁은 폭', widthNormal: '보통 폭', widthWide: '넓은 폭', print: '인쇄',
      focus: '집중', focusExit: '막대 보기', closeImage: '이미지 닫기', previousImage: '이전 그림', nextImage: '다음 그림',
      copyCode: '복사', copied: '복사함', copyFailed: '코드를 복사하지 못했습니다.',
      recent: '최근 파일', returnToDocument: '문서로 돌아가기', emptyFolder: '이 폴더에는 마크다운 파일이 없습니다.',
      libraryTruncated: '앞부분 500개의 마크다운 파일만 표시합니다.',
      filterFiles: '파일 필터', filterTags: '태그로 거르기', searching: '검색 중…', noFileHits: '폴더에서 찾지 못했습니다',
      quickJump: '이동', quickSwitch: '노트 열기', quickSwitchHint: '노트 열기 (Ctrl+K)',
      quickSwitchPlaceholder: '제목, 파일, 태그', quickSwitchEmpty: '일치하는 노트가 없습니다',
      peekOpen: '이 노트 열기',
      missingNote: '이 폴더에서 노트를 찾지 못했습니다.', footnoteBack: '본문으로 돌아가기',
      backlinks: '연결된 노트', outgoing: '연결한 노트',
      previousMatch: '이전 검색 결과', nextMatch: '다음 검색 결과',
      alertNote: '참고', alertTip: '팁', alertImportant: '중요', alertWarning: '주의', alertCaution: '경고'
    }
  };

  let language = localStorage.getItem('markdown-viewer-language') === 'ko' ? 'ko' : 'en';
  let themePreference = localStorage.getItem('markdown-viewer-theme');
  if (themePreference !== 'light' && themePreference !== 'dark') themePreference = 'system';
  let fontSize = Number(localStorage.getItem('markdown-viewer-font-size'));
  if (!FONT_SIZES.includes(fontSize)) fontSize = 17;
  let measure = localStorage.getItem('markdown-viewer-measure');
  if (!Object.hasOwn(MEASURES, measure)) measure = 'normal';
  let mode = 'preview';
  let documentData = null;
  let sidebarOpen = matchMedia('(min-width: 801px)').matches;
  let renderVersion = 0;
  let marks = [];
  let markIndex = -1;
  let toastTimer;
  let searchTimer = 0;
  let composing = false;
  let dragDepth = 0;
  let updateBusy = false;
  let updateVersion = null;
  let updateMessageKey = null;
  let history = [];
  let historyIndex = -1;
  let libraryRoot = null;
  let libraryFiles = [];
  let collapsedFolders = new Set();
  let activeTag = '';
  let libraryTruncated = false;
  let webRoot = null;
  let objectUrls = [];
  let spyPaused = false;
  let spyTimer = 0;
  let spyFrame = 0;
  let pendingHash = '';
  let suspendScrollSave = false;
  let scrollSaveTimer = 0;
  let fileSearchToken = 0;
  let backlinkToken = 0;
  let fileComposing = false;
  let folderHits = null;
  let quickIndex = 0;
  let quickItems = [];
  let quickComposing = false;
  let peekTimer = 0;
  let peekHideTimer = 0;
  let peekToken = 0;
  let peekFile = null;
  let peekHash = '';
  let watchTimer = 0;
  let watchToken = 0;
  let watchKey = '';
  let watchStamp = '';
  let keepSearchScroll = false;
  const noteMeta = (text) => NoteModel.noteMeta(text);

  const markdown = window.markdownit({ html: false, linkify: true, typographer: false });
  // markdown-it 15 turned off bare-domain links (www.example.com); keep them on.
  markdown.linkify.set({ fuzzyLink: true });
  markdown.core.ruler.after('inline', 'task-list', (state) => {
    for (let index = 0; index < state.tokens.length - 2; index++) {
      const current = state.tokens[index];
      if (current.type !== 'list_item_open' || state.tokens[index + 1].type !== 'paragraph_open') continue;
      const inline = state.tokens[index + 2];
      const first = inline.children?.[0];
      const match = first?.type === 'text' && /^\[([ xX])\]\s+/.exec(first.content);
      if (!match) continue;
      current.attrJoin('class', 'task-list-item');
      first.content = first.content.slice(match[0].length);
      const checkbox = new state.Token('html_inline', '', 0);
      checkbox.content = `<input type="checkbox" disabled${match[1].toLowerCase() === 'x' ? ' checked' : ''} aria-label="Task"> `;
      inline.children.unshift(checkbox);
    }
  });
  markdown.core.ruler.after('task-list', 'alerts', (state) => {
    for (let index = 0; index < state.tokens.length - 2; index++) {
      if (state.tokens[index].type !== 'blockquote_open') continue;
      const inline = state.tokens[index + 2];
      const first = inline?.type === 'inline' ? inline.children?.[0] : null;
      const match = first?.type === 'text' && /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/.exec(first.content);
      if (!match) continue;
      const kind = ALERTS[match[1]];
      state.tokens[index].attrJoin('class', `alert alert-${kind}`);
      first.content = first.content.slice(match[0].length);
      const title = new state.Token('html_inline', '', 0);
      title.content = `<span class="alert-title" data-alert="${kind}"></span>`;
      inline.children.unshift(title);
    }
  });
  markdown.renderer.rules.fence = (tokens, index) => {
    const token = tokens[index];
    const info = (token.info || '').trim().split(/\s+/)[0] || '';
    const label = markdown.utils.escapeHtml(info);
    let body = markdown.utils.escapeHtml(token.content);
    const known = info && window.hljs?.getLanguage(info);
    if (known) {
      try {
        body = window.hljs.highlight(token.content, { language: info, ignoreIllegals: true }).value;
      } catch { /* Keep the escaped source when a grammar fails. */ }
    }
    const safeClass = known && /^[\w#+.-]+$/.test(info) ? `hljs language-${info}` : 'hljs';
    return `<div class="code-block"><div class="code-bar"><span class="code-lang">${label}</span><button type="button" class="code-copy" data-i18n="copyCode">${markdown.utils.escapeHtml(t('copyCode'))}</button></div><pre><code class="${safeClass}">${body}</code></pre></div>`;
  };
  markdown.renderer.rules.image = (tokens, index, options, env, self) => {
    const token = tokens[index];
    const source = token.attrGet('src') || '';
    const alt = self.renderInlineAsText(token.children || [], options, env);
    const title = token.attrGet('title') || '';
    // Images are loaded only from the opened document's folder.
    if (/^(?:[a-z][a-z\d+.-]*:|\/|\\|#)/i.test(source)) {
      return `<span class="image-alt">${markdown.utils.escapeHtml(alt)}</span>`;
    }
    return `<img data-local-src="${markdown.utils.escapeHtml(source)}" alt="${markdown.utils.escapeHtml(alt)}" title="${markdown.utils.escapeHtml(title)}" loading="lazy">`;
  };

  const linkDefault = markdown.renderer.rules.link_open || ((tokens, index, options, env, self) => self.renderToken(tokens, index, options));
  markdown.renderer.rules.link_open = (tokens, index, options, env, self) => {
    const token = tokens[index];
    const href = token.attrGet('href') || '';
    if (href && !/^(?:https?:|mailto:|#)/i.test(href)) {
      token.attrSet('data-local-href', href);
      token.attrSet('href', '#');
    }
    return linkDefault(tokens, index, options, env, self);
  };
  function pushMath(state, content, display) {
    const token = state.push(display ? 'math_block' : 'math_inline', display ? 'div' : 'span', 0);
    token.content = content;
    token.block = display;
    return token;
  }
  function renderMathToken(tokens, index) {
    const token = tokens[index];
    const display = token.block || token.type === 'math_block';
    const tag = display ? 'div' : 'span';
    return `<${tag} class="math-pending" data-display="${display ? 'true' : 'false'}">${markdown.utils.escapeHtml(token.content)}</${tag}>`;
  }
  markdown.renderer.rules.math_inline = renderMathToken;
  markdown.renderer.rules.math_block = renderMathToken;
  markdown.block.ruler.before('fence', 'math_block', (state, startLine, endLine, silent) => {
    const start = state.bMarks[startLine] + state.tShift[startLine];
    const line = state.src.slice(start, state.eMarks[startLine]);
    const marker = line.startsWith('$$') ? '$$' : (line.startsWith('\\[') ? '\\[' : '');
    if (!marker) return false;
    const closer = marker === '$$' ? '$$' : '\\]';
    const rest = line.slice(marker.length);
    const sameLine = rest.indexOf(closer);
    if (sameLine !== -1 && rest.slice(sameLine + closer.length).trim() === '') {
      const content = rest.slice(0, sameLine).trim();
      if (!content) return false;
      if (silent) return true;
      pushMath(state, content, true).map = [startLine, startLine + 1];
      state.line = startLine + 1;
      return true;
    }
    if (rest.trim() !== '') return false;
    let next = startLine + 1;
    for (; next < endLine; next += 1) {
      const from = state.bMarks[next] + state.tShift[next];
      if (state.src.slice(from, state.eMarks[next]).trim() === closer) break;
    }
    if (next >= endLine) return false;
    const content = state.getLines(startLine + 1, next, state.blkIndent, false).trim();
    if (!content) return false;
    if (silent) return true;
    pushMath(state, content, true).map = [startLine, next + 1];
    state.line = next + 1;
    return true;
  });
  markdown.inline.ruler.before('escape', 'math_inline', (state, silent) => {
    if (state.src.startsWith('\\(', state.pos)) {
      const end = state.src.indexOf('\\)', state.pos + 2);
      if (end === -1 || end + 2 > state.posMax) return false;
      const content = state.src.slice(state.pos + 2, end);
      if (!content.trim() || content.includes('\n')) return false;
      if (!silent) pushMath(state, content, false);
      state.pos = end + 2;
      return true;
    }
    if (state.src.charCodeAt(state.pos) !== 0x24 || state.src.charCodeAt(state.pos + 1) === 0x24) return false;
    if (state.pos > 0 && state.src.charCodeAt(state.pos - 1) === 0x5C) return false;
    const opening = state.src.charCodeAt(state.pos + 1);
    if (opening === 0x20 || opening === 0x09 || opening === 0x0A || Number.isNaN(opening)) return false;
    for (let end = state.pos + 1; end < state.posMax; end += 1) {
      const code = state.src.charCodeAt(end);
      if (code === 0x0A) return false;
      if (code !== 0x24) continue;
      const before = state.src.charCodeAt(end - 1);
      if (before === 0x5C || before === 0x20 || before === 0x09 || state.src.charCodeAt(end + 1) === 0x24) continue;
      const content = state.src.slice(state.pos + 1, end);
      if (!content.trim()) return false;
      if (!silent) pushMath(state, content, false);
      state.pos = end + 1;
      return true;
    }
    return false;
  });
  markdown.inline.ruler.after('backticks', 'note_highlight', (state, silent) => {
    if (state.pos + 1 >= state.posMax) return false;
    if (state.src.charCodeAt(state.pos) !== 0x3D || state.src.charCodeAt(state.pos + 1) !== 0x3D) return false;
    if (state.pos + 2 < state.posMax && state.src.charCodeAt(state.pos + 2) === 0x3D) return false;
    let end = state.pos + 2;
    while (end + 1 < state.posMax && state.src.charCodeAt(end) !== 0x0A) {
      if (state.src.charCodeAt(end) === 0x3D && state.src.charCodeAt(end + 1) === 0x3D && state.src.charCodeAt(end + 2) !== 0x3D) break;
      end += 1;
    }
    if (end + 1 >= state.posMax || state.src.charCodeAt(end) !== 0x3D || state.src.charCodeAt(end + 1) !== 0x3D) return false;
    const content = state.src.slice(state.pos + 2, end);
    if (!content.trim()) return false;
    if (!silent) {
      const token = state.push('note_highlight', '', 0);
      token.content = content;
    }
    state.pos = end + 2;
    return true;
  });
  markdown.renderer.rules.note_highlight = (tokens, index) => `<span class="note-highlight">${markdown.utils.escapeHtml(tokens[index].content)}</span>`;
  markdown.inline.ruler.after('emphasis', 'footnote_ref', (state, silent) => {
    if (!state.env?.footnotes || state.src.charCodeAt(state.pos) !== 0x5B) return false;
    const match = /^\[\^([\p{L}\p{N}_.-]+)\]/u.exec(state.src.slice(state.pos, Math.min(state.posMax, state.pos + 80)));
    if (!match || !state.env.footnotes.has(match[1])) return false;
    if (!silent) {
      if (!state.env.footnoteOrder) state.env.footnoteOrder = new Map();
      let number = state.env.footnoteOrder.get(match[1]);
      if (!number) {
        number = state.env.footnoteOrder.size + 1;
        state.env.footnoteOrder.set(match[1], number);
      }
      const token = state.push('footnote_ref', '', 0);
      token.meta = { number };
    }
    state.pos += match[0].length;
    return true;
  });
  markdown.renderer.rules.footnote_ref = (tokens, index) => {
    const number = tokens[index].meta.number;
    return `<sup class="footnote-ref" id="fnref-${number}"><a href="#fn-${number}">${number}</a></sup>`;
  };
  markdown.inline.ruler.before('link', 'wiki_link', (state, silent) => {
    const max = state.posMax;
    if (state.pos + 1 >= max || state.src.charCodeAt(state.pos) !== 0x5B || state.src.charCodeAt(state.pos + 1) !== 0x5B) return false;
    let end = state.pos + 2;
    while (end < max && state.src.charCodeAt(end) !== 0x0A && state.src.charCodeAt(end) !== 0x0D) {
      if (state.src.charCodeAt(end) === 0x5D && end + 1 < max && state.src.charCodeAt(end + 1) === 0x5D) break;
      end += 1;
    }
    if (end + 1 >= max || state.src.charCodeAt(end) !== 0x5D || state.src.charCodeAt(end + 1) !== 0x5D) return false;
    const raw = state.src.slice(state.pos + 2, end);
    const pipe = raw.indexOf('|');
    const target = (pipe === -1 ? raw : raw.slice(0, pipe)).trim();
    let label = (pipe === -1 ? raw : raw.slice(pipe + 1)).trim();
    if (!target) return false;
    if (!label) label = target;
    if (!silent) {
      const token = state.push('wiki_link', '', 0);
      token.meta = { target, label };
    }
    state.pos = end + 2;
    return true;
  });
  markdown.inline.ruler.before('wiki_link', 'wiki_image', (state, silent) => {
    const max = state.posMax;
    if (state.src.charCodeAt(state.pos) !== 0x21) return false;
    if (state.pos + 2 >= max || state.src.charCodeAt(state.pos + 1) !== 0x5B || state.src.charCodeAt(state.pos + 2) !== 0x5B) return false;
    let end = state.pos + 3;
    while (end < max && state.src.charCodeAt(end) !== 0x0A && state.src.charCodeAt(end) !== 0x0D) {
      if (state.src.charCodeAt(end) === 0x5D && end + 1 < max && state.src.charCodeAt(end + 1) === 0x5D) break;
      end += 1;
    }
    if (end + 1 >= max || state.src.charCodeAt(end) !== 0x5D || state.src.charCodeAt(end + 1) !== 0x5D) return false;
    const raw = state.src.slice(state.pos + 3, end);
    const pipe = raw.indexOf('|');
    let target = (pipe === -1 ? raw : raw.slice(0, pipe)).trim();
    const hash = target.indexOf('#');
    if (hash !== -1) target = target.slice(0, hash).trim();
    target = target.replace(/\\/g, '/');
    if (!NoteModel.isImageFile(target)) return false;
    const label = (pipe === -1 ? '' : raw.slice(pipe + 1)).trim() || target.split('/').pop();
    if (!silent) {
      const token = state.push('wiki_image', '', 0);
      token.meta = { source: target, alt: label };
    }
    state.pos = end + 2;
    return true;
  });
  markdown.renderer.rules.wiki_image = (tokens, index) => {
    const { source, alt } = tokens[index].meta;
    const escape = markdown.utils.escapeHtml;
    return `<img data-local-src="${escape(source)}" alt="${escape(alt)}" loading="lazy">`;
  };
  // A non-image ![[note]] or ![[note#heading]] is an embed. Images stay with wiki_image.
  // Nested embeds stay wiki links so a note cannot pull another note in again.
  markdown.inline.ruler.before('wiki_image', 'wiki_embed', (state, silent) => {
    if (state.env?.embedDepth) return false;
    const max = state.posMax;
    if (state.src.charCodeAt(state.pos) !== 0x21) return false;
    if (state.pos + 2 >= max || state.src.charCodeAt(state.pos + 1) !== 0x5B || state.src.charCodeAt(state.pos + 2) !== 0x5B) return false;
    let end = state.pos + 3;
    while (end < max && state.src.charCodeAt(end) !== 0x0A && state.src.charCodeAt(end) !== 0x0D) {
      if (state.src.charCodeAt(end) === 0x5D && end + 1 < max && state.src.charCodeAt(end + 1) === 0x5D) break;
      end += 1;
    }
    if (end + 1 >= max || state.src.charCodeAt(end) !== 0x5D || state.src.charCodeAt(end + 1) !== 0x5D) return false;
    const raw = state.src.slice(state.pos + 3, end);
    const pipe = raw.indexOf('|');
    const target = (pipe === -1 ? raw : raw.slice(0, pipe)).trim();
    const filePart = target.split('#')[0].trim();
    if (!filePart || NoteModel.isImageFile(filePart)) return false;
    let label = (pipe === -1 ? target : raw.slice(pipe + 1)).trim();
    if (!label) label = target;
    if (!silent) {
      const token = state.push('wiki_embed', '', 0);
      token.meta = { target, label };
    }
    state.pos = end + 2;
    return true;
  });
  markdown.renderer.rules.wiki_embed = (tokens, index) => {
    const { target, label } = tokens[index].meta;
    const escape = markdown.utils.escapeHtml;
    return `<aside class="note-embed" data-embed="${escape(target)}"><a class="wiki-link" data-wiki="${escape(target)}" href="#">${escape(label)}</a></aside>`;
  };
  markdown.renderer.rules.wiki_link = (tokens, index) => {
    const { target, label } = tokens[index].meta;
    const escape = markdown.utils.escapeHtml;
    return `<a class="wiki-link" data-wiki="${escape(target)}" href="#">${escape(label)}</a>`;
  };

  function t(key) { return words[language][key]; }

  function errorText(error) {
    return typeof error === 'string' ? error : String(error?.message || error);
  }

  function localError(error) {
    const message = errorText(error).replace(/^Error:\s*/, '');
    const key = KNOWN_ERRORS.get(message);
    return key ? t(key) : message;
  }

  function showToast(message) {
    const toast = $('toast');
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 4500);
  }

  function scrollBehavior() {
    return matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  }

  function currentScroll() {
    return $('documentScroller').scrollTop;
  }

  function decodeBytes(buffer) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    try {
      if (bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(3));
      }
      if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE) {
        return new TextDecoder('utf-16le', { fatal: true }).decode(bytes.subarray(2));
      }
      if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
        return new TextDecoder('utf-16be', { fatal: true }).decode(bytes.subarray(2));
      }
      try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      } catch {
        return new TextDecoder('euc-kr', { fatal: true }).decode(bytes);
      }
    } catch {
      const error = new Error(t('encoding'));
      error.name = 'EncodingError';
      throw error;
    }
  }

  function setLanguage(value) {
    language = value === 'ko' ? 'ko' : 'en';
    localStorage.setItem('markdown-viewer-language', language);
    document.documentElement.lang = language;
    $('languageSelect').value = language;
    document.querySelectorAll('[data-i18n]').forEach((element) => { element.textContent = t(element.dataset.i18n); });
    document.querySelectorAll('[data-i18n-title]').forEach((element) => {
      element.title = t(element.dataset.i18nTitle);
      element.setAttribute('aria-label', t(element.dataset.i18nTitle));
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((element) => { element.placeholder = t(element.dataset.i18nPlaceholder); });
    $('searchInput').setAttribute('aria-label', t('search'));
    $('fileFilter').setAttribute('aria-label', t('filterFiles'));
    $('tagList').setAttribute('aria-label', t('filterTags'));
    $('quickSwitchInput').setAttribute('aria-label', t('quickSwitch'));
    if (!$('quickSwitch').hidden) renderQuickSwitch();
    if (folderHits) renderFileHits(folderHits);
    if (documentData) {
      buildOutline();
      updateFooter();
      updateSearchCount();
      localizeAlerts();
    }
    refreshUpdateUi();
    applyReading();
    refreshThemeButton();
    updateSidebar();
    updateHistoryButtons();
  }

  function nextTheme() {
    if (themePreference === 'system') return 'light';
    if (themePreference === 'light') return 'dark';
    return 'system';
  }

  function refreshThemeButton() {
    const next = nextTheme();
    const label = t(next === 'system' ? 'themeSystem' : next === 'light' ? 'themeLight' : 'themeDark');
    $('themeButton').title = label;
    $('themeButton').setAttribute('aria-label', label);
  }

  function applyTheme() {
    const resolved = themePreference === 'system'
      ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : themePreference;
    document.documentElement.dataset.theme = resolved;
    const color = document.querySelector('meta[name="theme-color"]');
    if (color) color.content = resolved === 'dark' ? '#141c28' : '#f5f6f8';
    refreshThemeButton();
  }

  let focusMode = false;

  function setFocus(on) {
    focusMode = Boolean(on) && !$('reader').hidden;
    if (focusMode) document.documentElement.dataset.focus = 'true';
    else delete document.documentElement.dataset.focus;
    $('focusButton').classList.toggle('selected', focusMode);
    $('focusButton').setAttribute('aria-pressed', focusMode ? 'true' : 'false');
    $('focusExit').hidden = !focusMode;
    if (focusMode) hidePeek();
    hideFootnote();
  }

  let lightboxImages = [];
  let lightboxIndex = 0;

  function closeLightbox() {
    $('lightbox').hidden = true;
    $('lightboxImage').removeAttribute('src');
    $('lightboxImage').alt = '';
    $('lightboxPrev').hidden = true;
    $('lightboxNext').hidden = true;
    lightboxImages = [];
    lightboxIndex = 0;
  }

  function previewImages() {
    return [...$('preview').querySelectorAll('img')].filter((image) => image.src && !image.closest('a'));
  }

  function showLightbox() {
    const image = lightboxImages[lightboxIndex];
    if (!image?.src) {
      closeLightbox();
      return;
    }
    hidePeek();
    hideFootnote();
    $('lightboxImage').src = image.src;
    $('lightboxImage').alt = image.alt || '';
    $('lightbox').hidden = false;
    const many = lightboxImages.length > 1;
    $('lightboxPrev').hidden = !many;
    $('lightboxNext').hidden = !many;
  }

  function openLightbox(image) {
    if (!image?.src) return;
    const images = previewImages();
    const index = images.indexOf(image);
    lightboxImages = images.length ? images : [image];
    lightboxIndex = index === -1 ? 0 : index;
    showLightbox();
  }

  function stepLightbox(delta) {
    if ($('lightbox').hidden || lightboxImages.length < 2) return;
    lightboxIndex = (lightboxIndex + delta + lightboxImages.length) % lightboxImages.length;
    showLightbox();
  }

  function hideFootnote() {
    $('footnotePop').hidden = true;
    $('footnotePop').dataset.for = '';
    $('footnotePopBody').replaceChildren();
  }

  function showFootnote(anchor) {
    const id = (anchor.getAttribute('href') || '').slice(1);
    const item = id ? document.getElementById(id) : null;
    if (!item || !$('preview').contains(item)) return;
    if (!$('footnotePop').hidden && $('footnotePop').dataset.for === id) {
      hideFootnote();
      return;
    }
    hidePeek();
    const body = item.cloneNode(true);
    body.querySelector('.footnote-back')?.remove();
    $('footnotePopBody').replaceChildren(...body.childNodes);
    $('footnotePop').dataset.for = id;
    $('footnotePop').hidden = false;
    const pop = $('footnotePop');
    const rect = anchor.getBoundingClientRect();
    const width = pop.offsetWidth || 320;
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    let top = rect.bottom + 8;
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
    const height = pop.offsetHeight;
    if (top + height > window.innerHeight - 12) pop.style.top = `${Math.max(12, rect.top - height - 8)}px`;
  }

  function applyReading() {
    document.documentElement.style.setProperty('--reading-size', `${fontSize}px`);
    document.documentElement.style.setProperty('--reading-measure', MEASURES[measure]);
    document.documentElement.dataset.measure = measure;
    $('fontSmallerButton').disabled = fontSize === FONT_SIZES[0];
    $('fontLargerButton').disabled = fontSize === FONT_SIZES.at(-1);
    const widthKey = measure === 'narrow' ? 'widthNarrow' : measure === 'wide' ? 'widthWide' : 'widthNormal';
    $('widthButton').title = t(widthKey);
    $('widthButton').setAttribute('aria-label', t(widthKey));
  }

  function refreshUpdateUi() {
    $('updateCheckButton').textContent = t(updateBusy && updateMessageKey !== 'installingUpdate' ? 'checkingUpdates' : 'checkUpdates');
    if (updateMessageKey) {
      $('updateMessage').textContent = t(updateMessageKey).replace('{version}', updateVersion || '');
    }
  }

  async function prepareUpdate(manual = false) {
    if (!desktop || updateBusy) return;
    updateBusy = true;
    $('updateCheckButton').disabled = true;
    refreshUpdateUi();
    try {
      const version = await invoke('prepare_update');
      updateVersion = version;
      if (version) {
        updateMessageKey = 'updateAvailable';
        $('updateInstallButton').hidden = false;
        $('updateBanner').hidden = false;
      } else {
        updateMessageKey = null;
        $('updateBanner').hidden = true;
        $('updateInstallButton').hidden = true;
        if (manual) showToast(t('noUpdate'));
      }
    } catch (error) {
      console.error('Update check failed:', error);
      if (manual) showToast(t('updateFailed'));
    } finally {
      updateBusy = false;
      $('updateCheckButton').disabled = false;
      refreshUpdateUi();
    }
  }

  async function installUpdate() {
    if (!desktop || updateBusy || !updateVersion) return;
    updateBusy = true;
    updateMessageKey = 'installingUpdate';
    $('updateCheckButton').disabled = true;
    $('updateInstallButton').disabled = true;
    refreshUpdateUi();
    try {
      await invoke('install_update');
    } catch (error) {
      console.error('Update installation failed:', error);
      updateMessageKey = 'installFailed';
      updateBusy = false;
      $('updateCheckButton').disabled = false;
      $('updateInstallButton').disabled = false;
      refreshUpdateUi();
    }
  }

  function setMode(value) {
    const held = suspendScrollSave;
    suspendScrollSave = true;
    mode = value;
    $('preview').hidden = value !== 'preview';
    $('source').hidden = value !== 'source';
    $('previewButton').classList.toggle('selected', value === 'preview');
    $('sourceButton').classList.toggle('selected', value === 'source');
    $('documentScroller').scrollTop = 0;
    updateSidebar();
    runSearch();
    if (!held) requestAnimationFrame(() => { suspendScrollSave = false; });
  }

  function currentLibraryFile() {
    const path = documentData?.path || '';
    const relative = documentData?.webRelative || '';
    return libraryFiles.find((item) => (path && item.path === path) || (relative && item.relative === relative)) || null;
  }

  function updateFooter() {
    if (!documentData) return;
    const footer = $('documentFooter');
    footer.replaceChildren();
    const counts = document.createElement('span');
    const lineCount = documentData.text.split(/\r\n|\r|\n/).length;
    const wordCount = documentData.text.trim() ? documentData.text.trim().split(/\s+/u).length : 0;
    counts.textContent = `${lineCount.toLocaleString()} ${t('lines')} · ${wordCount.toLocaleString()} ${t('words')}`;
    footer.append(counts);
    const tags = currentLibraryFile()?.tags || [];
    if (!tags.length) return;
    const list = document.createElement('span');
    list.className = 'footer-tags';
    list.setAttribute('aria-label', t('filterTags'));
    for (const tag of tags) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tag-chip';
      button.textContent = tag;
      const pressed = activeTag.toLocaleLowerCase() === tag.toLocaleLowerCase();
      button.classList.toggle('selected', pressed);
      button.setAttribute('aria-pressed', pressed ? 'true' : 'false');
      button.addEventListener('click', () => setActiveTag(tag));
      list.append(button);
    }
    footer.append(list);
  }

  function slugify(value) {
    const slug = value.trim().toLocaleLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, '')
      .replace(/\s+/g, '-');
    return slug || 'section';
  }

  function pauseSpy() {
    spyPaused = true;
    clearTimeout(spyTimer);
    spyTimer = setTimeout(() => { spyPaused = false; }, 700);
  }

  function outlineHeadings() {
    return [...$('preview').querySelectorAll('h1,h2,h3,h4,h5,h6')].filter((heading) => !heading.closest('.note-embed'));
  }

  function updateScrollSpy() {
    if (spyPaused || mode !== 'preview' || $('reader').hidden) return;
    const headings = outlineHeadings();
    if (!headings.length) return;
    const line = $('documentScroller').getBoundingClientRect().top + 56;
    let current = headings[0];
    for (const heading of headings) {
      if (heading.getBoundingClientRect().top <= line) current = heading;
      else break;
    }
    for (const link of $('outlineList').querySelectorAll('a')) {
      const active = link.getAttribute('href') === `#${current.id}`;
      link.classList.toggle('active', active);
      if (active) revealOutlineLink(link);
    }
  }

  function revealOutlineLink(link) {
    const panel = $('outlinePanel');
    const panelRect = panel.getBoundingClientRect();
    const linkRect = link.getBoundingClientRect();
    if (linkRect.top < panelRect.top) panel.scrollTop -= panelRect.top - linkRect.top;
    else if (linkRect.bottom > panelRect.bottom) panel.scrollTop += linkRect.bottom - panelRect.bottom;
  }

  function buildOutline() {
    const list = $('outlineList');
    list.replaceChildren();
    $('outlinePanel').scrollTop = 0;
    const headings = outlineHeadings();
    const seen = new Map();
    if (!headings.length) {
      const empty = document.createElement('span');
      empty.className = 'outline-empty';
      empty.textContent = t('emptyOutline');
      list.append(empty);
      return;
    }
    for (const heading of headings) {
      const base = slugify(heading.textContent);
      const count = seen.get(base) || 0;
      seen.set(base, count + 1);
      heading.id = count === 0 ? base : `${base}-${count}`;
      const link = document.createElement('a');
      link.href = `#${heading.id}`;
      link.className = `level-${heading.tagName.substring(1)}`;
      link.textContent = heading.textContent;
      link.title = heading.textContent;
      link.addEventListener('click', (event) => {
        event.preventDefault();
        pauseSpy();
        heading.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
        list.querySelectorAll('a').forEach((item) => item.classList.remove('active'));
        link.classList.add('active');
        if (matchMedia('(max-width: 800px)').matches) {
          sidebarOpen = false;
          updateSidebar();
        }
      });
      list.append(link);
    }
  }

  function localizeAlerts() {
    for (const title of $('preview').querySelectorAll('.alert-title')) {
      const key = ALERT_KEYS[title.dataset.alert];
      if (key) title.textContent = t(key);
    }
  }

  function revokeUrls() {
    for (const url of objectUrls) URL.revokeObjectURL(url);
    objectUrls = [];
  }

  async function loadImages(version, root = $('preview')) {
    for (const image of root.querySelectorAll('img[data-local-src]')) {
      if (version !== renderVersion) return;
      const source = image.dataset.localSrc;
      const embedded = image.dataset.localDoc || '';
      try {
        if (desktop) {
          const documentPath = embedded || documentData?.path;
          if (!documentPath) throw new Error('unavailable');
          image.src = await invoke('read_relative_image', {
            documentPath,
            imagePath: decodeURIComponent(source.split(/[?#]/)[0])
          });
        } else {
          const dir = embedded
            ? libraryFiles.find((file) => String(file.relative || '').replace(/\\/g, '/') === embedded.replace(/\\/g, '/'))?.parent
            : documentData?.webDir;
          if (!dir) throw new Error('unavailable');
          const file = await readWebImage(dir, source);
          const url = URL.createObjectURL(file);
          objectUrls.push(url);
          image.src = url;
        }
      } catch {
        image.replaceWith(document.createTextNode(image.alt || t('imageUnavailable')));
      }
    }
  }

  async function textForEmbed(file) {
    if (documentData && ((file.path && documentData.path === file.path) || (file.relative && documentData.webRelative && String(file.relative).replace(/\\/g, '/') === String(documentData.webRelative).replace(/\\/g, '/')))) {
      return documentData.text || '';
    }
    if (file.handle) {
      const blob = await file.handle.getFile();
      validateName(blob.name, blob.size);
      return decodeBytes(await blob.arrayBuffer()).replace(/^\uFEFF/, '');
    }
    if (desktop && file.path) {
      const data = await invoke('read_document', { path: file.path });
      return data?.text || '';
    }
    return '';
  }

  async function fillEmbed(embed, version) {
    const raw = embed.dataset.embed || '';
    const hashAt = raw.indexOf('#');
    const filePart = (hashAt === -1 ? raw : raw.slice(0, hashAt)).trim();
    let heading = hashAt === -1 ? '' : raw.slice(hashAt + 1).trim();
    try { heading = decodeURIComponent(heading); } catch { /* Keep the raw fragment. */ }
    const file = filePart && libraryFiles.length ? findLibraryFile(filePart) : null;
    const markMissing = () => {
      embed.classList.add('missing');
      embed.querySelector('a.wiki-link')?.classList.add('wiki-missing');
    };
    if (!file) {
      markMissing();
      return;
    }
    let text = '';
    try {
      text = await textForEmbed(file);
    } catch {
      text = '';
    }
    if (version !== renderVersion) return;
    const section = hideNoteComments(NoteModel.embedSection(text, heading) || '');
    if (heading && !section) {
      markMissing();
      return;
    }
    const env = { footnotes: new Map(), footnoteOrder: new Map(), embedDepth: 1 };
    const safe = DOMPurify.sanitize(markdown.render(section || '', env), {
      USE_PROFILES: { html: true },
      FORBID_ATTR: ['style'],
      RETURN_DOM_FRAGMENT: true
    });
    if (version !== renderVersion) return;
    const body = document.createElement('div');
    body.className = 'note-embed-body';
    body.append(safe);
    const docAttr = file.path || String(file.relative || '').replace(/\\/g, '/');
    if (docAttr) {
      for (const image of body.querySelectorAll('img[data-local-src]')) image.dataset.localDoc = docAttr;
    }
    const link = document.createElement('a');
    link.className = 'wiki-link note-embed-open';
    link.dataset.wiki = raw;
    link.href = '#';
    link.textContent = fileLabel(file);
    embed.replaceChildren(body, link);
    renderMath(body);
    localizeAlerts();
    markWikiLinks();
    await loadImages(version, body);
  }

  async function loadEmbeds(version) {
    const embeds = [...$('preview').querySelectorAll('aside.note-embed[data-embed]')];
    for (const embed of embeds) {
      if (version !== renderVersion) return;
      await fillEmbed(embed, version);
    }
    if (version !== renderVersion) return;
    if (embeds.length) buildOutline();
    for (const embed of embeds) {
      if (embed.isConnected) embed.dataset.ready = 'true';
    }
  }

  async function readWebImage(dirHandle, source) {
    const parts = decodeURIComponent(source.split(/[?#]/)[0]).split(/[\\/]/).filter(Boolean);
    if (!parts.length || parts.some((part) => part === '.' || part === '..')) throw new Error('outside');
    let dir = dirHandle;
    for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part);
    const file = await (await dir.getFileHandle(parts.at(-1))).getFile();
    if (file.size > 8 * 1024 * 1024) throw new Error('large');
    if (!/\.(png|jpe?g|gif|webp)$/i.test(file.name)) throw new Error('type');
    return file;
  }

  function extractFootnotes(text) {
    const newline = text.includes('\r\n') ? '\r\n' : '\n';
    const lines = text.split(/\r?\n/);
    const definitions = new Map();
    let fence = null;
    const kept = [];
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      const fenceMatch = /^(?: {0,3})(`{3,}|~{3,})(.*)$/.exec(line);
      if (fenceMatch) {
        const marker = fenceMatch[1][0];
        if (!fence) fence = { marker, length: fenceMatch[1].length };
        else if (fence.marker === marker && fenceMatch[1].length >= fence.length && fenceMatch[2].trim() === '') fence = null;
        kept.push(line);
        continue;
      }
      if (!fence) {
        const definition = /^ {0,3}\[\^([\p{L}\p{N}_.-]+)\]:[ \t]*(.*)$/u.exec(line);
        if (definition) {
          const parts = [definition[2]];
          while (index + 1 < lines.length) {
            const next = lines[index + 1];
            if (next === '') {
              const after = lines[index + 2];
              if (after !== undefined && /^[ \t]/.test(after)) {
                parts.push('');
                index += 1;
                continue;
              }
              break;
            }
            if (/^[ \t]/.test(next)) {
              parts.push(next.replace(/^(?: {1,4}|\t)/, ''));
              index += 1;
              continue;
            }
            break;
          }
          if (!definitions.has(definition[1])) definitions.set(definition[1], parts.join('\n').trim());
          continue;
        }
      }
      kept.push(line);
    }
    return { body: kept.join(newline), definitions };
  }

  function fenceAt(line) {
    const match = /^(?: {0,3})(`{3,}|~{3,})(.*)$/.exec(line);
    if (!match) return null;
    return { marker: match[1][0], length: match[1].length, info: match[2] };
  }

  function commentEnd(text, from) {
    let index = from;
    while (index < text.length) {
      if (index === 0 || text[index - 1] === '\n') {
        const end = text.indexOf('\n', index);
        const line = text.slice(index, end === -1 ? text.length : end).replace(/\r$/, '');
        if (fenceAt(line)) return -1;
      }
      if (text.startsWith('%%', index)) return index;
      index += 1;
    }
    return -1;
  }

  function hideNoteComments(text) {
    let out = '';
    let index = 0;
    let fence = null;
    while (index < text.length) {
      const atLine = index === 0 || text[index - 1] === '\n';
      if (atLine) {
        const end = text.indexOf('\n', index);
        const next = end === -1 ? text.length : end + 1;
        const line = text.slice(index, end === -1 ? text.length : end).replace(/\r$/, '');
        const found = fenceAt(line);
        if (found && !fence) fence = found;
        else if (found && fence && found.marker === fence.marker && found.length >= fence.length && found.info.trim() === '') fence = null;
        if (fence || /^(?: {4}|\t)/.test(line)) {
          out += text.slice(index, next);
          index = next;
          continue;
        }
      }
      if (text[index] === '`') {
        let ticks = 1;
        while (text[index + ticks] === '`') ticks += 1;
        const marker = '`'.repeat(ticks);
        const closer = text.indexOf(marker, index + ticks);
        const newline = text.indexOf('\n', index);
        if (closer !== -1 && (newline === -1 || closer < newline)) {
          out += text.slice(index, closer + ticks);
          index = closer + ticks;
          continue;
        }
      }
      if (text.startsWith('%%', index)) {
        const close = commentEnd(text, index + 2);
        if (close === -1) {
          out += text.slice(index);
          break;
        }
        index = close + 2;
        continue;
      }
      out += text[index];
      index += 1;
    }
    return out;
  }

  function prepareMarkdown(text) {
    const preview = NoteModel.previewDocument(text);
    const notes = extractFootnotes(preview.body);
    const definitions = new Map();
    for (const [id, body] of notes.definitions) definitions.set(id, hideNoteComments(body));
    return { body: hideNoteComments(notes.body), title: preview.title, footnotes: definitions };
  }

  function renderFootnotes(env) {
    if (!env.footnoteOrder?.size) return '';
    const label = markdown.utils.escapeHtml(t('footnoteBack'));
    const items = [];
    for (const [id, number] of env.footnoteOrder) {
      const inner = markdown.render(env.footnotes.get(id) || '');
      items.push(`<li id="fn-${number}">${inner}<a class="footnote-back" href="#fnref-${number}" data-i18n-title="footnoteBack" title="${label}" aria-label="${label}">↩</a></li>`);
    }
    return `<section class="footnotes"><ol>${items.join('')}</ol></section>`;
  }

  function renderMath(root) {
    if (!window.katex) return;
    for (const node of [...root.querySelectorAll('.math-pending')]) {
      const display = node.dataset.display === 'true';
      const formula = node.textContent || '';
      const target = document.createElement(display ? 'div' : 'span');
      target.className = display ? 'math-display' : 'math-inline';
      try {
        // The formula is text. KaTeX may not add links or raw HTML from the note.
        window.katex.render(formula, target, {
          throwOnError: false,
          displayMode: display,
          trust: false,
          strict: 'ignore',
          maxExpand: 1000
        });
      } catch {
        target.textContent = formula;
      }
      node.replaceWith(target);
    }
  }

  function renderDocument(data, options = {}) {
    const keptSearch = options.preserveSearch ? $('searchInput').value : '';
    suspendScrollSave = true;
    documentData = data;
    const version = ++renderVersion;
    const prepared = prepareMarkdown(data.text);
    $('fileName').textContent = data.name;
    $('fileName').title = data.path || data.webRelative || data.name;
    document.title = `${prepared.title || data.name} — Markdown Viewer`;
    $('welcome').hidden = true;
    $('reader').hidden = false;
    $('toolbar').hidden = false;
    $('returnButton').hidden = true;
    $('sourceText').textContent = data.text;
    const env = { footnotes: prepared.footnotes, footnoteOrder: new Map() };
    const safe = DOMPurify.sanitize(markdown.render(prepared.body, env) + renderFootnotes(env), {
      USE_PROFILES: { html: true },
      FORBID_ATTR: ['style'],
      RETURN_DOM_FRAGMENT: true
    });
    $('preview').replaceChildren(safe);
    renderMath($('preview'));
    if (prepared.title && !$('preview').querySelector('h1')) {
      const heading = document.createElement('h1');
      heading.textContent = prepared.title;
      $('preview').prepend(heading);
    }
    closeLightbox();
    hideFootnote();
    revokeUrls();
    localizeAlerts();
    markWikiLinks();
    buildOutline();
    updateFooter();
    $('searchInput').value = keptSearch;
    keepSearchScroll = Boolean(options.preserveSearch && keptSearch);
    setMode(mode);
    keepSearchScroll = false;
    loadImages(version);
    loadEmbeds(version);
    syncOpenTitle(data);
    refreshBacklinks();
    renderOutgoing();
    armWatch(data);
  }

  function sameDocument(left, right) {
    if (!left || !right) return false;
    if (left.path && right.path) return left.path === right.path;
    return Boolean(left.webRoot && left.webRoot === right.webRoot && left.webRelative && left.webRelative === right.webRelative);
  }

  function showDocument(data, options = {}) {
    if (!data) return;
    const record = options.record !== false;
    const scroll = Object.hasOwn(options, 'scroll') ? options.scroll : undefined;
    if (documentData?.path && !$('reader').hidden && documentData.path !== data.path) {
      rememberScroll(documentData.path, currentScroll());
    }
    const top = scroll ?? savedScroll(data);
    if (record) {
      if (historyIndex >= 0 && !$('reader').hidden) history[historyIndex].scroll = currentScroll();
      if (sameDocument(history[historyIndex]?.data, data)) {
        history[historyIndex].data = data;
        history[historyIndex].scroll = top;
      } else {
        history = history.slice(0, historyIndex + 1);
        history.push({ data, scroll: top });
        if (history.length > 40) history.shift();
        historyIndex = history.length - 1;
      }
    }
    renderDocument(data, { preserveSearch: Boolean(options.preserveSearch) });
    const hash = pendingHash;
    pendingHash = '';
    requestAnimationFrame(() => {
      if (!(hash && scrollToHash(hash))) $('documentScroller').scrollTop = top;
      if (record && history[historyIndex]) history[historyIndex].scroll = currentScroll();
      suspendScrollSave = false;
      updateScrollSpy();
    });
    updateHistoryButtons();
    rememberRecent(data);
    markCurrentFile();
  }

  function goHistory(delta) {
    const next = historyIndex + delta;
    if (next < 0 || next >= history.length) return;
    if (!$('reader').hidden) {
      history[historyIndex].scroll = currentScroll();
      if (history[historyIndex].data?.path) rememberScroll(history[historyIndex].data.path, currentScroll());
    }
    historyIndex = next;
    const entry = history[historyIndex];
    renderDocument(entry.data);
    requestAnimationFrame(() => {
      $('documentScroller').scrollTop = entry.scroll || 0;
      suspendScrollSave = false;
      updateScrollSpy();
    });
    updateHistoryButtons();
    markCurrentFile();
  }

  function updateHistoryButtons() {
    $('backButton').disabled = historyIndex <= 0;
    $('forwardButton').disabled = historyIndex < 0 || historyIndex >= history.length - 1;
  }

  function showWelcome() {
    setFocus(false);
    closeLightbox();
    hideFootnote();
    stopWatching();
    if (documentData?.path && !$('reader').hidden) rememberScroll(documentData.path, currentScroll());
    $('welcome').hidden = false;
    $('reader').hidden = true;
    $('toolbar').hidden = true;
    $('fileName').textContent = '';
    document.title = 'Markdown Viewer';
    $('returnButton').hidden = historyIndex < 0;
    renderRecent();
  }

  function noteWatchKey(data) {
    if (!data) return '';
    if (data.path) return `path:${data.path}`;
    const relative = String(data.webRelative || '').replace(/\\/g, '/');
    if (!relative) return '';
    const listed = libraryFiles.some((file) => file.handle && String(file.relative || '').replace(/\\/g, '/') === relative);
    return listed ? `web:${relative}` : '';
  }

  function watchedLibraryFile(data) {
    const relative = String(data?.webRelative || '').replace(/\\/g, '/');
    if (!relative) return null;
    return libraryFiles.find((file) => file.handle && String(file.relative || '').replace(/\\/g, '/') === relative) || null;
  }

  function stopWatching() {
    window.clearTimeout(watchTimer);
    watchTimer = 0;
    watchToken += 1;
    watchKey = '';
    watchStamp = '';
  }

  function scheduleWatch() {
    window.clearTimeout(watchTimer);
    watchTimer = 0;
    if (!watchKey || document.hidden) return;
    const token = watchToken;
    watchTimer = window.setTimeout(() => { void checkOpenNote(token); }, 1200);
  }

  function armWatch(data) {
    const key = noteWatchKey(data);
    if (!key) {
      stopWatching();
      return;
    }
    if (key !== watchKey) {
      watchKey = key;
      watchStamp = '';
      watchToken += 1;
    }
    scheduleWatch();
  }

  function stampLabel(stamp) {
    return `${stamp.modified_ms}:${stamp.len}`;
  }

  async function currentStamp(data) {
    if (desktop && data.path) return invoke('note_stamp', { path: data.path });
    const file = watchedLibraryFile(data);
    if (!file) return null;
    const blob = await file.handle.getFile();
    return { modified_ms: blob.lastModified, len: blob.size };
  }

  async function rereadOpenNote(data) {
    if (desktop && data.path) return invoke('read_document', { path: data.path });
    const file = watchedLibraryFile(data);
    if (!file) return null;
    const blob = await file.handle.getFile();
    validateName(blob.name, blob.size);
    return {
      name: blob.name,
      path: null,
      text: decodeBytes(await blob.arrayBuffer()).replace(/^\uFEFF/, ''),
      webDir: file.parent,
      webRoot,
      webRelative: file.relative
    };
  }

  async function checkOpenNote(token) {
    watchTimer = 0;
    const data = documentData;
    if (token !== watchToken || !data || noteWatchKey(data) !== watchKey) return;
    try {
      const stamp = await currentStamp(data);
      if (token !== watchToken || !sameDocument(documentData, data) || !stamp) return;
      const label = stampLabel(stamp);
      if (!watchStamp) {
        watchStamp = label;
      } else if (watchStamp !== label) {
        const scroll = currentScroll();
        const next = await rereadOpenNote(data);
        if (token !== watchToken || !sameDocument(documentData, data) || !next) return;
        watchStamp = label;
        if (next.text !== data.text) {
          showDocument(next, { scroll, preserveSearch: true });
          return;
        }
      }
    } catch (error) {
      console.error('Could not refresh the open note:', error);
    }
    if (token === watchToken) scheduleWatch();
  }

  function readRecent() {
    try {
      const parsed = JSON.parse(localStorage.getItem('markdown-viewer-recent') || '[]');
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item) => item && typeof item.path === 'string' && typeof item.name === 'string');
    } catch {
      return [];
    }
  }

  function renderRecent() {
    const recent = readRecent();
    const list = $('recentList');
    list.replaceChildren();
    $('recent').hidden = recent.length === 0;
    for (const item of recent) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = item.name;
      button.title = item.path;
      button.addEventListener('click', () => openPath(item.path));
      list.append(button);
    }
  }

  function readScrolls() {
    try {
      const parsed = JSON.parse(localStorage.getItem('markdown-viewer-scrolls') || '{}');
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
      return parsed;
    } catch {
      return {};
    }
  }

  function savedScroll(data) {
    if (!data?.path) return 0;
    const value = Number(readScrolls()[data.path]);
    return Number.isFinite(value) && value > 0 ? value : 0;
  }

  function rememberScroll(path, scroll) {
    if (!path || !Number.isFinite(scroll)) return;
    const map = readScrolls();
    delete map[path];
    if (scroll > 8) map[path] = Math.round(scroll);
    const entries = Object.entries(map).slice(-40);
    localStorage.setItem('markdown-viewer-scrolls', JSON.stringify(Object.fromEntries(entries)));
  }

  function scheduleScrollSave() {
    if (suspendScrollSave || !documentData?.path || $('reader').hidden) return;
    clearTimeout(scrollSaveTimer);
    scrollSaveTimer = setTimeout(() => {
      if (documentData?.path && !$('reader').hidden) rememberScroll(documentData.path, currentScroll());
    }, 200);
  }

  function rememberRecent(data) {
    if (!data?.path) return;
    const recent = readRecent().filter((item) => item.path !== data.path);
    recent.unshift({ name: data.name, path: data.path });
    localStorage.setItem('markdown-viewer-recent', JSON.stringify(recent.slice(0, 8)));
    renderRecent();
  }

  function forgetRecent(path) {
    const recent = readRecent().filter((item) => item.path !== path);
    localStorage.setItem('markdown-viewer-recent', JSON.stringify(recent));
    renderRecent();
  }

  function isInsideRoot(filePath, root) {
    const separator = root.includes('\\') ? '\\' : '/';
    const prefix = root.endsWith(separator) ? root : root + separator;
    return filePath.startsWith(prefix);
  }

  function updateSidebar() {
    const showFiles = libraryFiles.length > 0;
    const showOutline = mode === 'preview';
    $('filesPanel').hidden = !showFiles;
    $('outlinePanel').hidden = !showOutline;
    const available = showFiles || (showOutline && Boolean(documentData));
    $('sidebar').hidden = !available || !sidebarOpen;
    $('outlineButton').hidden = !available;
    $('outlineButton').textContent = showFiles ? t('contents') : t('outline');
    $('outlineButton').classList.toggle('selected', sidebarOpen && available);
    $('libraryNote').hidden = !libraryTruncated;
  }

  function fileLabel(file) {
    const title = (file.title || '').trim();
    return title || file.name || (file.relative || '').split('/').pop() || '';
  }

  function fillFileButton(button, file) {
    const label = fileLabel(file);
    const name = file.name || (file.relative || '').split('/').pop() || label;
    button.replaceChildren();
    const title = document.createElement('span');
    title.className = 'file-title';
    title.textContent = label;
    button.append(title);
    if (label !== name) {
      const path = document.createElement('span');
      path.className = 'file-path';
      path.textContent = name;
      button.append(path);
    }
    button.title = file.relative || name;
    button.dataset.name = name;
    if ((file.title || '').trim()) button.dataset.title = file.title.trim();
    else delete button.dataset.title;
    if (file.tags?.length) button.dataset.tags = file.tags.join('\n');
    else delete button.dataset.tags;
    if (file.aliases?.length) button.dataset.aliases = file.aliases.join('\n');
    else delete button.dataset.aliases;
  }

  function syncOpenTitle(data) {
    const meta = noteMeta(data?.text || '');
    const path = data?.path || '';
    const relative = data?.webRelative || '';
    const file = libraryFiles.find((item) => (path && item.path === path) || (relative && item.relative === relative));
    if (!file) return;
    const sameTitle = (file.title || '') === meta.title;
    const sameTags = (file.tags || []).join('\n') === meta.tags.join('\n');
    const sameAliases = (file.aliases || []).join('\n') === (meta.aliases || []).join('\n');
    if (sameTitle && sameTags && sameAliases) return;
    file.title = meta.title;
    file.tags = meta.tags;
    file.aliases = meta.aliases || [];
    const button = [...$('fileList').querySelectorAll('.file-link')].find((item) => (path && item.dataset.path === path) || (relative && item.dataset.relative === relative));
    if (button) {
      fillFileButton(button, file);
      if (path) button.dataset.path = path;
      if (relative) button.dataset.relative = relative;
      button.classList.add('active');
    }
    renderTagList();
    applyFileFilter();
    updateFooter();
  }

  async function noteMetaFromHandle(handle) {
    try {
      const blob = await handle.getFile();
      if (blob.size > 10 * 1024 * 1024) return { title: '', tags: [], aliases: [] };
      const bytes = new Uint8Array(await blob.slice(0, Math.min(blob.size, 16 * 1024)).arrayBuffer());
      const text = decodeSearchBytes(bytes);
      return text ? noteMeta(text) : { title: '', tags: [], aliases: [] };
    } catch {
      return { title: '', tags: [], aliases: [] };
    }
  }

  function setActiveTag(label) {
    activeTag = activeTag.toLocaleLowerCase() === label.toLocaleLowerCase() ? '' : label;
    renderTagList();
    applyFileFilter();
    updateFooter();
  }

  function renderTagList() {
    const row = $('tagList');
    const seen = new Map();
    for (const file of libraryFiles) {
      for (const tag of file.tags || []) {
        const key = tag.toLocaleLowerCase();
        if (!seen.has(key)) seen.set(key, tag);
      }
    }
    if (activeTag && !seen.has(activeTag.toLocaleLowerCase())) activeTag = '';
    row.replaceChildren();
    row.setAttribute('aria-label', t('filterTags'));
    if (!seen.size) {
      row.hidden = true;
      return;
    }
    row.hidden = false;
    const chips = [...seen.entries()].sort((left, right) => left[0].localeCompare(right[0]));
    for (const [key, label] of chips) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tag-chip';
      button.textContent = label;
      const pressed = activeTag.toLocaleLowerCase() === key;
      button.classList.toggle('selected', pressed);
      button.setAttribute('aria-pressed', pressed ? 'true' : 'false');
      button.addEventListener('click', () => setActiveTag(label));
      row.append(button);
    }
  }

  function folderDepth(path) {
    return Math.min(3, path.split('/').length - 1);
  }

  function ancestorFolders(relative) {
    const parts = String(relative || '').replace(/\\/g, '/').split('/');
    parts.pop();
    const folders = [];
    let path = '';
    for (const part of parts) {
      path = path ? `${path}/${part}` : part;
      folders.push(path);
    }
    return folders;
  }

  function parentFolders(folderPath) {
    const parts = String(folderPath || '').split('/');
    parts.pop();
    const parents = [];
    let path = '';
    for (const part of parts) {
      path = path ? `${path}/${part}` : part;
      parents.push(path);
    }
    return parents;
  }

  function renderLibrary() {
    const list = $('fileList');
    list.replaceChildren();
    const seenFolders = new Set();
    for (const file of libraryFiles) {
      const relative = String(file.relative || '').replace(/\\/g, '/');
      for (const folderPath of ancestorFolders(relative)) {
        if (seenFolders.has(folderPath)) continue;
        seenFolders.add(folderPath);
        const folder = document.createElement('button');
        folder.type = 'button';
        folder.className = 'folder-link';
        const depth = folderDepth(folderPath);
        if (depth) folder.classList.add(`depth-${depth}`);
        folder.dataset.folder = folderPath;
        const name = document.createElement('span');
        name.className = 'folder-name';
        name.textContent = folderPath.split('/').pop();
        folder.append(name);
        folder.addEventListener('click', () => {
          if ($('fileFilter').value.trim() || activeTag) return;
          if (collapsedFolders.has(folderPath)) collapsedFolders.delete(folderPath);
          else collapsedFolders.add(folderPath);
          applyFileFilter();
        });
        list.append(folder);
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'file-link';
      const depth = folderDepth(relative);
      if (depth) button.classList.add(`depth-${depth}`);
      fillFileButton(button, file);
      if (file.path) button.dataset.path = file.path;
      if (relative) button.dataset.relative = relative;
      button.addEventListener('click', () => {
        if (matchMedia('(max-width: 800px)').matches) {
          sidebarOpen = false;
          updateSidebar();
        }
        openLibraryFile(file);
      });
      list.append(button);
    }
    markCurrentFile();
    renderTagList();
    applyFileFilter();
    updateSidebar();
  }

  function markCurrentFile() {
    const path = documentData?.path || '';
    const relative = documentData?.webRelative || '';
    for (const button of $('fileList').querySelectorAll('.file-link')) {
      const active = (path && button.dataset.path === path) || (relative && button.dataset.relative === relative);
      button.classList.toggle('active', Boolean(active));
    }
  }

  function applyLibrary(listing) {
    activeTag = '';
    collapsedFolders = new Set();
    libraryRoot = listing?.root || null;
    libraryTruncated = Boolean(listing?.truncated);
    libraryFiles = listing?.files || [];
    webRoot = listing?.webRoot || null;
    if (desktop && libraryRoot && !listing?.webRoot) localStorage.setItem('markdown-viewer-folder', libraryRoot);
    renderLibrary();
    refreshBacklinks();
    renderOutgoing();
  }

  function clearLibrary() {
    $('fileFilter').value = '';
    clearFileHits();
    applyLibrary({ root: null, files: [], truncated: false });
  }

  async function adoptLibrary(filePath) {
    if (!desktop || !filePath) return;
    if (libraryRoot && isInsideRoot(filePath, libraryRoot)) {
      markCurrentFile();
      return;
    }
    const separator = filePath.includes('\\') ? '\\' : '/';
    const directory = filePath.slice(0, filePath.lastIndexOf(separator));
    if (!directory) return;
    try {
      applyLibrary(await invoke('list_markdown_files', { directory }));
    } catch (error) {
      console.error('Could not list the document folder:', error);
    }
  }

  function currentLibraryRelative() {
    if (!documentData) return '';
    if (documentData.webRelative) return documentData.webRelative.replace(/\\/g, '/');
    const listed = libraryFiles.find((file) => file.path && file.path === documentData.path);
    if (listed?.relative) return listed.relative.replace(/\\/g, '/');
    if (documentData.path && libraryRoot && isInsideRoot(documentData.path, libraryRoot)) {
      const separator = libraryRoot.includes('\\') ? '\\' : '/';
      const prefix = libraryRoot.endsWith(separator) ? libraryRoot : `${libraryRoot}${separator}`;
      return documentData.path.slice(prefix.length).replace(/\\/g, '/');
    }
    return '';
  }

  function findLibraryFile(target, fromRelative) {
    const origin = fromRelative === undefined ? currentLibraryRelative() : String(fromRelative || '');
    return NoteModel.findLibraryFile(libraryFiles, target, origin);
  }

  async function backlinksInWebLibrary(currentRelative) {
    const hits = [];
    for (const file of libraryFiles) {
      if (hits.length >= 40) break;
      if (file.relative.replace(/\\/g, '/') === currentRelative) continue;
      const text = await libraryFileText(file);
      if (!text) continue;
      for (const match of NoteModel.wikiFileTargets(text)) {
        const resolved = findLibraryFile(match.target, file.relative);
        if (!resolved || resolved.relative.replace(/\\/g, '/') !== currentRelative) continue;
        hits.push({ path: file.path || '', relative: file.relative, line: match.line, snippet: match.snippet, file });
        break;
      }
    }
    return hits;
  }

  function renderBacklinks(hits) {
    const list = $('backlinkList');
    list.replaceChildren();
    if (!hits.length) {
      $('backlinksPanel').hidden = true;
      return;
    }
    for (const hit of hits) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'file-link';
      const file = hit.file || libraryFiles.find((item) => (hit.path && item.path === hit.path) || (hit.relative && item.relative === hit.relative));
      if (file) fillFileButton(button, file);
      else button.textContent = hit.relative || '';
      button.title = hit.snippet || file?.relative || hit.relative || '';
      if (hit.path) button.dataset.path = hit.path;
      if (hit.relative) button.dataset.relative = hit.relative;
      button.addEventListener('click', () => {
        if (matchMedia('(max-width: 800px)').matches) {
          sidebarOpen = false;
          updateSidebar();
        }
        if (file) openLibraryFile(file);
      });
      list.append(button);
    }
    $('backlinksPanel').hidden = false;
  }

  async function refreshBacklinks() {
    const token = ++backlinkToken;
    const current = currentLibraryRelative();
    $('backlinkList').replaceChildren();
    $('backlinksPanel').hidden = true;
    if (!current || libraryFiles.length < 2) return;
    let hits = [];
    try {
      if (desktop && libraryRoot && documentData?.path && isInsideRoot(documentData.path, libraryRoot)) {
        hits = await invoke('backlinks', { directory: libraryRoot, documentPath: documentData.path });
      } else if (libraryFiles.some((file) => file.handle)) {
        hits = await backlinksInWebLibrary(current);
      }
    } catch (error) {
      console.error('Could not list backlinks:', error);
      hits = [];
    }
    if (token !== backlinkToken) return;
    renderBacklinks(hits || []);
  }

  function renderOutgoing() {
    const list = $('outgoingList');
    list.replaceChildren();
    if (!documentData || !libraryFiles.length) {
      $('outgoingPanel').hidden = true;
      return;
    }
    const seen = new Set();
    const items = [];
    for (const match of NoteModel.wikiFileTargets(documentData.text || '')) {
      const file = findLibraryFile(match.target);
      const key = file ? (file.relative || file.path || file.name) : `missing:${match.target.toLocaleLowerCase()}`;
      if (!key || seen.has(key)) continue;
      seen.add(key);
      items.push({ file, target: match.target, snippet: match.snippet });
      if (items.length >= 40) break;
    }
    if (!items.length) {
      $('outgoingPanel').hidden = true;
      return;
    }
    for (const item of items) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'file-link';
      if (item.file) fillFileButton(button, item.file);
      else {
        button.textContent = item.target;
        button.classList.add('missing');
      }
      button.title = item.snippet || item.file?.relative || item.target;
      button.addEventListener('click', () => {
        if (matchMedia('(max-width: 800px)').matches) {
          sidebarOpen = false;
          updateSidebar();
        }
        if (item.file) openLibraryFile(item.file);
        else showToast(t('missingNote'));
      });
      list.append(button);
    }
    $('outgoingPanel').hidden = false;
  }

  async function restoreFolder() {
    const saved = localStorage.getItem('markdown-viewer-folder');
    if (!desktop || !saved) return;
    let listing;
    try {
      listing = await invoke('list_markdown_files', { directory: saved });
    } catch {
      localStorage.removeItem('markdown-viewer-folder');
      return;
    }
    if (!listing?.files?.length) {
      localStorage.removeItem('markdown-viewer-folder');
      return;
    }
    applyLibrary(listing);
    const recent = readRecent().find((item) => item.path && isInsideRoot(item.path, listing.root));
    if (recent) {
      await openPath(recent.path, { adopt: false });
      if (documentData?.path && isInsideRoot(documentData.path, listing.root)) return;
    }
    const preferred = listing.files.find((file) => file.relative.toLowerCase() === 'readme.md')
      || listing.files.find((file) => file.name.toLowerCase() === 'readme.md')
      || listing.files[0];
    if (preferred?.path && preferred.path !== recent?.path) await openPath(preferred.path, { adopt: false });
  }

  function markWikiLinks() {
    if (!libraryFiles.length) return;
    for (const link of $('preview').querySelectorAll('a.wiki-link')) {
      const filePart = (link.dataset.wiki || '').split('#')[0].trim();
      if (filePart && !findLibraryFile(filePart)) link.classList.add('wiki-missing');
    }
  }

  function scrollToHash(slug) {
    let decoded = slug;
    try { decoded = decodeURIComponent(slug); } catch { /* Keep the raw fragment. */ }
    const headings = outlineHeadings();
    let heading = document.getElementById(decoded);
    if (heading?.closest('.note-embed')) heading = null;
    heading = heading || headings.find((item) => item.id === decoded || slugify(item.textContent) === decoded || slugify(item.textContent) === slugify(decoded));
    if (!heading) return false;
    pauseSpy();
    heading.scrollIntoView({ behavior: 'auto', block: 'start' });
    return true;
  }

  async function openLinked(link) {
    if (desktop && documentData?.path) {
      const data = await invoke('read_linked_document', { documentPath: documentData.path, link });
      showDocument(data);
      return;
    }
    if (!documentData?.webRoot || !documentData.webRelative) throw new Error(t('missingNote'));
    const relative = resolveRelative(documentData.webRelative, link);
    if (!relative || !/\.(md|markdown)$/i.test(relative)) throw new Error(t('missingNote'));
    const resolved = await resolveWebFile(documentData.webRoot, relative);
    const blob = await resolved.fileHandle.getFile();
    validateName(blob.name, blob.size);
    showDocument({
      name: blob.name,
      path: null,
      text: decodeBytes(await blob.arrayBuffer()).replace(/^\uFEFF/, ''),
      webDir: resolved.dir,
      webRoot: documentData.webRoot,
      webRelative: relative
    });
  }

  async function openWiki(target) {
    const hashAt = target.indexOf('#');
    const filePart = (hashAt === -1 ? target : target.slice(0, hashAt)).trim();
    const hash = hashAt === -1 ? '' : target.slice(hashAt + 1).trim();
    if (!filePart) {
      if (hash) requestAnimationFrame(() => scrollToHash(hash));
      return;
    }
    const listed = libraryFiles.length ? findLibraryFile(filePart) : null;
    if (listed) {
      pendingHash = hash;
      await openLibraryFile(listed);
      return;
    }
    const candidates = /\.(md|markdown)$/i.test(filePart)
      ? [filePart]
      : [`${filePart}.md`, `${filePart}.markdown`];
    for (const candidate of candidates) {
      try {
        pendingHash = hash;
        await openLinked(candidate.replace(/\\/g, '/'));
        return;
      } catch (error) {
        pendingHash = '';
        if (error?.name === 'EncodingError') {
          showToast(t('encoding'));
          return;
        }
      }
    }
    showToast(t('missingNote'));
  }

  const CHOSEONG = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';

  function choseongOf(text) {
    let out = '';
    for (const ch of String(text || '')) {
      const code = ch.codePointAt(0);
      if (code >= 0xAC00 && code <= 0xD7A3) out += CHOSEONG[Math.floor((code - 0xAC00) / 588)];
      else out += ch.toLocaleLowerCase();
    }
    return out;
  }

  function fieldMatch(query, fields) {
    const needle = String(query || '').trim().toLocaleLowerCase();
    if (!needle) return true;
    const hay = fields.filter(Boolean).join('\n');
    if (hay.toLocaleLowerCase().includes(needle)) return true;
    return /^[ㄱ-ㅎ]+$/.test(String(query).trim()) && choseongOf(hay).includes(String(query).trim());
  }

  function applyFileFilter() {
    const query = $('fileFilter').value.trim();
    const tag = activeTag.toLocaleLowerCase();
    const filtering = Boolean(query || tag);
    const matchedFolders = new Set();
    for (const button of $('fileList').querySelectorAll('.file-link')) {
      const tags = (button.dataset.tags || '').split('\n').filter(Boolean);
      const aliases = (button.dataset.aliases || '').split('\n').filter(Boolean);
      const textMatch = fieldMatch(query, [
        button.dataset.title,
        button.dataset.name,
        button.dataset.relative,
        ...tags,
        ...aliases
      ]);
      const tagMatch = !tag || tags.some((item) => item.toLocaleLowerCase() === tag);
      const folders = ancestorFolders(button.dataset.relative || '');
      const collapsed = !filtering && folders.some((path) => collapsedFolders.has(path));
      const matches = textMatch && tagMatch;
      button.hidden = !matches || collapsed;
      if (matches) folders.forEach((path) => matchedFolders.add(path));
    }
    for (const folder of $('fileList').querySelectorAll('.folder-link')) {
      const path = folder.dataset.folder || '';
      const hiddenByParent = !filtering && parentFolders(path).some((item) => collapsedFolders.has(item));
      folder.hidden = !matchedFolders.has(path) || hiddenByParent;
      const expanded = filtering || !collapsedFolders.has(path);
      folder.classList.toggle('collapsed', !expanded);
      folder.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    }
  }

  function quickCandidates() {
    if (libraryFiles.length) {
      return libraryFiles.map((file) => ({
        kind: 'library',
        file,
        label: fileLabel(file),
        detail: file.relative || file.name || '',
        tags: file.tags || [],
        aliases: file.aliases || []
      }));
    }
    return readRecent().map((item) => ({
      kind: 'recent',
      recent: item,
      label: item.name,
      detail: item.path,
      tags: [],
      aliases: []
    }));
  }

  function renderQuickSwitch() {
    const query = $('quickSwitchInput').value;
    const needle = query.trim().toLocaleLowerCase();
    const rank = (item) => {
      const label = item.label.toLocaleLowerCase();
      if (needle && label.startsWith(needle)) return 0;
      if (needle && label.includes(needle)) return 1;
      return 2;
    };
    quickItems = quickCandidates()
      .filter((item) => fieldMatch(query, [item.label, item.detail, ...item.tags, ...(item.aliases || [])]))
      .sort((left, right) => rank(left) - rank(right) || left.label.localeCompare(right.label, undefined, { sensitivity: 'base' }))
      .slice(0, 40);
    if (quickIndex >= quickItems.length) quickIndex = Math.max(0, quickItems.length - 1);
    const list = $('quickSwitchList');
    list.replaceChildren();
    const empty = $('quickSwitchEmpty');
    empty.hidden = quickItems.length > 0;
    empty.textContent = t('quickSwitchEmpty');
    quickItems.forEach((item, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'quick-option';
      button.setAttribute('role', 'option');
      const label = document.createElement('span');
      label.className = 'quick-label';
      label.textContent = item.label;
      button.append(label);
      if (item.detail && item.detail !== item.label) {
        const detail = document.createElement('span');
        detail.className = 'quick-detail';
        detail.textContent = item.detail;
        button.append(detail);
      }
      button.addEventListener('mouseenter', () => {
        quickIndex = index;
        highlightQuick();
      });
      button.addEventListener('click', () => { chooseQuick(index); });
      list.append(button);
    });
    highlightQuick();
  }

  function highlightQuick() {
    const options = [...$('quickSwitchList').querySelectorAll('.quick-option')];
    options.forEach((option, index) => {
      const selected = index === quickIndex;
      option.classList.toggle('selected', selected);
      option.setAttribute('aria-selected', selected ? 'true' : 'false');
      if (selected) option.scrollIntoView({ block: 'nearest' });
    });
  }

  function openQuickSwitch() {
    hidePeek();
    $('quickSwitch').hidden = false;
    $('quickSwitchInput').value = '';
    quickIndex = 0;
    renderQuickSwitch();
    $('quickSwitchInput').focus();
  }

  function closeQuickSwitch() {
    $('quickSwitch').hidden = true;
    $('quickSwitchInput').value = '';
    quickItems = [];
    quickIndex = 0;
  }

  async function chooseQuick(index) {
    const item = quickItems[index];
    if (!item) return;
    closeQuickSwitch();
    if (item.kind === 'library') await openLibraryFile(item.file);
    else if (item.recent?.path && desktop) await openPath(item.recent.path);
  }

  function hidePeek() {
    clearTimeout(peekTimer);
    clearTimeout(peekHideTimer);
    peekToken += 1;
    peekFile = null;
    peekHash = '';
    $('peek').hidden = true;
  }

  function linkPeek(anchor) {
    if (!anchor || anchor.classList.contains('wiki-missing')) return null;
    if ('wiki' in anchor.dataset) {
      const raw = anchor.dataset.wiki || '';
      const hashAt = raw.indexOf('#');
      const filePart = (hashAt === -1 ? raw : raw.slice(0, hashAt)).trim();
      const hash = hashAt === -1 ? '' : raw.slice(hashAt + 1).trim();
      const file = filePart ? findLibraryFile(filePart) : currentLibraryFile();
      return file ? { file, hash } : null;
    }
    const local = anchor.dataset.localHref;
    if (!local) return null;
    const path = decodeURIComponent(local.split(/[?#]/)[0]);
    if (!/\.(md|markdown)$/i.test(path)) return null;
    let hash = '';
    const hashAt = local.indexOf('#');
    if (hashAt !== -1) {
      try { hash = decodeURIComponent(local.slice(hashAt + 1)); } catch { hash = local.slice(hashAt + 1); }
    }
    const file = findLibraryFile(path);
    return file ? { file, hash } : null;
  }

  async function textForPeek(file) {
    if (documentData && ((file.path && documentData.path === file.path) || (file.relative && documentData.webRelative === file.relative))) {
      return documentData.text || '';
    }
    if (file.handle) return (await libraryFileText(file)) || '';
    if (desktop && file.path) return invoke('read_note_prefix', { path: file.path });
    return '';
  }

  function placePeek(anchor) {
    const peek = $('peek');
    const rect = anchor.getBoundingClientRect();
    const box = peek.getBoundingClientRect();
    let top = rect.bottom + 8;
    if (top + box.height > window.innerHeight - 12) top = Math.max(12, rect.top - box.height - 8);
    let left = Math.max(12, rect.left);
    if (left + box.width > window.innerWidth - 12) left = Math.max(12, window.innerWidth - box.width - 12);
    peek.style.top = `${top}px`;
    peek.style.left = `${left}px`;
  }

  async function showPeek(anchor) {
    const target = linkPeek(anchor);
    if (!target) {
      hidePeek();
      return;
    }
    const token = ++peekToken;
    peekFile = target.file;
    peekHash = target.hash;
    let text = '';
    try {
      text = (await textForPeek(target.file)) || '';
    } catch {
      text = '';
    }
    if (token !== peekToken) return;
    hideFootnote();
    const meta = noteMeta(text);
    $('peekTitle').textContent = meta.title || fileLabel(target.file);
    $('peekPath').textContent = target.file.relative || target.file.name || '';
    $('peekExcerpt').textContent = NoteModel.noteExcerpt(text, target.hash);
    $('peekOpen').title = t('peekOpen');
    $('peekOpen').setAttribute('aria-label', t('peekOpen'));
    $('peek').hidden = false;
    placePeek(anchor);
  }

  function schedulePeek(anchor) {
    clearTimeout(peekHideTimer);
    clearTimeout(peekTimer);
    peekTimer = setTimeout(() => { showPeek(anchor); }, 280);
  }

  function clearFileHits() {
    fileSearchToken += 1;
    folderHits = null;
    $('fileHits').replaceChildren();
    $('fileHits').hidden = true;
  }

  function renderFileHits(results) {
    folderHits = results;
    const hits = $('fileHits');
    hits.replaceChildren();
    hits.hidden = false;
    if (!results.length) {
      const empty = document.createElement('p');
      empty.className = 'file-hit-empty';
      empty.textContent = t('noFileHits');
      hits.append(empty);
      return;
    }
    for (const hit of results) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'file-hit';
      const where = document.createElement('span');
      where.className = 'file-hit-where';
      where.textContent = `${hit.relative}:${hit.line}`;
      const snippet = document.createElement('span');
      snippet.className = 'file-hit-snippet';
      snippet.textContent = hit.snippet;
      button.append(where, snippet);
      button.addEventListener('click', () => openFileHit(hit));
      hits.append(button);
    }
  }

  function decodeSearchBytes(bytes) {
    try { return decodeBytes(bytes); } catch { /* A truncated byte may end mid-character. */ }
    for (let trim = 1; trim <= 4 && bytes.length > trim; trim += 1) {
      try { return decodeBytes(bytes.subarray(0, bytes.length - trim)); } catch { /* Keep trimming. */ }
    }
    return null;
  }

  const SEARCH_CHARS = 200000;
  const INDEX_CHARS = 40000000;
  const INDEX_FLOOR = 80000;

  function indexedLimit(budget, filesLeft) {
    if (!budget || !filesLeft) return 0;
    const share = Math.floor(budget / filesLeft);
    const floor = Math.min(share, INDEX_FLOOR);
    const reserved = floor * (filesLeft - 1);
    return Math.min(Math.max(budget - reserved, Math.min(floor, budget)), SEARCH_CHARS);
  }

  async function libraryFileText(file) {
    if (!file?.handle) return null;
    const blob = await file.handle.getFile();
    const stamp = `${blob.size}:${blob.lastModified}`;
    if (file.searchStamp === stamp && Object.hasOwn(file, 'searchText')) return file.searchText;
    let text = null;
    if (blob.size <= 10 * 1024 * 1024) {
      const bytes = new Uint8Array(await blob.slice(0, Math.min(blob.size, 1024 * 1024)).arrayBuffer());
      text = decodeSearchBytes(bytes);
      if (text && text.length > SEARCH_CHARS) text = text.slice(0, SEARCH_CHARS);
    }
    file.searchStamp = stamp;
    file.searchText = text;
    return text;
  }

  function hitsInText(text, query) {
    const chars = Array.from(text);
    const folded = [];
    for (let index = 0; index < chars.length; index += 1) {
      for (const lower of chars[index].toLocaleLowerCase()) folded.push({ index, char: lower });
    }
    const needle = [...query.toLocaleLowerCase()];
    const matches = [];
    let cursor = 0;
    while (matches.length < 5 && cursor + needle.length <= folded.length) {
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

  async function searchWebLibrary(query) {
    const hits = [];
    let budget = INDEX_CHARS;
    const count = libraryFiles.length;
    for (let index = 0; index < libraryFiles.length; index += 1) {
      if (hits.length >= 80) break;
      const file = libraryFiles[index];
      const full = await libraryFileText(file);
      if (!full) continue;
      const limit = indexedLimit(budget, count - index);
      const text = full.length > limit ? full.slice(0, limit) : full;
      budget = Math.max(0, budget - text.length);
      for (const match of hitsInText(text, query)) {
        hits.push({ path: file.path || '', relative: file.relative, line: match.line, snippet: match.snippet, file });
        if (hits.length >= 80) break;
      }
    }
    return hits;
  }

  async function searchFolder() {
    const query = $('fileFilter').value.trim();
    const token = ++fileSearchToken;
    if (query.length < 2 || !libraryFiles.length) {
      clearFileHits();
      return;
    }
    folderHits = null;
    const hits = $('fileHits');
    hits.hidden = false;
    hits.replaceChildren();
    const status = document.createElement('p');
    status.className = 'file-hit-empty';
    status.textContent = t('searching');
    hits.append(status);
    try {
      const results = desktop && libraryRoot
        ? await invoke('search_library', { directory: libraryRoot, query })
        : await searchWebLibrary(query);
      if (token !== fileSearchToken) return;
      renderFileHits(results);
    } catch (error) {
      if (token !== fileSearchToken) return;
      folderHits = null;
      hits.replaceChildren();
      const failure = document.createElement('p');
      failure.className = 'file-hit-empty';
      failure.textContent = localError(error);
      hits.append(failure);
    }
  }

  async function openFileHit(hit) {
    const file = hit.file || libraryFiles.find((item) => (hit.path && item.path === hit.path) || item.relative === hit.relative);
    if (!file) {
      showToast(t('missingNote'));
      return;
    }
    if (matchMedia('(max-width: 800px)').matches) {
      sidebarOpen = false;
      updateSidebar();
    }
    const query = $('fileFilter').value.trim();
    await openLibraryFile(file);
    if (query.length >= 2) {
      $('searchInput').value = query;
      runSearch();
    }
  }

  async function openLibraryFile(file) {
    if (file.path) {
      await openPath(file.path, { adopt: false });
      return;
    }
    try {
      const blob = await file.handle.getFile();
      validateName(blob.name, blob.size);
      showDocument({
        name: blob.name,
        path: null,
        text: decodeBytes(await blob.arrayBuffer()).replace(/^\uFEFF/, ''),
        webDir: file.parent,
        webRoot,
        webRelative: file.relative
      });
    } catch (error) {
      pendingHash = '';
      showToast(error.name === 'EncodingError' ? t('encoding') : localError(error));
    }
  }

  async function collectMarkdown(dir, prefix, depth, files) {
    if (files.length >= 500 || depth > 8) {
      files.truncated = true;
      return;
    }
    const entries = [];
    for await (const entry of dir.entries()) entries.push(entry);
    entries.sort((left, right) => left[0].localeCompare(right[0], undefined, { sensitivity: 'base' }));
    for (const [name, handle] of entries) {
      if (files.length >= 500) {
        files.truncated = true;
        return;
      }
      const lower = name.toLowerCase();
      if (name.startsWith('.') || lower === 'node_modules' || lower === 'target' || lower === 'dist') continue;
      if (handle.kind === 'file' && /\.(md|markdown)$/i.test(name)) {
        const meta = await noteMetaFromHandle(handle);
        files.push({ name, relative: `${prefix}${name}`, handle, parent: dir, title: meta.title, tags: meta.tags, aliases: meta.aliases });
      } else if (handle.kind === 'directory') {
        await collectMarkdown(handle, `${prefix}${name}/`, depth + 1, files);
      }
    }
  }

  async function openWebDirectory(rootHandle) {
    const files = [];
    await collectMarkdown(rootHandle, '', 0, files);
    files.sort((left, right) => left.relative.localeCompare(right.relative, undefined, { sensitivity: 'base' }));
    applyLibrary({ root: rootHandle.name, files, truncated: Boolean(files.truncated), webRoot: rootHandle });
    const preferred = files.find((file) => file.relative.toLowerCase() === 'readme.md')
      || files.find((file) => file.name.toLowerCase() === 'readme.md')
      || files[0];
    if (!preferred) {
      showToast(t('emptyFolder'));
      return;
    }
    await openLibraryFile(preferred);
  }

  function resolveRelative(fromFile, link) {
    const stack = fromFile.split('/').slice(0, -1).filter(Boolean);
    for (const part of link.split(/[\\/]/)) {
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

  async function resolveWebFile(root, relative) {
    const parts = relative.split('/').filter(Boolean);
    let dir = root;
    for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part);
    return { dir, fileHandle: await dir.getFileHandle(parts.at(-1)) };
  }

  function validateName(name, size) {
    if (!/\.(md|markdown)$/i.test(name)) throw new Error(t('invalid'));
    if (size > 10 * 1024 * 1024) throw new Error(t('large'));
  }

  async function openBrowserFile(file) {
    if (!file) return;
    try {
      validateName(file.name, file.size);
      const text = decodeBytes(await file.arrayBuffer()).replace(/^\uFEFF/, '');
      clearLibrary();
      showDocument({ name: file.name, path: null, text, webDir: null, webRoot: null, webRelative: null });
    } catch (error) {
      showToast(error.name === 'EncodingError' ? t('encoding') : localError(error));
    }
  }

  async function openPath(path, options = {}) {
    try {
      const data = await invoke('read_document', { path });
      showDocument(data);
      if (options.adopt !== false) await adoptLibrary(data.path);
    } catch (error) {
      pendingHash = '';
      forgetRecent(path);
      showToast(localError(error));
    }
  }

  async function applyOpened(opened) {
    if (!opened) return;
    if (opened.kind === 'directory') {
      applyLibrary(opened.library);
      if (opened.document) showDocument(opened.document);
      else showToast(t('emptyFolder'));
      return;
    }
    showDocument(opened.document);
    await adoptLibrary(opened.document.path);
  }

  async function chooseFile() {
    if (desktop && window.__TAURI__.dialog?.open) {
      try {
        const path = await window.__TAURI__.dialog.open({ multiple: false, directory: false, filters: [{ name: 'Markdown', extensions: ['md', 'markdown'] }] });
        if (path) await openPath(path);
      } catch (error) { showToast(localError(error)); }
    } else {
      $('fileInput').click();
    }
  }

  async function chooseFolder() {
    if (desktop && window.__TAURI__.dialog?.open) {
      try {
        const selected = await window.__TAURI__.dialog.open({ directory: true, multiple: false });
        if (!selected || Array.isArray(selected)) return;
        await applyOpened(await invoke('open_any', { path: selected }));
      } catch (error) { showToast(localError(error)); }
      return;
    }
    if (typeof window.showDirectoryPicker !== 'function') return;
    try {
      await openWebDirectory(await window.showDirectoryPicker({ mode: 'read' }));
    } catch (error) {
      if (error?.name === 'AbortError') return;
      showToast(localError(error));
    }
  }

  function clearMarks() {
    for (const mark of marks) {
      if (!mark.isConnected) continue;
      const parent = mark.parentNode;
      mark.replaceWith(document.createTextNode(mark.textContent));
      parent.normalize();
    }
    marks = [];
    markIndex = -1;
  }

  function updateSearchCount() {
    const count = $('searchCount');
    count.textContent = marks.length ? `${markIndex + 1}/${marks.length}` : ($('searchInput').value ? t('noMatches') : '');
  }

  function jumpToMark(index) {
    if (!marks.length) return;
    marks.forEach((mark) => mark.classList.remove('current'));
    markIndex = (index + marks.length) % marks.length;
    marks[markIndex].classList.add('current');
    marks[markIndex].scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
    updateSearchCount();
  }

  function fold(text) {
    let lower = '';
    const starts = [];
    for (let index = 0; index < text.length;) {
      const char = String.fromCodePoint(text.codePointAt(index));
      const folded = char.toLocaleLowerCase();
      for (let unit = 0; unit < folded.length; unit += 1) starts.push(index);
      lower += folded;
      index += char.length;
    }
    starts.push(text.length);
    return { lower, starts };
  }

  function runSearch() {
    clearMarks();
    const query = $('searchInput').value.trim();
    if (!query || !documentData) { updateSearchCount(); return; }
    const root = mode === 'preview' ? $('preview') : $('sourceText');
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        return node.parentElement?.closest('script,style,mark,.code-bar,.alert-title,.katex,.math-pending')
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    const needle = query.toLocaleLowerCase();
    for (const node of nodes) {
      const content = node.nodeValue;
      const { lower, starts } = fold(content);
      let found = lower.indexOf(needle);
      if (found === -1) continue;
      const fragment = document.createDocumentFragment();
      let consumed = 0;
      while (found !== -1) {
        const from = starts[found];
        const to = starts[found + needle.length];
        fragment.append(document.createTextNode(content.slice(consumed, from)));
        const mark = document.createElement('mark');
        mark.className = 'search-hit';
        mark.textContent = content.slice(from, to);
        fragment.append(mark);
        marks.push(mark);
        consumed = to;
        found = lower.indexOf(needle, found + Math.max(needle.length, 1));
      }
      fragment.append(document.createTextNode(content.slice(consumed)));
      node.replaceWith(fragment);
    }
    if (marks.length && !keepSearchScroll) jumpToMark(0);
    else if (marks.length) {
      marks.forEach((mark) => mark.classList.remove('current'));
      markIndex = 0;
      marks[0].classList.add('current');
      updateSearchCount();
    } else updateSearchCount();
  }

  function scheduleSearch() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      searchTimer = 0;
      runSearch();
    }, 120);
  }

  async function copyCode(button) {
    const code = button.closest('.code-block')?.querySelector('code')?.textContent || '';
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(code);
      else throw new Error('clipboard');
    } catch {
      const area = document.createElement('textarea');
      area.value = code;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.left = '-999px';
      document.body.append(area);
      area.select();
      const copied = document.execCommand('copy');
      area.remove();
      if (!copied) {
        showToast(t('copyFailed'));
        return;
      }
    }
    button.textContent = t('copied');
    setTimeout(() => { if (button.isConnected) button.textContent = t('copyCode'); }, 1600);
  }

  async function handleLink(event) {
    const link = event.target.closest('a');
    if (!link || !$('preview').contains(link)) return;
    if ('wiki' in link.dataset) {
      event.preventDefault();
      await openWiki(link.dataset.wiki || '');
      return;
    }
    const local = link.dataset.localHref;
    if (local) {
      event.preventDefault();
      const hashAt = local.indexOf('#');
      const pathPart = (hashAt === -1 ? local : local.slice(0, hashAt)).split('?')[0];
      const fragment = hashAt === -1 ? '' : local.slice(hashAt + 1);
      let target = pathPart;
      try { target = decodeURIComponent(pathPart); } catch { /* Keep the raw path. */ }
      if (!target || !/\.(md|markdown)$/i.test(target)) return;
      pendingHash = fragment;
      try {
        await openLinked(target);
      } catch (error) {
        pendingHash = '';
        showToast(error.name === 'EncodingError' ? t('encoding') : localError(error));
      }
      return;
    }
    const href = link.getAttribute('href');
    if (href?.startsWith('#')) {
      event.preventDefault();
      const fragment = href.slice(1);
      requestAnimationFrame(() => scrollToHash(fragment));
      return;
    }
    if (href && /^https?:\/\//i.test(href)) {
      event.preventDefault();
      if (desktop) {
        try { await window.__TAURI__.opener.openUrl(href); }
        catch (error) { showToast(localError(error)); }
      } else window.open(href, '_blank', 'noopener,noreferrer');
    } else event.preventDefault();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      window.clearTimeout(watchTimer);
      watchTimer = 0;
      return;
    }
    scheduleWatch();
  });
  $('homeButton').addEventListener('click', () => {
    if (historyIndex >= 0 && !$('reader').hidden) history[historyIndex].scroll = currentScroll();
    showWelcome();
  });
  $('returnButton').addEventListener('click', () => {
    if (historyIndex < 0) return;
    const entry = history[historyIndex];
    renderDocument(entry.data);
    requestAnimationFrame(() => {
      $('documentScroller').scrollTop = entry.scroll || 0;
      suspendScrollSave = false;
      updateScrollSpy();
    });
    updateHistoryButtons();
    markCurrentFile();
  });
  $('openButton').addEventListener('click', chooseFile);
  $('folderButton').addEventListener('click', chooseFolder);
  $('welcomeFolderButton').addEventListener('click', chooseFolder);
  $('updateCheckButton').addEventListener('click', () => prepareUpdate(true));
  $('updateInstallButton').addEventListener('click', installUpdate);
  $('updateDismissButton').addEventListener('click', () => { $('updateBanner').hidden = true; });
  $('welcomeOpenButton').addEventListener('click', chooseFile);
  $('fileInput').addEventListener('change', (event) => { openBrowserFile(event.target.files?.[0]); event.target.value = ''; });
  $('languageSelect').addEventListener('change', (event) => setLanguage(event.target.value));
  $('themeButton').addEventListener('click', () => {
    themePreference = nextTheme();
    if (themePreference === 'system') localStorage.removeItem('markdown-viewer-theme');
    else localStorage.setItem('markdown-viewer-theme', themePreference);
    applyTheme();
  });
  $('previewButton').addEventListener('click', () => setMode('preview'));
  $('sourceButton').addEventListener('click', () => setMode('source'));
  $('outlineButton').addEventListener('click', () => { sidebarOpen = !sidebarOpen; updateSidebar(); });
  $('backButton').addEventListener('click', () => goHistory(-1));
  $('forwardButton').addEventListener('click', () => goHistory(1));
  $('fontSmallerButton').addEventListener('click', () => {
    const index = FONT_SIZES.indexOf(fontSize);
    fontSize = FONT_SIZES[Math.max(0, index - 1)];
    localStorage.setItem('markdown-viewer-font-size', String(fontSize));
    applyReading();
  });
  $('fontLargerButton').addEventListener('click', () => {
    const index = FONT_SIZES.indexOf(fontSize);
    fontSize = FONT_SIZES[Math.min(FONT_SIZES.length - 1, index + 1)];
    localStorage.setItem('markdown-viewer-font-size', String(fontSize));
    applyReading();
  });
  $('widthButton').addEventListener('click', () => {
    const order = ['narrow', 'normal', 'wide'];
    measure = order[(order.indexOf(measure) + 1) % order.length];
    localStorage.setItem('markdown-viewer-measure', measure);
    applyReading();
  });
  $('focusButton').addEventListener('click', () => setFocus(!focusMode));
  $('focusExit').addEventListener('click', () => setFocus(false));
  $('printButton').addEventListener('click', () => window.print());
  $('lightbox').addEventListener('click', (event) => {
    if (event.target === $('lightboxImage') || event.target.closest('.lightbox-nav')) return;
    closeLightbox();
  });
  $('lightboxClose').addEventListener('click', (event) => {
    event.stopPropagation();
    closeLightbox();
  });
  $('lightboxPrev').addEventListener('click', (event) => {
    event.stopPropagation();
    stepLightbox(-1);
  });
  $('lightboxNext').addEventListener('click', (event) => {
    event.stopPropagation();
    stepLightbox(1);
  });
  $('searchInput').addEventListener('compositionstart', () => { composing = true; });
  $('searchInput').addEventListener('compositionend', () => { composing = false; scheduleSearch(); });
  $('searchInput').addEventListener('input', () => { if (!composing) scheduleSearch(); });
  $('searchInput').addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (searchTimer) {
      clearTimeout(searchTimer);
      searchTimer = 0;
      runSearch();
      return;
    }
    jumpToMark(markIndex + (event.shiftKey ? -1 : 1));
  });
  $('previousButton').addEventListener('click', () => jumpToMark(markIndex - 1));
  $('nextButton').addEventListener('click', () => jumpToMark(markIndex + 1));
  $('preview').addEventListener('mouseover', (event) => {
    const link = event.target.closest('a.wiki-link, a[data-local-href]');
    if (!link) return;
    schedulePeek(link);
  });
  $('preview').addEventListener('mouseout', (event) => {
    const link = event.target.closest('a.wiki-link, a[data-local-href]');
    if (!link) return;
    const next = event.relatedTarget;
    if (next && ($('peek').contains(next) || link.contains(next))) return;
    clearTimeout(peekTimer);
    clearTimeout(peekHideTimer);
    peekHideTimer = setTimeout(hidePeek, 180);
  });
  $('peek').addEventListener('mouseenter', () => clearTimeout(peekHideTimer));
  $('peek').addEventListener('mouseleave', () => {
    clearTimeout(peekHideTimer);
    peekHideTimer = setTimeout(hidePeek, 180);
  });
  $('peekOpen').addEventListener('click', () => {
    const file = peekFile;
    const hash = peekHash;
    hidePeek();
    if (!file) return;
    pendingHash = hash;
    openLibraryFile(file);
  });
  $('preview').addEventListener('click', (event) => {
    const copy = event.target.closest('.code-copy');
    if (copy) {
      event.preventDefault();
      copyCode(copy);
      return;
    }
    const noteRef = event.target.closest('.footnote-ref a');
    if (noteRef) {
      event.preventDefault();
      showFootnote(noteRef);
      return;
    }
    const image = event.target.closest('img');
    if (image?.src && !image.closest('a')) {
      event.preventDefault();
      openLightbox(image);
      return;
    }
    handleLink(event);
  });
  $('fileFilter').addEventListener('compositionstart', () => { fileComposing = true; });
  $('fileFilter').addEventListener('compositionend', () => {
    fileComposing = false;
    applyFileFilter();
    clearFileHits();
  });
  $('fileFilter').addEventListener('input', () => {
    if (fileComposing) return;
    applyFileFilter();
    clearFileHits();
  });
  function visibleLibraryRows() {
    return [...$('fileList').querySelectorAll('.file-link, .folder-link')].filter((item) => !item.hidden);
  }
  $('fileFilter').addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' && !event.isComposing && !fileComposing) {
      const first = visibleLibraryRows()[0];
      if (!first) return;
      event.preventDefault();
      first.focus();
      return;
    }
    if (event.key !== 'Enter' || event.isComposing || fileComposing) return;
    event.preventDefault();
    searchFolder();
  });
  $('fileList').addEventListener('keydown', (event) => {
    if ((event.key !== 'ArrowDown' && event.key !== 'ArrowUp') || event.altKey || event.ctrlKey || event.metaKey) return;
    const current = event.target.closest('.file-link, .folder-link');
    if (!current) return;
    const items = visibleLibraryRows();
    const index = items.indexOf(current);
    if (index === -1) return;
    event.preventDefault();
    if (event.key === 'ArrowUp' && index === 0) {
      $('fileFilter').focus();
      return;
    }
    const next = items[index + (event.key === 'ArrowDown' ? 1 : -1)];
    if (next) next.focus();
  });
  $('quickSwitchButton').addEventListener('click', openQuickSwitch);
  $('quickSwitch').addEventListener('mousedown', (event) => {
    if (event.target === $('quickSwitch')) closeQuickSwitch();
  });
  $('quickSwitchInput').addEventListener('compositionstart', () => { quickComposing = true; });
  $('quickSwitchInput').addEventListener('compositionend', () => { quickComposing = false; renderQuickSwitch(); });
  $('quickSwitchInput').addEventListener('input', () => { if (!quickComposing) { quickIndex = 0; renderQuickSwitch(); } });
  $('quickSwitchInput').addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!quickItems.length) return;
      quickIndex = Math.min(quickItems.length - 1, quickIndex + 1);
      highlightQuick();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      quickIndex = Math.max(0, quickIndex - 1);
      highlightQuick();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      chooseQuick(quickIndex);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeQuickSwitch();
    }
  });
  document.addEventListener('click', (event) => {
    if ($('footnotePop').hidden) return;
    if (event.target.closest('#footnotePop, .footnote-ref')) return;
    hideFootnote();
  });
  $('documentScroller').addEventListener('scroll', () => {
    hidePeek();
    hideFootnote();
    scheduleScrollSave();
    if (spyPaused) return;
    cancelAnimationFrame(spyFrame);
    spyFrame = requestAnimationFrame(updateScrollSpy);
  }, { passive: true });
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'o') {
      event.preventDefault();
      if (event.shiftKey) chooseFolder();
      else chooseFile();
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if ($('quickSwitch').hidden) openQuickSwitch();
      else closeQuickSwitch();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f' && documentData && !$('reader').hidden) {
      event.preventDefault();
      $('searchInput').focus();
      $('searchInput').select();
    }
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'p' && libraryFiles.length && !event.isComposing) {
      event.preventDefault();
      if (!sidebarOpen) {
        sidebarOpen = true;
        updateSidebar();
      }
      $('fileFilter').focus();
      $('fileFilter').select();
    }
    if (!$('quickSwitch').hidden && event.key === 'Escape') {
      event.preventDefault();
      closeQuickSwitch();
      return;
    }
    if (event.key === 'Escape' && !$('lightbox').hidden) {
      event.preventDefault();
      closeLightbox();
      return;
    }
    if (!$('lightbox').hidden && $('quickSwitch').hidden && !event.altKey && !event.ctrlKey && !event.metaKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight') && !event.target.closest('input, textarea')) {
      event.preventDefault();
      stepLightbox(event.key === 'ArrowLeft' ? -1 : 1);
      return;
    }
    if (event.key === 'Escape' && !$('footnotePop').hidden) {
      event.preventDefault();
      hideFootnote();
      return;
    }
    if (event.key === 'Escape' && focusMode) {
      event.preventDefault();
      setFocus(false);
      hidePeek();
      return;
    }
    if (event.altKey && event.key === 'ArrowLeft') { event.preventDefault(); goHistory(-1); }
    if (event.altKey && event.key === 'ArrowRight') { event.preventDefault(); goHistory(1); }
    if (event.key === 'Escape') {
      hidePeek();
      hideFootnote();
      $('searchInput').blur();
      $('dropOverlay').hidden = true;
      if (matchMedia('(max-width: 800px)').matches) {
        sidebarOpen = false;
        updateSidebar();
      }
    }
  });
  window.addEventListener('pagehide', () => {
    if (documentData?.path && !$('reader').hidden) rememberScroll(documentData.path, currentScroll());
  });
  window.addEventListener('mouseup', (event) => {
    if ($('reader').hidden) return;
    if (event.button === 3) { event.preventDefault(); goHistory(-1); }
    if (event.button === 4) { event.preventDefault(); goHistory(1); }
  });
  if (desktop && window.__TAURI__.webview?.getCurrentWebview) {
    window.__TAURI__.webview.getCurrentWebview().onDragDropEvent((event) => {
      const payload = event.payload;
      if (payload.type === 'enter' || payload.type === 'over') $('dropOverlay').hidden = false;
      if (payload.type === 'leave' || payload.type === 'drop') $('dropOverlay').hidden = true;
      if (payload.type === 'drop' && payload.paths?.[0]) {
        invoke('open_any', { path: payload.paths[0] })
          .then(applyOpened)
          .catch((error) => showToast(localError(error)));
      }
    }).catch((error) => showToast(localError(error)));
  } else {
    document.addEventListener('dragenter', (event) => { if (event.dataTransfer?.types.includes('Files')) { event.preventDefault(); dragDepth++; $('dropOverlay').hidden = false; } });
    document.addEventListener('dragover', (event) => { if (event.dataTransfer?.types.includes('Files')) event.preventDefault(); });
    document.addEventListener('dragleave', (event) => { event.preventDefault(); dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) $('dropOverlay').hidden = true; });
    document.addEventListener('drop', (event) => { event.preventDefault(); dragDepth = 0; $('dropOverlay').hidden = true; openBrowserFile(event.dataTransfer?.files?.[0]); });
  }

  applyTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (themePreference === 'system') applyTheme();
  });
  setLanguage(language);
  const canOpenFolder = desktop || typeof window.showDirectoryPicker === 'function';
  $('folderButton').hidden = !canOpenFolder;
  $('welcomeFolderButton').hidden = !canOpenFolder;
  renderRecent();
  if (desktop) {
    $('updateCheckButton').hidden = false;
    invoke('startup_open')
      .then((opened) => (opened ? applyOpened(opened) : restoreFolder()))
      .catch((error) => showToast(localError(error)));
    prepareUpdate();
  }
})();
