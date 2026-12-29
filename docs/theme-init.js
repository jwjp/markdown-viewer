(function () {
  if (window.__TAURI__) document.documentElement.dataset.app = 'desktop';
  var saved = localStorage.getItem('markdown-viewer-theme');
  var theme = saved === 'light' || saved === 'dark'
    ? saved
    : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = theme;
  var size = Number(localStorage.getItem('markdown-viewer-font-size'));
  if (size >= 15 && size <= 22) document.documentElement.style.setProperty('--reading-size', size + 'px');
  var measures = { narrow: '680px', normal: '820px', wide: '1080px' };
  var measure = localStorage.getItem('markdown-viewer-measure');
  if (measures[measure]) {
    document.documentElement.style.setProperty('--reading-measure', measures[measure]);
    document.documentElement.dataset.measure = measure;
  }
})();
