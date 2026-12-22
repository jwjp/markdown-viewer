// Markdown rendering rules. The page script passes translation and diagram hooks.
(function (root) {
  'use strict';

  const ALERTS = {
    NOTE: 'note', TIP: 'tip', IMPORTANT: 'important', WARNING: 'warning', CAUTION: 'caution'
  };

  function createMarkdownEngine(translate, options) {
    const markdown = root.markdownit({ html: false, linkify: true, typographer: false });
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
      const title = token.attrGet('title') || '';
      // Images are loaded only from the opened document's folder.
      if (/^(?:[a-z][a-z\d+.-]*:|\/|\\|#)/i.test(source)) {
        return `<span class="image-alt">${markdown.utils.escapeHtml(alt)}</span>`;
      }
      return `<img data-local-src="${markdown.utils.escapeHtml(source)}" alt="${markdown.utils.escapeHtml(alt)}" title="${markdown.utils.escapeHtml(title)}" loading="lazy">`;
    };

    const linkDefault = markdown.renderer.rules.link_open || ((tokens, index, opts, env, self) => self.renderToken(tokens, index, opts));
    markdown.renderer.rules.link_open = (tokens, index, opts, env, self) => {
      const token = tokens[index];
      const href = token.attrGet('href') || '';
      if (href && !/^(?:https?:|mailto:|#)/i.test(href)) {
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
      if (!root.NoteModel.isImageFile(target)) return false;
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
