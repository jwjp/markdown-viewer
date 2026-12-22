import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';

mkdirSync('docs/vendor', { recursive: true });
mkdirSync('docs/fonts', { recursive: true });
copyFileSync('node_modules/markdown-it/dist/browser/markdown-it.umd.min.js', 'docs/vendor/markdown-it.min.js');
copyFileSync('node_modules/markdown-it/LICENSE', 'docs/vendor/LICENSE.markdown-it.txt');
copyFileSync('node_modules/dompurify/dist/purify.min.js', 'docs/vendor/purify.min.js');

const highlight = 'node_modules/@highlightjs/cdn-assets';
copyFileSync(`${highlight}/highlight.min.js`, 'docs/vendor/highlight.min.js');
copyFileSync(`${highlight}/languages/powershell.min.js`, 'docs/vendor/powershell.min.js');
copyFileSync(`${highlight}/languages/dockerfile.min.js`, 'docs/vendor/dockerfile.min.js');
copyFileSync(`${highlight}/LICENSE`, 'docs/vendor/LICENSE.highlightjs.txt');

const fonts = 'node_modules/@fontsource/noto-serif-kr';
copyFileSync(`${fonts}/files/noto-serif-kr-latin-400-normal.woff2`, 'docs/fonts/noto-serif-kr-latin-400.woff2');
copyFileSync(`${fonts}/files/noto-serif-kr-latin-700-normal.woff2`, 'docs/fonts/noto-serif-kr-latin-700.woff2');
copyFileSync(`${fonts}/files/noto-serif-kr-korean-400-normal.woff2`, 'docs/fonts/noto-serif-kr-korean-400.woff2');
copyFileSync(`${fonts}/files/noto-serif-kr-korean-700-normal.woff2`, 'docs/fonts/noto-serif-kr-korean-700.woff2');
copyFileSync(`${fonts}/LICENSE`, 'docs/fonts/LICENSE.noto-serif-kr.txt');

const katex = 'node_modules/katex/dist';
mkdirSync('docs/vendor/katex/fonts', { recursive: true });
copyFileSync(`${katex}/katex.min.js`, 'docs/vendor/katex/katex.min.js');
copyFileSync(`${katex}/katex.min.css`, 'docs/vendor/katex/katex.min.css');
copyFileSync('node_modules/katex/LICENSE', 'docs/vendor/katex/LICENSE');
for (const name of readdirSync(`${katex}/fonts`)) {
  if (name.endsWith('.woff2')) copyFileSync(`${katex}/fonts/${name}`, `docs/vendor/katex/fonts/${name}`);
}

mkdirSync('docs/vendor/mermaid', { recursive: true });
copyFileSync('node_modules/mermaid/dist/mermaid.min.js', 'docs/vendor/mermaid/mermaid.min.js');
copyFileSync('node_modules/mermaid/LICENSE', 'docs/vendor/mermaid/LICENSE');
