// Markdown rendering rules. The page script passes translation and diagram hooks.
(function (root) {
  'use strict';

  const ALERTS = {
    note: 'note', info: 'note', abstract: 'note', summary: 'note', tldr: 'note', todo: 'note',
    question: 'note', help: 'note', faq: 'note', example: 'note', quote: 'note', cite: 'note',
    tip: 'tip', hint: 'tip', success: 'tip', check: 'tip', done: 'tip',
    important: 'important',
    warning: 'warning', attention: 'warning',
    caution: 'caution', danger: 'caution', error: 'caution', bug: 'caution', failure: 'caution', fail: 'caution', missing: 'caution'
  };

  // HTML that a README commonly uses. Any other tag is shown as text, and only
  // the attributes read in htmlAttributes() survive. DOMPurify runs afterwards.
  const HTML_TAGS = new Set(['a', 'abbr', 'b', 'blockquote', 'br', 'caption', 'center', 'cite', 'code', 'dd', 'del',
    'details', 'dfn', 'div', 'dl', 'dt', 'em', 'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i',
    'img', 'ins', 'kbd', 'li', 'mark', 'ol', 'p', 'pre', 'q', 'rp', 'rt', 'ruby', 's', 'samp', 'small', 'span', 'strike',
    'strong', 'sub', 'summary', 'sup', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'u', 'ul', 'var', 'wbr']);
  // These only pick between remote files, so the <img> inside is enough.
  const HTML_SKIPPED = new Set(['picture', 'source']);
  const HTML_PART = /<!--[\s\S]*?-->|<(\/?)([a-z][a-z0-9-]*)((?:\s+[^\s"'<>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/?>/gi;
  const HTML_ATTRIBUTE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  const DIRECT_LINK = /^(?:https?:|mailto:|tel:|#)/i;

  function createMarkdownEngine(translate, options) {
    const markdown = root.markdownit({ html: true, linkify: true, typographer: false });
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
        const checkbox = new state.Token('viewer_html', '', 0);
        checkbox.content = `<input type="checkbox" disabled${match[1].toLowerCase() === 'x' ? ' checked' : ''} aria-label="Task"> `;
        inline.children.unshift(checkbox);
      }
    });
    markdown.core.ruler.after('task-list', 'alerts', (state) => {
      for (let index = 0; index < state.tokens.length - 2; index++) {
        if (state.tokens[index].type !== 'blockquote_open') continue;
        const inline = state.tokens[index + 2];
        const first = inline?.type === 'inline' ? inline.children?.[0] : null;
        // GitHub alerts, and Obsidian callouts such as `> [!info]- A title`.
        const match = first?.type === 'text' && /^\s*\[!([A-Za-z]+)\][+-]?\s*/.exec(first.content);
        const kind = match && Object.hasOwn(ALERTS, match[1].toLowerCase()) ? ALERTS[match[1].toLowerCase()] : '';
        if (!kind) continue;
        state.tokens[index].attrJoin('class', `alert alert-${kind}`);
        first.content = first.content.slice(match[0].length);
        const lineEnd = inline.children.findIndex((child) => child.type === 'softbreak' || child.type === 'hardbreak');
        const line = lineEnd === -1 ? inline.children.slice() : inline.children.slice(0, lineEnd);
        const titled = line.some((child) => child !== first || child.content.trim());
        const open = new state.Token('viewer_html', '', 0);
        const close = new state.Token('viewer_html', '', 0);
        close.content = '</span>';
        // A title from the note stays as written. The others follow the interface language.
        open.content = titled ? '<span class="alert-title">' : `<span class="alert-title" data-alert="${kind}">`;
        const rest = inline.children.slice(line.length + (lineEnd === -1 ? 0 : 1));
        inline.children = titled ? [open, ...line, close, ...rest] : [open, close, ...rest];
      }
    });
    markdown.renderer.rules.viewer_html = (tokens, index) => tokens[index].content;

    function imageHtml(source, alt, title, size) {
      const escape = markdown.utils.escapeHtml;
      // Images are loaded only from the opened folder.
      if (/^(?:[a-z][a-z\d+.-]*:|\/|\\|#)/i.test(source)) return `<span class="image-alt">${escape(alt)}</span>`;
      return `<img data-local-src="${escape(source)}" alt="${escape(alt)}"${title ? ` title="${escape(title)}"` : ''}${size || ''} loading="lazy">`;
    }

    // Values keep their entities, so they are not escaped again. A value that
    // hides a scheme behind an entity only becomes a local path that is not found.
    function htmlAttributes(tag, source) {
      const values = {};
      for (const match of source.matchAll(HTML_ATTRIBUTE)) {
        const name = match[1].toLowerCase();
        if (!Object.hasOwn(values, name)) values[name] = (match[2] ?? match[3] ?? match[4] ?? '').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      }
      const kept = [];
      const keep = (name, pattern) => {
        if (Object.hasOwn(values, name) && pattern.test(values[name])) kept.push(` ${name}="${values[name]}"`);
      };
      keep('title', /./);
      keep('align', /^(?:left|center|right|justify)$/i);
      if (tag === 'img') {
        keep('width', /^\d{1,4}(?:%|px)?$/);
        keep('height', /^\d{1,4}(?:%|px)?$/);
      }
      if (tag === 'td' || tag === 'th') {
        keep('colspan', /^\d{1,3}$/);
        keep('rowspan', /^\d{1,3}$/);
      }
      if (tag === 'ol') keep('start', /^\d{1,9}$/);
      if (tag === 'details' && Object.hasOwn(values, 'open')) kept.push(' open');
      // A real id could collide with the page. scrollToHash() looks for this instead.
      const anchor = values.id || (tag === 'a' && values.name);
      if (anchor) kept.push(` data-anchor="${anchor}"`);
      if (tag === 'a' && values.href) kept.push(DIRECT_LINK.test(values.href) ? ` href="${values.href}"` : ` data-local-href="${values.href}" href="#"`);
      return { values, text: kept.join('') };
    }

    function safeHtml(source) {
      const text = (value) => value.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      let out = '';
      let last = 0;
      for (const match of source.matchAll(HTML_PART)) {
        out += text(source.slice(last, match.index));
        last = match.index + match[0].length;
        if (match[0].startsWith('<!--')) continue;
        const tag = match[2].toLowerCase();
        if (HTML_SKIPPED.has(tag)) continue;
        if (!HTML_TAGS.has(tag)) {
          out += text(match[0]);
          continue;
        }
        const name = tag === 'mark' ? 'span' : tag;
        if (match[1]) {
          out += `</${name}>`;
          continue;
        }
        const { values, text: attributes } = htmlAttributes(tag, match[3]);
        if (tag === 'img') {
          const plain = (value) => markdown.utils.unescapeAll((value || '').replace(/\\/g, '/'));
          out += imageHtml(plain(values.src), plain(values.alt), '', attributes);
        } else if (tag === 'mark') out += '<span class="note-highlight">';
        else out += `<${name}${attributes}>`;
      }
      return out + text(source.slice(last));
    }
    markdown.renderer.rules.html_block = (tokens, index) => safeHtml(tokens[index].content);
    markdown.renderer.rules.html_inline = (tokens, index) => safeHtml(tokens[index].content);

    markdown.renderer.rules.fence = (tokens, index) => {
      const token = tokens[index];
      const info = (token.info || '').trim().split(/\s+/)[0] || '';
      if (info.toLowerCase() === 'mermaid' && options.diagrams()) {
        const id = options.holdDiagram(token.content);
        return `<div class="mermaid-host" data-mermaid-id="${markdown.utils.escapeHtml(String(id))}"></div>`;
      }
      const label = markdown.utils.escapeHtml(info);
      let body = markdown.utils.escapeHtml(token.content);
      const known = info && root.hljs?.getLanguage(info);
      if (known) {
        try {
          body = root.hljs.highlight(token.content, { language: info, ignoreIllegals: true }).value;
        } catch { /* Keep the escaped source when a grammar fails. */ }
      }
      const safeClass = known && /^[\w#+.-]+$/.test(info) ? `hljs language-${info}` : 'hljs';
      return `<div class="code-block"><div class="code-bar"><span class="code-lang">${label}</span><button type="button" class="code-copy" data-i18n="copyCode">${markdown.utils.escapeHtml(translate('copyCode'))}</button></div><pre><code class="${safeClass}">${body}</code></pre></div>`;
    };
    markdown.renderer.rules.image = (tokens, index, _options, env, self) => {
      const token = tokens[index];
      const source = token.attrGet('src') || '';
      const alt = self.renderInlineAsText(token.children || [], _options, env);
      return imageHtml(source, alt, token.attrGet('title') || '');
    };

    const linkDefault = markdown.renderer.rules.link_open || ((tokens, index, opts, env, self) => self.renderToken(tokens, index, opts));
    markdown.renderer.rules.link_open = (tokens, index, opts, env, self) => {
      const token = tokens[index];
      const href = token.attrGet('href') || '';
      if (href && !DIRECT_LINK.test(href)) {
        token.attrSet('data-local-href', href);
        token.attrSet('href', '#');
      }
      return linkDefault(tokens, index, opts, env, self);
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
        if (state.noParenClose) return false;
        const end = state.src.indexOf('\\)', state.pos + 2);
        if (end === -1) state.noParenClose = true;
        if (end === -1 || end + 2 > state.posMax) return false;
        const content = state.src.slice(state.pos + 2, end);
        if (!content.trim() || content.includes('\n')) return false;
        if (!silent) pushMath(state, content, false);
        state.pos = end + 2;
        return true;
      }
      if (state.src.charCodeAt(state.pos) !== 0x24 || state.src.charCodeAt(state.pos + 1) === 0x24) return false;
      // As on GitHub, a "$" touching a letter or a digit on its outer side is text: US$5, $2b$10, $http.
      if (state.pos > 0 && /[\\\w]/.test(state.src[state.pos - 1])) return false;
      // GitHub also has $`...`$, for formulas that Markdown would change.
      const quoted = /^\$`([^`\n]+)`\$(?!\w)/.exec(state.src.slice(state.pos, Math.min(state.posMax, state.pos + 2000)));
      if (quoted) {
        if (!silent) pushMath(state, quoted[1], false);
        state.pos += quoted[0].length;
        return true;
      }
      const opening = state.src.charCodeAt(state.pos + 1);
      if (opening === 0x20 || opening === 0x09 || opening === 0x0A || Number.isNaN(opening)) return false;
      // Nothing between these two points can close a formula, so a line of prices is read once.
      if (state.mathOpen?.max === state.posMax && state.pos >= state.mathOpen.from && state.pos < state.mathOpen.until) return false;
      let end = state.pos + 1;
      for (; end < state.posMax; end += 1) {
        const code = state.src.charCodeAt(end);
        // Code comes before formulas, so a formula never reaches into it.
        if (code === 0x0A || code === 0x60) break;
        if (code !== 0x24) continue;
        const before = state.src.charCodeAt(end - 1);
        if (before === 0x5C || before === 0x20 || before === 0x09 || /[$\w]/.test(state.src[end + 1] || '')) continue;
        const content = state.src.slice(state.pos + 1, end);
        if (!content.trim()) return false;
        if (!silent) pushMath(state, content, false);
        state.pos = end + 1;
        return true;
      }
      state.mathOpen = { max: state.posMax, from: state.pos, until: state.src.charCodeAt(end) === 0x60 ? end - 1 : end };
      return false;
    });
    markdown.inline.ruler.after('backticks', 'note_highlight', (state, silent) => {
      if (state.pos + 1 >= state.posMax) return false;
      if (state.src.charCodeAt(state.pos) !== 0x3D || state.src.charCodeAt(state.pos + 1) !== 0x3D) return false;
      if (state.pos + 2 < state.posMax && state.src.charCodeAt(state.pos + 2) === 0x3D) return false;
      if (state.markOpen?.max === state.posMax && state.pos >= state.markOpen.from && state.pos < state.markOpen.until) return false;
      let end = state.pos + 2;
      while (end + 1 < state.posMax && state.src.charCodeAt(end) !== 0x0A) {
        if (state.src.charCodeAt(end) === 0x3D && state.src.charCodeAt(end + 1) === 0x3D && state.src.charCodeAt(end + 2) !== 0x3D) break;
        end += 1;
      }
      if (end + 1 >= state.posMax || state.src.charCodeAt(end) !== 0x3D || state.src.charCodeAt(end + 1) !== 0x3D) {
        state.markOpen = { max: state.posMax, from: state.pos, until: end };
        return false;
      }
      const content = state.src.slice(state.pos + 2, end);
      if (!content.trim()) return false;
      if (!silent) {
        const max = state.posMax;
        state.push('viewer_html', '', 0).content = '<span class="note-highlight">';
        state.pos += 2;
        state.posMax = end;
        state.md.inline.tokenize(state);
        state.posMax = max;
        state.push('viewer_html', '', 0).content = '</span>';
      }
      state.pos = end + 2;
      return true;
    });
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
    // Where the "]]" for a link starting at `from` is, or -1 when its line has none.
    // The scan is remembered: a line of unclosed "[[" would otherwise be read again for each one.
    function wikiEnd(state, from) {
      const max = state.posMax;
      let seen = state.wikiScan;
      if (!seen || seen.max !== max || from < seen.from || from > seen.stop) {
        let stop = from;
        while (stop < max && state.src.charCodeAt(stop) !== 0x0A && state.src.charCodeAt(stop) !== 0x0D) {
          if (state.src.charCodeAt(stop) === 0x5D && stop + 1 < max && state.src.charCodeAt(stop + 1) === 0x5D) break;
          stop += 1;
        }
        seen = { max, from, stop, closed: stop < max && state.src.charCodeAt(stop) === 0x5D };
        state.wikiScan = seen;
      }
      return seen.closed ? seen.stop : -1;
    }
    markdown.inline.ruler.before('link', 'wiki_link', (state, silent) => {
      const max = state.posMax;
      if (state.pos + 1 >= max || state.src.charCodeAt(state.pos) !== 0x5B || state.src.charCodeAt(state.pos + 1) !== 0x5B) return false;
      const end = wikiEnd(state, state.pos + 2);
      if (end === -1) return false;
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
      const end = wikiEnd(state, state.pos + 3);
      if (end === -1) return false;
      const raw = state.src.slice(state.pos + 3, end);
      const pipe = raw.indexOf('|');
      let target = (pipe === -1 ? raw : raw.slice(0, pipe)).trim();
      const hash = target.indexOf('#');
      if (hash !== -1) target = target.slice(0, hash).trim();
      target = target.replace(/\\/g, '/');
      if (!root.NoteModel.isImageFile(target)) return false;
      const label = (pipe === -1 ? '' : raw.slice(pipe + 1)).trim() || target.split('/').pop();
      if (!silent) {
        const token = state.push('wiki_image', '', 0);
        // `![[photo.png|300]]` gives a width instead of a name.
        const size = /^(\d{1,4})(?:x\d{1,4})?$/.exec(label);
        token.meta = { source: target, alt: size ? target.split('/').pop() : label, width: size?.[1] };
      }
      state.pos = end + 2;
      return true;
    });
    markdown.renderer.rules.wiki_image = (tokens, index) => {
      const { source, alt, width } = tokens[index].meta;
      return imageHtml(source, alt, '', ` data-by-name="true"${width ? ` width="${width}"` : ''}`);
    };
    // A non-image ![[note]] or ![[note#heading]] is an embed. Images stay with wiki_image.
    // Nested embeds stay wiki links so a note cannot pull another note in again.
    markdown.inline.ruler.before('wiki_image', 'wiki_embed', (state, silent) => {
      if (state.env?.embedDepth) return false;
      const max = state.posMax;
      if (state.src.charCodeAt(state.pos) !== 0x21) return false;
      if (state.pos + 2 >= max || state.src.charCodeAt(state.pos + 1) !== 0x5B || state.src.charCodeAt(state.pos + 2) !== 0x5B) return false;
      const end = wikiEnd(state, state.pos + 3);
      if (end === -1) return false;
      const raw = state.src.slice(state.pos + 3, end);
      const pipe = raw.indexOf('|');
      const target = (pipe === -1 ? raw : raw.slice(0, pipe)).trim();
      const filePart = target.split('#')[0].trim();
      if (!filePart || root.NoteModel.isImageFile(filePart)) return false;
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
    return markdown;
  }

  root.createMarkdownEngine = createMarkdownEngine;
})(globalThis);
