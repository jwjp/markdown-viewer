(() => {
  'use strict';

  // Looked up once, before any note is shown. A heading such as "Source" gets the
  // id `source`, and a later lookup would find the heading instead of the pane.
  const elements = new Map([...document.querySelectorAll('[id]')].map((element) => [element.id, element]));
  const $ = (id) => elements.get(id) || null;
  const inPreview = (id) => (id ? $('preview').querySelector(`#${CSS.escape(id)}`) : null);
  const desktop = Boolean(window.__TAURI__?.core?.invoke);
  const invoke = window.__TAURI__?.core?.invoke;
  const FONT_SIZES = [15, 16, 17, 18, 20, 22];
  const MEASURES = { narrow: '680px', normal: '820px', wide: '1080px' };
  const ALERT_KEYS = {
    note: 'alertNote', tip: 'alertTip', important: 'alertImportant', warning: 'alertWarning', caution: 'alertCaution'
  };
  const TEXT_BLOCKS = 'p,li,h1,h2,h3,h4,h5,h6,td,th,pre,blockquote,summary,dt,dd,figcaption,caption,div,aside,section';
  const MAX_MATCHES = 2000;
  const KNOWN_ERRORS = new Map([
    ['Choose a .md or .markdown file', 'invalid'],
    ['The document exceeds the 10 MB limit', 'large'],
    ['This document is not UTF-8 encoded', 'encoding'],
    ['This document is not UTF-8, UTF-16, or Korean (CP949) text', 'encoding']
  ]);
  const words = UI_TEXT;

  // The Korean page sits one folder down. Files are found from here, whatever the address says later.
  const site = new URL(document.documentElement.dataset.site || './', location.href);
  // The Korean address decides the language. Elsewhere the saved choice does, then the system.
  let language = document.documentElement.lang === 'ko'
    ? 'ko'
    : localStorage.getItem('markdown-viewer-language') || (/^ko\b/i.test(navigator.language) ? 'ko' : 'en');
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
  let libraryFileLimit = false;
  let libraryDepthLimit = false;
  let backlinkReport = { hits: [], hitLimit: false };
  let webRoot = null;
  let libraryImages = new Map();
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
  let openToken = 0;
  let libraryRefreshed = 0;
  let quickReturn = null;
  const { noteMeta, slugify, safeDecode, resolveRelative } = NoteModel;
  const slashes = (path) => String(path || '').replace(/\\/g, '/');

  let diagramSources = [];
  let diagramsOn = localStorage.getItem('markdown-viewer-mermaid') === 'on';
  const markdown = createMarkdownEngine((key) => words[language][key], {
    diagrams: () => diagramsOn,
    holdDiagram(source) {
      diagramSources.push(source);
      return String(diagramSources.length - 1);
    }
  });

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
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(3)).replace(/^\uFEFF/, '');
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
    refreshLibraryNote();
    renderBacklinks(backlinkReport);
    refreshDiagramButton();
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
    for (const frame of $('preview').querySelectorAll('iframe.mermaid-frame')) postDiagram(frame);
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
    const item = inPreview(id);
    if (!item) return;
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
    const body = NoteModel.previewDocument(documentData.text).body;
    const lineCount = body.split(/\r\n|\r|\n/).length;
    const charCount = [...body].length;
    const wordCount = body.trim() ? body.trim().split(/\s+/u).length : 0;
    counts.textContent = `${lineCount.toLocaleString()} ${t('lines')} · ${charCount.toLocaleString()} ${t('chars')} · ${wordCount.toLocaleString()} ${t('words')}`;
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

  function pauseSpy() {
    spyPaused = true;
    clearTimeout(spyTimer);
    spyTimer = setTimeout(() => { spyPaused = false; }, 700);
  }

  function outlineHeadings() {
    return [...$('preview').querySelectorAll('h1,h2,h3,h4,h5,h6')].filter((heading) => !heading.closest('.note-embed'));
  }

  // KaTeX repeats a formula as MathML, TeX, and layout. Keep the TeX only.
  function headingText(heading) {
    if (!heading.querySelector('.katex, .footnote-ref')) return heading.textContent.trim();
    const copy = heading.cloneNode(true);
    for (const math of copy.querySelectorAll('.katex')) math.replaceWith(math.querySelector('annotation')?.textContent || '');
    for (const note of copy.querySelectorAll('.footnote-ref')) note.remove();
    return copy.textContent.trim();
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
    const seen = new Set();
    const repeats = new Map();
    if (!headings.length) {
      const empty = document.createElement('span');
      empty.className = 'outline-empty';
      empty.textContent = t('emptyOutline');
      list.append(empty);
      return;
    }
    for (const heading of headings) {
      const text = headingText(heading);
      const base = slugify(text);
      let id = base;
      // A changelog repeats a heading hundreds of times, so counting goes on from the last one.
      let count = repeats.get(base) || 0;
      while (seen.has(id)) id = `${base}-${count += 1}`;
      repeats.set(base, count);
      seen.add(id);
      heading.id = id;
      const link = document.createElement('a');
      link.href = `#${heading.id}`;
      link.className = `level-${heading.tagName.substring(1)}`;
      link.textContent = text;
      link.title = text;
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
      const byName = image.dataset.byName === 'true';
      try {
        if (desktop) {
          const documentPath = embedded || documentData?.path;
          if (!documentPath) throw new Error('unavailable');
          image.src = await invoke('read_relative_image', {
            documentPath,
            imagePath: safeDecode(source.split(/[?#]/)[0]),
            library: libraryRoot,
            byName
          });
        } else {
          const file = await readWebImage(embedded || documentData?.webRelative, source, byName);
          if (version !== renderVersion) return;
          const url = URL.createObjectURL(file);
          objectUrls.push(url);
          image.src = url;
        }
      } catch {
        image.replaceWith(document.createTextNode(image.alt || t('imageUnavailable')));
      }
    }
  }

  function isOpenNote(file) {
    if (!documentData) return false;
    if (file.path) return documentData.path === file.path;
    return Boolean(file.relative && documentData.webRelative) && slashes(file.relative) === slashes(documentData.webRelative);
  }

  async function textForEmbed(file) {
    if (isOpenNote(file)) return documentData.text || '';
    if (file.handle) return (await readWebNote(file.handle)).text;
    if (desktop && file.path) return (await invoke('read_document', { path: file.path }))?.text || '';
    return '';
  }

  // `note#heading` in a wiki link, without its label.
  function splitTarget(raw) {
    const hashAt = raw.indexOf('#');
    if (hashAt === -1) return { note: raw.trim(), heading: '' };
    return { note: raw.slice(0, hashAt).trim(), heading: safeDecode(raw.slice(hashAt + 1).trim()) };
  }

  async function fillEmbed(embed, version) {
    const raw = embed.dataset.embed || '';
    const { note: filePart, heading } = splitTarget(raw);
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
    const section = NoteModel.embedSection(text, heading);
    if (heading && section.missing) {
      embed.classList.add('missing-heading');
      embed.querySelector('a.wiki-link')?.classList.add('wiki-missing-heading');
      const note = document.createElement('p');
      note.className = 'embed-note';
      note.textContent = t('missingHeading');
      embed.prepend(note);
      return;
    }
    const embedded = hideNoteComments(section.text || '');
    const env = { footnotes: new Map(), footnoteOrder: new Map(), embedDepth: 1 };
    const safe = DOMPurify.sanitize(markdown.render(embedded, env), {
      USE_PROFILES: { html: true },
      FORBID_ATTR: ['style'],
      RETURN_DOM_FRAGMENT: true
    });
    if (version !== renderVersion) return;
    const body = document.createElement('div');
    body.className = 'note-embed-body';
    body.append(safe);
    if (section.truncated) {
      const note = document.createElement('p');
      note.className = 'embed-note';
      note.textContent = t('embedTruncated');
      body.append(note);
    }
    const docAttr = file.path || slashes(file.relative);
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
    mountDiagrams(body, version);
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

  async function readWebImage(noteRelative, source, byName) {
    const root = documentData?.webRoot;
    if (!root || !noteRelative) throw new Error('unavailable');
    const path = safeDecode(source.split(/[?#]/)[0]);
    const relative = resolveRelative(noteRelative, path);
    if (!relative) throw new Error('outside');
    let file;
    try {
      file = await (await resolveWebFile(root, relative)).fileHandle.getFile();
    } catch (error) {
      const named = byName ? libraryImages.get(path.toLocaleLowerCase()) : null;
      if (!named) throw error;
      file = await named.getFile();
    }
    if (file.size > 8 * 1024 * 1024) throw new Error('large');
    if (!NoteModel.isImageFile(file.name)) throw new Error('type');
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
    keepOpen();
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
    diagramSources = [];
    const safe = DOMPurify.sanitize(markdown.render(prepared.body, env) + renderFootnotes(env), {
      USE_PROFILES: { html: true },
      FORBID_ATTR: ['style'],
      RETURN_DOM_FRAGMENT: true
    });
    $('preview').replaceChildren(safe);
    renderMath($('preview'));
    mountDiagrams($('preview'), version);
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
    focusReader();
  }

  // Lets Page Down and the arrow keys scroll a note right after it opens.
  // Focus that is already in the sidebar or a field stays there.
  function focusReader() {
    const active = document.activeElement;
    if (!active || active === document.body || active.closest('[hidden]')) $('documentScroller').focus({ preventScroll: true });
  }

  function showHistoryEntry() {
    const entry = history[historyIndex];
    openToken += 1;
    renderDocument(entry.data);
    requestAnimationFrame(() => {
      $('documentScroller').scrollTop = entry.scroll || 0;
      suspendScrollSave = false;
      updateScrollSpy();
    });
    updateHistoryButtons();
    markCurrentFile();
    focusReader();
  }

  function goHistory(delta) {
    const next = historyIndex + delta;
    if (next < 0 || next >= history.length) return;
    if (!$('reader').hidden) {
      history[historyIndex].scroll = currentScroll();
      if (history[historyIndex].data?.path) rememberScroll(history[historyIndex].data.path, currentScroll());
    }
    historyIndex = next;
    showHistoryEntry();
  }

  function updateHistoryButtons() {
    $('backButton').disabled = historyIndex <= 0;
    $('forwardButton').disabled = historyIndex < 0 || historyIndex >= history.length - 1;
  }

  function showWelcome() {
    openToken += 1;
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
    if (data?.path) return `path:${data.path}`;
    const file = watchedLibraryFile(data);
    return file ? `web:${slashes(file.relative)}` : '';
  }

  function watchedLibraryFile(data) {
    const relative = slashes(data?.webRelative);
    if (!relative) return null;
    return libraryFiles.find((file) => file.handle && slashes(file.relative) === relative) || null;
  }

  function stopWatching() {
    window.clearTimeout(watchTimer);
    watchTimer = 0;
    watchToken += 1;
    watchKey = '';
    watchStamp = '';
  }

  function scheduleWatch(delay = 1200) {
    window.clearTimeout(watchTimer);
    watchTimer = 0;
    if (!watchKey || document.hidden) return;
    const token = watchToken;
    watchTimer = window.setTimeout(() => { void checkOpenNote(token); }, delay);
  }

  function armWatch(data) {
    const key = noteWatchKey(data);
    if (!key) {
      stopWatching();
      return;
    }
    const opened = key !== watchKey;
    if (opened) {
      watchKey = key;
      watchToken += 1;
    }
    // The stamp from when the text was read. A note shown again from the history
    // may have changed since then, so it is compared soon after it opens.
    watchStamp = data.stamp ? stampLabel(data.stamp) : (opened ? '' : watchStamp);
    scheduleWatch(opened ? 150 : undefined);
  }

  function blobStamp(blob) {
    return { modified_ms: blob.lastModified, len: blob.size };
  }

  async function readWebNote(handle) {
    const blob = await handle.getFile();
    validateName(blob.name, blob.size);
    return { name: blob.name, path: null, text: decodeBytes(await blob.arrayBuffer()), stamp: blobStamp(blob) };
  }

  async function readLibraryNote(file) {
    return { ...(await readWebNote(file.handle)), webRoot, webRelative: file.relative };
  }

  function stampLabel(stamp) {
    return `${stamp.modified_ms}:${stamp.len}`;
  }

  async function currentStamp(data) {
    if (desktop && data.path) return invoke('note_stamp', { path: data.path });
    const file = watchedLibraryFile(data);
    return file ? blobStamp(await file.handle.getFile()) : null;
  }

  async function rereadOpenNote(data) {
    if (desktop && data.path) return invoke('read_document', { path: data.path });
    const file = watchedLibraryFile(data);
    return file ? readLibraryNote(file) : null;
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
        data.stamp = next.stamp || stamp;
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
    refreshLibraryNote();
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
    return Math.max(0, String(path || '').split('/').length - 1);
  }

  function placeDepth(element, depth) {
    if (depth) element.style.setProperty('--item-depth', String(depth));
  }

  function refreshLibraryNote() {
    const note = $('libraryNote');
    let key = '';
    if (libraryFileLimit && libraryDepthLimit) key = 'libraryTruncatedBoth';
    else if (libraryDepthLimit) key = 'libraryTruncatedDepth';
    else if (libraryFileLimit || libraryTruncated) key = 'libraryTruncated';
    note.hidden = !key;
    if (!key) return;
    note.dataset.i18n = key;
    note.textContent = t(key);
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
        placeDepth(folder, folderDepth(folderPath));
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
      placeDepth(button, folderDepth(relative));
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
    libraryFileLimit = Boolean(listing?.file_limit ?? listing?.fileLimit);
    libraryDepthLimit = Boolean(listing?.depth_limit ?? listing?.depthLimit);
    libraryRoot = listing?.root || null;
    libraryTruncated = Boolean(listing?.truncated) || libraryFileLimit || libraryDepthLimit;
    libraryFiles = listing?.files || [];
    webRoot = listing?.webRoot || null;
    libraryImages = listing?.images || new Map();
    libraryRefreshed = Date.now();
    if (desktop && libraryRoot && !listing?.webRoot) localStorage.setItem('markdown-viewer-folder', libraryRoot);
    keepOpen();
    renderLibrary();
    refreshBacklinks();
    renderOutgoing();
  }

  // An update closes every window. The new version opens the same note and folder again.
  let keepOpenTimer = 0;
  function keepOpen() {
    if (!desktop) return;
    clearTimeout(keepOpenTimer);
    keepOpenTimer = setTimeout(() => {
      invoke('keep_open', { document: documentData?.path || null, folder: libraryRoot })
        .catch((error) => console.error('Could not note what is open:', error));
    }, 50);
  }

  function libraryKey(files) {
    return JSON.stringify(files.map((file) => [file.relative, file.title || '', file.tags || [], file.aliases || []]));
  }

  // Picks up notes that were added, renamed, or deleted while the viewer was in
  // the background. The filter, the collapsed folders, and the open note stay.
  async function refreshLibrary() {
    const root = webRoot || libraryRoot;
    if (!root || document.hidden || Date.now() - libraryRefreshed < 2000) return;
    libraryRefreshed = Date.now();
    let listing;
    try {
      listing = webRoot ? await listWebDirectory(webRoot) : await invoke('list_markdown_files', { directory: libraryRoot });
    } catch (error) {
      console.error('Could not refresh the folder:', error);
      return;
    }
    if (root !== (webRoot || libraryRoot) || !listing?.files) return;
    if (listing.images) libraryImages = listing.images;
    if (libraryKey(listing.files) === libraryKey(libraryFiles)) return;
    const known = new Map(libraryFiles.map((file) => [file.relative, file]));
    libraryFiles = listing.files.map((file) => Object.assign(known.get(file.relative) || {}, file));
    libraryFileLimit = Boolean(listing.file_limit ?? listing.fileLimit);
    libraryDepthLimit = Boolean(listing.depth_limit ?? listing.depthLimit);
    libraryTruncated = Boolean(listing.truncated) || libraryFileLimit || libraryDepthLimit;
    renderLibrary();
    if (!documentData) return;
    syncOpenTitle(documentData);
    markWikiLinks();
    updateFooter();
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

  function findLibraryFile(target) {
    return NoteModel.findLibraryFile(libraryFiles, target, currentLibraryRelative());
  }

  function reportFrom(result) {
    if (Array.isArray(result)) return { hits: result, hitLimit: false, partialIndex: false };
    return {
      hits: result?.hits || [],
      hitLimit: Boolean(result?.hit_limit ?? result?.hitLimit),
      partialIndex: Boolean(result?.partial_index ?? result?.partialIndex)
    };
  }

  async function backlinksInWebLibrary(currentRelative) {
    const hits = [];
    let hitLimit = false;
    for (const file of libraryFiles) {
      if (hits.length >= NoteModel.limits.backlinks) {
        hitLimit = true;
        break;
      }
      if (file.relative.replace(/\\/g, '/') === currentRelative) continue;
      const text = await libraryFileText(file);
      if (!text) continue;
      for (const match of NoteModel.noteLinks(text)) {
        const resolved = NoteModel.matchNoteLink(libraryFiles, match, file.relative).file;
        if (!resolved || resolved.relative.replace(/\\/g, '/') !== currentRelative) continue;
        hits.push({ path: file.path || '', relative: file.relative, line: match.line, snippet: match.snippet, file });
        break;
      }
    }
    return { hits, hitLimit };
  }

  function renderBacklinks(report) {
    backlinkReport = reportFrom(report);
    const list = $('backlinkList');
    list.replaceChildren();
    const hits = backlinkReport.hits;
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
    if (backlinkReport.hitLimit) {
      const note = document.createElement('p');
      note.className = 'library-note';
      note.textContent = t('backlinkLimit');
      list.append(note);
    }
    $('backlinksPanel').hidden = false;
  }

  async function refreshBacklinks() {
    const token = ++backlinkToken;
    const current = currentLibraryRelative();
    $('backlinkList').replaceChildren();
    $('backlinksPanel').hidden = true;
    if (!current || libraryFiles.length < 2) return;
    let report = { hits: [], hitLimit: false };
    try {
      if (desktop && libraryRoot && documentData?.path && isInsideRoot(documentData.path, libraryRoot)) {
        report = await invoke('backlinks', { directory: libraryRoot, documentPath: documentData.path });
      } else if (libraryFiles.some((file) => file.handle)) {
        report = await backlinksInWebLibrary(current);
      }
    } catch (error) {
      console.error('Could not list backlinks:', error);
      report = { hits: [], hitLimit: false };
    }
    if (token !== backlinkToken) return;
    renderBacklinks(report || []);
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
    let linkLimit = false;
    const from = currentLibraryRelative();
    for (const match of NoteModel.noteLinks(documentData.text || '')) {
      if (items.length >= NoteModel.limits.backlinks) {
        linkLimit = true;
        break;
      }
      const found = NoteModel.matchNoteLink(libraryFiles, match, from);
      const file = found.file;
      if (file && slashes(file.relative) === from) continue;
      const key = file ? (file.relative || file.path || file.name) : `missing:${match.target.toLocaleLowerCase()}`;
      if (!key || seen.has(key)) continue;
      seen.add(key);
      items.push({ file, target: match.target, snippet: match.snippet, ambiguous: found.ambiguous });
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
      if (item.ambiguous) button.classList.add('ambiguous');
      button.title = item.ambiguous ? t('ambiguousNote') : (item.snippet || item.file?.relative || item.target);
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
    if (linkLimit) {
      const note = document.createElement('p');
      note.className = 'library-note';
      note.textContent = t('backlinkLimit');
      list.append(note);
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
    const version = renderVersion;
    const cache = new Map();
    const links = [...$('preview').querySelectorAll('a.wiki-link')];
    (async () => {
      for (const link of links) {
        if (version !== renderVersion || !link.isConnected) return;
        const raw = link.dataset.wiki || '';
        const { note: filePart, heading } = splitTarget(raw);
        link.classList.remove('wiki-missing', 'wiki-ambiguous', 'wiki-missing-heading');
        if (!filePart) continue;
        const found = NoteModel.matchLibraryFile(libraryFiles, filePart, currentLibraryRelative());
        if (!found.file) {
          link.classList.add('wiki-missing');
          continue;
        }
        const notes = [];
        if (found.ambiguous) {
          link.classList.add('wiki-ambiguous');
          notes.push(t('ambiguousNote'));
        }
        if (heading) {
          const key = found.file.relative || found.file.path || found.file.name;
          let text = cache.get(key);
          if (text === undefined) {
            try { text = await textForEmbed(found.file); } catch { text = null; }
            cache.set(key, text);
          }
          if (version !== renderVersion) return;
          if (text && NoteModel.embedSection(text, heading).missing) {
            link.classList.add('wiki-missing-heading');
            notes.push(t('missingHeading'));
          }
        }
        if (notes.length) link.title = notes.join(' ');
      }
    })();
  }

  function scrollToHash(slug) {
    const wanted = safeDecode(slug);
    if (!wanted) return false;
    const headings = outlineHeadings();
    const anchors = [...$('preview').querySelectorAll('[data-anchor]')];
    const loose = NoteModel.looseSlug(wanted);
    const target = headings.find((item) => item.id === wanted)
      || anchors.find((item) => item.dataset.anchor === wanted)
      || headings.find((item) => headingText(item) === wanted)
      || headings.find((item) => NoteModel.looseSlug(headingText(item)) === loose);
    if (!target) return false;
    for (let fold = target.closest('details:not([open])'); fold; fold = fold.parentElement.closest('details:not([open])')) fold.open = true;
    pauseSpy();
    target.scrollIntoView({ behavior: 'auto', block: 'start' });
    return true;
  }

  async function openLinked(link) {
    const token = ++openToken;
    let data;
    if (desktop && documentData?.path) {
      data = await invoke('read_linked_document', { documentPath: documentData.path, link });
    } else {
      if (!documentData?.webRoot || !documentData.webRelative) throw new Error(t('missingNote'));
      const relative = resolveRelative(documentData.webRelative, link);
      if (!relative || !/\.(md|markdown)$/i.test(relative)) throw new Error(t('missingNote'));
      const root = documentData.webRoot;
      const { fileHandle } = await resolveWebFile(root, relative);
      data = { ...(await readWebNote(fileHandle)), webRoot: root, webRelative: relative };
    }
    if (token === openToken) showDocument(data);
  }

  async function openWiki(target) {
    const { note: filePart, heading: hash } = splitTarget(target);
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
        await openLinked(slashes(candidate));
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
    quickReturn = document.activeElement;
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
    if (quickReturn?.isConnected && quickReturn !== document.body) quickReturn.focus({ preventScroll: true });
    else $('quickSwitchInput').blur();
    quickReturn = null;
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
      const { note, heading } = splitTarget(anchor.dataset.wiki || '');
      const file = note ? findLibraryFile(note) : currentLibraryFile();
      return file ? { file, hash: heading } : null;
    }
    const local = anchor.dataset.localHref;
    if (!local) return null;
    const { note, heading } = splitTarget(local);
    const link = { target: safeDecode(note.split('?')[0]), path: true };
    if (!/\.(md|markdown)$/i.test(link.target)) return null;
    const { file } = NoteModel.matchNoteLink(libraryFiles, link, currentLibraryRelative());
    return file ? { file, hash: heading } : null;
  }

  async function textForPeek(file) {
    if (isOpenNote(file)) return documentData.text || '';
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
    const report = reportFrom(results);
    folderHits = report;
    const hits = $('fileHits');
    hits.replaceChildren();
    hits.hidden = false;
    if (!report.hits.length) {
      const empty = document.createElement('p');
      empty.className = 'file-hit-empty';
      empty.textContent = t('noFileHits');
      hits.append(empty);
      return;
    }
    for (const hit of report.hits) {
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
    if (report.hitLimit || report.partialIndex) {
      const note = document.createElement('p');
      note.className = 'file-hit-note';
      const parts = [];
      if (report.hitLimit) parts.push(t('searchHitLimit'));
      if (report.partialIndex) parts.push(t('searchPartialIndex'));
      note.textContent = parts.join(' ');
      hits.append(note);
    }
  }

  function decodeSearchBytes(bytes) {
    try { return decodeBytes(bytes); } catch { /* A truncated byte may end mid-character. */ }
    for (let trim = 1; trim <= 4 && bytes.length > trim; trim += 1) {
      try { return decodeBytes(bytes.subarray(0, bytes.length - trim)); } catch { /* Keep trimming. */ }
    }
    return null;
  }

  async function libraryFileText(file) {
    if (!file?.handle) return null;
    const blob = await file.handle.getFile();
    const stamp = `${blob.size}:${blob.lastModified}`;
    if (file.searchStamp === stamp && Object.hasOwn(file, 'searchText')) return file.searchText;
    let text = null;
    let cut = false;
    if (blob.size <= 10 * 1024 * 1024) {
      const bytes = new Uint8Array(await blob.slice(0, Math.min(blob.size, 1024 * 1024)).arrayBuffer());
      text = decodeSearchBytes(bytes);
      if (blob.size > 1024 * 1024) cut = true;
      if (text && [...text].length > NoteModel.limits.searchChars) {
        cut = true;
        text = NoteModel.takeChars(text, NoteModel.limits.searchChars);
      }
    }
    file.searchStamp = stamp;
    file.searchText = text;
    file.searchCut = cut;
    return text;
  }

  async function searchWebLibrary(query) {
    const hits = [];
    let budget = NoteModel.limits.indexChars;
    let hitLimit = false;
    let partialIndex = false;
    const count = libraryFiles.length;
    for (let index = 0; index < libraryFiles.length; index += 1) {
      if (hits.length >= NoteModel.limits.searchHits) {
        hitLimit = true;
        break;
      }
      const file = libraryFiles[index];
      const full = await libraryFileText(file);
      if (!full) continue;
      const limit = NoteModel.indexedLimit(budget, count - index);
      const fullCount = [...full].length;
      const text = fullCount > limit ? NoteModel.takeChars(full, limit) : full;
      if (file.searchCut || fullCount > limit) partialIndex = true;
      budget = Math.max(0, budget - [...text].length);
      for (const match of NoteModel.searchHits(text, query)) {
        if (hits.length >= NoteModel.limits.searchHits) {
          hitLimit = true;
          break;
        }
        hits.push({ path: file.path || '', relative: file.relative, line: match.line, snippet: match.snippet, file });
      }
      if (hitLimit) break;
    }
    return { hits, hitLimit, partialIndex };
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
    const token = ++openToken;
    try {
      const data = await readLibraryNote(file);
      if (token === openToken) showDocument(data);
    } catch (error) {
      pendingHash = '';
      showToast(error.name === 'EncodingError' ? t('encoding') : localError(error));
    }
  }

  async function collectMarkdown(dir, prefix, depth, files) {
    const limits = NoteModel.limits;
    if (depth > limits.libraryDepth) {
      files.truncated = true;
      files.depthLimit = true;
      return;
    }
    if (files.length >= limits.libraryFiles) {
      files.truncated = true;
      files.fileLimit = true;
      return;
    }
    const entries = [];
    for await (const entry of dir.entries()) entries.push(entry);
    entries.sort((left, right) => left[0].localeCompare(right[0], undefined, { sensitivity: 'base' }));
    for (const [name, handle] of entries) {
      if (files.length >= limits.libraryFiles) {
        files.truncated = true;
        files.fileLimit = true;
        return;
      }
      const lower = name.toLowerCase();
      if (name.startsWith('.') || lower === 'node_modules' || lower === 'target' || lower === 'dist') continue;
      if (handle.kind === 'file' && NoteModel.isImageFile(name)) {
        if (!files.images.has(lower)) files.images.set(lower, handle);
      } else if (handle.kind === 'file' && /\.(md|markdown)$/i.test(name)) {
        const meta = await noteMetaFromHandle(handle);
        files.push({ name, relative: `${prefix}${name}`, handle, title: meta.title, tags: meta.tags, aliases: meta.aliases });
      } else if (handle.kind === 'directory') {
        await collectMarkdown(handle, `${prefix}${name}/`, depth + 1, files);
      }
    }
  }

  async function listWebDirectory(rootHandle) {
    const files = [];
    files.images = new Map();
    await collectMarkdown(rootHandle, '', 0, files);
    files.sort((left, right) => left.relative.localeCompare(right.relative, undefined, { sensitivity: 'base' }));
    return {
      root: rootHandle.name,
      files,
      images: files.images,
      truncated: Boolean(files.truncated),
      fileLimit: Boolean(files.fileLimit),
      depthLimit: Boolean(files.depthLimit),
      webRoot: rootHandle
    };
  }

  async function openWebDirectory(rootHandle) {
    const listing = await listWebDirectory(rootHandle);
    const { files } = listing;
    applyLibrary(listing);
    const preferred = files.find((file) => file.relative.toLowerCase() === 'readme.md')
      || files.find((file) => file.name.toLowerCase() === 'readme.md')
      || files[0];
    if (!preferred) {
      showToast(t('emptyFolder'));
      return;
    }
    await openLibraryFile(preferred);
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
    const token = ++openToken;
    try {
      validateName(file.name, file.size);
      const text = decodeBytes(await file.arrayBuffer());
      if (token !== openToken) return;
      clearLibrary();
      showDocument({ name: file.name, path: null, text, webRoot: null, webRelative: null });
    } catch (error) {
      showToast(error.name === 'EncodingError' ? t('encoding') : localError(error));
    }
  }

  async function openDropped(transfer) {
    // Both are read before the first await, because the browser clears the transfer.
    const file = transfer?.files?.[0];
    const pending = [...(transfer?.items || [])].find((item) => item.kind === 'file')?.getAsFileSystemHandle?.();
    try {
      const handle = await pending;
      if (handle?.kind === 'directory') {
        await openWebDirectory(handle);
        return;
      }
    } catch (error) {
      console.error('Could not read the dropped item:', error);
    }
    await openBrowserFile(file);
  }

  async function openPath(path, options = {}) {
    const token = ++openToken;
    try {
      const data = await invoke('read_document', { path });
      if (token !== openToken) return;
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
    for (const mark of marks.flat()) {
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
    count.textContent = marks.length ? `${markIndex + 1}/${marks.length}${marks.length >= MAX_MATCHES ? '+' : ''}` : ($('searchInput').value ? t('noMatches') : '');
  }

  function setCurrentMark(index) {
    for (const mark of marks[markIndex] || []) mark.classList.remove('current');
    markIndex = index;
    for (const mark of marks[markIndex] || []) mark.classList.add('current');
    updateSearchCount();
  }

  function jumpToMark(index) {
    if (!marks.length) return;
    setCurrentMark((index + marks.length) % marks.length);
    for (let fold = marks[markIndex][0].closest('details:not([open])'); fold; fold = fold.parentElement.closest('details:not([open])')) fold.open = true;
    marks[markIndex][0].scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
  }

  // Lowercased text, and where each of its characters starts in the original.
  // The positions are the same unless a character changes length, which is rare.
  function fold(text) {
    const simple = text.toLocaleLowerCase();
    if (simple.length === text.length) return { lower: simple, starts: null };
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
        return node.parentElement?.closest('script,style,mark,.code-bar,.alert-title[data-alert],.katex,.math-pending')
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT;
      }
    });
    // Text is searched one block at a time, so a match may run through bold
    // text, a link, or the colored parts of a code block.
    const groups = [];
    let block = null;
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const owner = node.parentElement.closest(TEXT_BLOCKS) || root;
      if (owner !== block) groups.push([]);
      block = owner;
      groups.at(-1).push(node);
    }
    const needle = query.toLocaleLowerCase();
    for (const nodes of groups) {
      if (marks.length >= MAX_MATCHES) break;
      const ranges = findRanges(nodes.map((node) => node.nodeValue).join(''), needle, MAX_MATCHES - marks.length);
      if (ranges.length) marks.push(...markRanges(nodes, ranges));
    }
    if (!marks.length) updateSearchCount();
    else if (keepSearchScroll) setCurrentMark(0);
    else jumpToMark(0);
  }

  function findRanges(text, needle, limit) {
    const { lower, starts } = fold(text);
    const ranges = [];
    let found = lower.indexOf(needle);
    while (found !== -1 && ranges.length < limit) {
      const end = found + needle.length;
      ranges.push(starts ? [starts[found], starts[end]] : [found, end]);
      found = lower.indexOf(needle, end);
    }
    return ranges;
  }

  // Wraps each range in one <mark> for every text node that it touches.
  function markRanges(nodes, ranges) {
    const hits = ranges.map(() => []);
    let offset = 0;
    let first = 0;
    for (const node of nodes) {
      const content = node.nodeValue;
      const end = offset + content.length;
      while (first < ranges.length && ranges[first][1] <= offset) first += 1;
      const fragment = document.createDocumentFragment();
      let consumed = 0;
      for (let index = first; index < ranges.length && ranges[index][0] < end; index += 1) {
        const from = Math.max(ranges[index][0] - offset, 0);
        const to = Math.min(ranges[index][1] - offset, content.length);
        if (to <= from) continue;
        if (from > consumed) fragment.append(content.slice(consumed, from));
        const mark = document.createElement('mark');
        mark.className = 'search-hit';
        mark.textContent = content.slice(from, to);
        fragment.append(mark);
        hits[index].push(mark);
        consumed = to;
      }
      if (consumed) {
        if (consumed < content.length) fragment.append(content.slice(consumed));
        node.replaceWith(fragment);
      }
      offset = end;
    }
    return hits.filter((hit) => hit.length);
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
      const target = safeDecode(pathPart);
      if (!/\.(md|markdown)$/i.test(target)) {
        showToast(t('unsupportedLink'));
        return;
      }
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
    if (href && /^(?:https?:\/\/|mailto:|tel:)/i.test(href)) {
      if (!desktop && !/^http/i.test(href)) return;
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
    void refreshLibrary();
  });
  window.addEventListener('focus', () => { void refreshLibrary(); });
  $('homeButton').addEventListener('click', () => {
    if (historyIndex >= 0 && !$('reader').hidden) history[historyIndex].scroll = currentScroll();
    showWelcome();
  });
  $('returnButton').addEventListener('click', () => {
    if (historyIndex < 0) return;
    showHistoryEntry();
  });
  $('openButton').addEventListener('click', chooseFile);
  $('folderButton').addEventListener('click', chooseFolder);
  $('welcomeFolderButton').addEventListener('click', chooseFolder);
  $('updateCheckButton').addEventListener('click', () => prepareUpdate(true));
  $('updateInstallButton').addEventListener('click', installUpdate);
  $('updateDismissButton').addEventListener('click', () => { $('updateBanner').hidden = true; });
  $('welcomeOpenButton').addEventListener('click', chooseFile);
  $('fileInput').addEventListener('change', (event) => { openBrowserFile(event.target.files?.[0]); event.target.value = ''; });
  $('languageSelect').addEventListener('change', (event) => {
    setLanguage(event.target.value);
    localStorage.setItem('markdown-viewer-language', language);
    if (desktop || !/^http/.test(location.protocol)) return;
    // The two addresses are a folder apart, so relative links are fixed in place first.
    for (const link of document.querySelectorAll('#guide a[hreflang], link:not([rel="stylesheet"])')) link.href = link.href;
    window.history.replaceState(null, '', new URL(language === 'ko' ? 'ko/' : './', site));
  });
  // Going to the other page by its link is a choice of language too.
  $('guide').addEventListener('click', (event) => {
    const link = event.target.closest('a[hreflang]');
    if (link) localStorage.setItem('markdown-viewer-language', link.hreflang);
  });
  $('exampleButton').addEventListener('click', () => {
    const example = EXAMPLE_NOTES[language];
    void openBrowserFile(new File([example.text], example.name));
  });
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
  function diagramTheme() {
    if (document.documentElement.dataset.theme === 'dark') return 'dark';
    if (document.documentElement.dataset.theme === 'light') return 'light';
    return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  const pendingDiagrams = new Map();

  function mountDiagrams(root, version) {
    if (!diagramsOn || !root) return;
    for (const [id, pending] of pendingDiagrams) {
      if (pending.version !== version) pendingDiagrams.delete(id);
    }
    for (const host of [...root.querySelectorAll('.mermaid-host')]) {
      const source = diagramSources[Number(host.dataset.mermaidId)] || '';
      const frameId = `${version}-${host.dataset.mermaidId}`;
      const frame = document.createElement('iframe');
      frame.className = 'mermaid-frame';
      frame.setAttribute('sandbox', 'allow-scripts');
      frame.title = t('diagrams');
      frame.dataset.frameId = frameId;
      pendingDiagrams.set(frameId, { version, source });
      frame.src = new URL(`mermaid-frame.html?id=${encodeURIComponent(frameId)}`, site).href;
      host.replaceWith(frame);
    }
  }

  function postDiagram(frame) {
    const pending = frame && pendingDiagrams.get(frame.dataset.frameId);
    if (!pending || pending.version !== renderVersion) return;
    frame.contentWindow?.postMessage({
      type: 'mermaid-render',
      id: frame.dataset.frameId,
      source: pending.source,
      theme: diagramTheme()
    }, '*');
  }

  function refreshDiagramButton() {
    const button = $('mermaidButton');
    if (!button) return;
    button.setAttribute('aria-pressed', diagramsOn ? 'true' : 'false');
    button.title = t('diagramsTitle');
    button.setAttribute('aria-label', t('diagramsTitle'));
  }

  window.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || typeof data.id !== 'string') return;
    const frame = [...document.querySelectorAll('iframe.mermaid-frame')].find((item) => item.dataset.frameId === data.id);
    if (!frame || event.source !== frame.contentWindow) return;
    if (data.type === 'mermaid-ready') {
      postDiagram(frame);
      return;
    }
    if (data.type !== 'mermaid-size') return;
    const height = Number(data.height);
    if (Number.isFinite(height) && height > 0) frame.style.height = `${Math.min(Math.ceil(height) + 8, 2400)}px`;
  });

  $('printButton').addEventListener('click', () => window.print());
  refreshDiagramButton();
  $('mermaidButton').addEventListener('click', () => {
    diagramsOn = !diagramsOn;
    localStorage.setItem('markdown-viewer-mermaid', diagramsOn ? 'on' : 'off');
    refreshDiagramButton();
    if (!documentData) return;
    const top = currentScroll();
    renderDocument(documentData, { preserveSearch: true });
    requestAnimationFrame(() => {
      $('documentScroller').scrollTop = top;
      suspendScrollSave = false;
    });
  });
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
    document.addEventListener('drop', (event) => { event.preventDefault(); dragDepth = 0; $('dropOverlay').hidden = true; void openDropped(event.dataTransfer); });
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
  } else {
    // The installed web app opens .md files from the file manager.
    window.launchQueue?.setConsumer(async ({ files }) => {
      if (files?.[0]) await openBrowserFile(await files[0].getFile());
    });
    if (window.isSecureContext && /^http/.test(location.protocol)) {
      navigator.serviceWorker?.register(new URL('sw.js', site)).catch((error) => console.error('Offline use is unavailable:', error));
    }
  }
})();
