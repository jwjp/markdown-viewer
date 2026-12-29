// Writes docs/ko/index.html from docs/index.html and the Korean interface texts, and docs/sitemap.xml.
// With --images it also draws docs/images again, which needs Microsoft Edge.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

const site = 'https://jiwon.io/markdown-viewer/';
const title = '마크다운 뷰어: 브라우저에서 .md 파일 열기';
const description = '마크다운 파일과 노트 폴더를 브라우저에서 바로 읽습니다. 수식, 코드 강조, 다이어그램을 보여 주는 무료 오픈소스 뷰어이며 파일은 업로드하지 않습니다.';

const context = vm.createContext({});
vm.runInContext(readFileSync('docs/i18n.js', 'utf8'), context);
const { en, ko } = context.UI_TEXT;
const missing = Object.keys(en).filter((key) => !(key in ko)).concat(Object.keys(ko).filter((key) => !(key in en)));
if (missing.length) throw new Error(`These texts are not in both languages: ${missing.join(', ')}`);

const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
let html = readFileSync('docs/index.html', 'utf8').replaceAll('\r\n', '\n');
const replace = (from, to) => {
  const next = html.replace(from, to);
  if (next === html) throw new Error(`docs/index.html no longer has ${from}`);
  html = next;
};
replace('<html lang="en">', '<!-- Made by "npm run pages" from docs/index.html. -->\n<html lang="ko" data-site="../">');
replace(/(href|src)="\.\//g, '$1="../');
replace(/<title>[^<]*/, `<title>${escape(title)}`);
replace(/(<meta name="description" content=")[^"]*/, `$1${escape(description)}`);
replace(/(<meta property="og:title" content=")[^"]*/, `$1${escape(title)}`);
replace(/(<meta property="og:description" content=")[^"]*/, `$1${escape(description)}`);
replace(/(<meta property="og:url" content=")[^"]*/, `$1${site}ko/`);
replace(/(<link rel="canonical" href=")[^"]*/, `$1${site}ko/`);
replace('share-en.png', 'share-ko.png');
replace(/(<\w+[^>]*\sdata-i18n="(\w+)"[^>]*>)[^<]*/g, (_, tag, key) => {
  if (!(key in ko)) throw new Error(`docs/i18n.js has no text for ${key}`);
  return tag + escape(ko[key]);
});
mkdirSync('docs/ko', { recursive: true });
writeFileSync('docs/ko/index.html', html);

const alternates = `<xhtml:link rel="alternate" hreflang="en" href="${site}"/><xhtml:link rel="alternate" hreflang="ko" href="${site}ko/"/>`;
writeFileSync('docs/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
  <url><loc>${site}</loc>${alternates}</url>
  <url><loc>${site}ko/</loc>${alternates}</url>
</urlset>
`);

if (process.argv.includes('--images')) {
  const { chromium } = await import('playwright-core');
  const icon = readFileSync('docs/icon.svg', 'utf8');
  mkdirSync('docs/images', { recursive: true });
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const draw = async (path, width, height, body) => {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent(`<style>*{box-sizing:border-box;margin:0}svg{display:block;width:100%}</style>${body}`);
    await page.screenshot({ path, omitBackground: true });
    await page.close();
  };
  for (const size of [192, 512]) await draw(`docs/images/icon-${size}.png`, size, size, icon);
  for (const [name, text] of Object.entries({ en, ko })) {
    await draw(`docs/images/share-${name}.png`, 1200, 630, `<body style="height:630px;padding:90px;display:flex;flex-direction:column;justify-content:center;background:#f5f6f8;color:#212e42;word-break:keep-all;font-family:'Segoe UI','Malgun Gothic',sans-serif">
      <div style="width:120px;margin-bottom:44px">${icon}</div>
      <h1 style="font-size:72px;line-height:1.2;letter-spacing:-2px">${escape(text.welcomeTitle)}</h1>
      <p style="font-size:32px;line-height:1.5;margin-top:26px;color:#5b6678">${escape(text.welcomeCopy)}</p></body>`);
  }
  await browser.close();
}
