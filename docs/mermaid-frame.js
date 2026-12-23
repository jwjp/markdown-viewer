// Renders one diagram posted by the parent. This page is loaded in a sandboxed
// frame, so a diagram cannot read the note or the parent page.
(function () {
  'use strict';

  const params = new URLSearchParams(location.search);
  const id = params.get('id') || '';
  let ready = false;

  function output() {
    return document.getElementById('out');
  }

  function report(failed) {
    const box = output();
    const height = Math.max(document.body.scrollHeight, box ? box.scrollHeight : 0, 40);
    parent.postMessage({ type: 'mermaid-size', id, height, failed: Boolean(failed) }, '*');
  }

  async function draw(source, theme) {
    const box = output();
    if (!box) return;
    // A frame whose color scheme differs from the page gets an opaque background.
    document.documentElement.style.colorScheme = theme === 'dark' ? 'dark' : 'light';
    if (!window.mermaid) {
      box.textContent = 'Diagrams are unavailable.';
      report(true);
      return;
    }
    window.mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: theme === 'dark' ? 'dark' : 'neutral',
      fontFamily: 'Segoe UI, sans-serif',
      // Mermaid 12 changed these defaults. Keep the compact layout notes had before.
      layout: 'dagre',
      look: 'classic',
      flowchart: { minNodeWidth: 0 },
      state: { minNodeWidth: 0 }
    });
    const renderId = `diagram-${id.replace(/[^a-zA-Z0-9_-]/g, '') || 'note'}`;
    try {
      const drawn = await window.mermaid.render(renderId, String(source || ''));
      box.innerHTML = drawn.svg;
      report(false);
    } catch (error) {
      box.textContent = error?.message || 'This diagram could not be drawn.';
      report(true);
    }
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent) return;
    const data = event.data;
    if (!data || data.type !== 'mermaid-render' || data.id !== id) return;
    ready = true;
    draw(data.source, data.theme);
  });

  parent.postMessage({ type: 'mermaid-ready', id }, '*');
  setTimeout(() => {
    if (!ready) report(true);
  }, 4000);
})();
