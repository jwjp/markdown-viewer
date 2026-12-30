import { strict as assert } from 'node:assert';
import { chromium } from 'playwright-core';
import { serveDocs } from './server.mjs';

const server = await serveDocs();
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--lang=en-US'] });

async function newPage(setup, { path = '', locale = 'en-US' } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 850 }, locale });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.problems = [];
  page.on('pageerror', (error) => page.problems.push(error.message));
  page.on('console', (message) => { if (/Content Security Policy/.test(message.text())) page.problems.push(message.text()); });
  if (setup) await page.addInitScript(setup);
  await page.goto(server.url + path);
  return page;
}

async function openText(page, text, name = 'note.md') {
  const heading = `t${Math.random().toString(36).slice(2)}`;
  await page.locator('#fileInput').setInputFiles({ name, mimeType: 'text/markdown', buffer: Buffer.from(`${text}\n\n###### ${heading}\n`) });
  await page.locator('#preview h6', { hasText: heading }).waitFor();
}

async function search(page, query, count) {
  await page.locator('#searchInput').fill(query);
  await page.waitForFunction((wanted) => document.querySelector('#searchCount').textContent === wanted, count);
}

async function reading() {
  const page = await newPage();
  // Headings that share a name with a part of the page.
  await openText(page, '# Names\n\n## Source\n\n## Toast\n\n## Preview\n\n## Details\n\n## Details 1\n\n## Details\n');
  // Page Down works right after a note opens.
  assert.equal(await page.evaluate(() => document.activeElement.id), 'documentScroller');
  assert.deepEqual(await page.locator('#preview h2').evaluateAll((items) => items.map((item) => item.id)), ['source', 'toast', 'preview', 'details', 'details-1', 'details-2']);
  await page.locator('#sourceButton').click();
  assert.equal(await page.locator('pre.source-body').isVisible(), true);
  await page.locator('#previewButton').click();
  assert.equal(await page.locator('#preview h2').first().isVisible(), true);

  // Unclosed marks: each one used to read the rest of the line again, for about 40 seconds here.
  await openText(page, `${'![[a|'.repeat(40000)}\n\n${'$a '.repeat(40000)}`);
  // Text that is read ahead inside a bracket still counts when it is read again.
  await openText(page, 'x[==[==a==');
  assert.equal(await page.locator('#preview .note-highlight').textContent(), '[');

  // A dollar sign in text, code, or a name is not a formula. A Korean ending after one is fine.
  await openText(page, [
    '$2b$10$nOUIs5kJ7naT', 'See [$http service](https://example.com/$http) here.', 'The $data option, or `$data` here.',
    'US$5 and CA$6, $5-$10, 5$ or 6$', '$x_1$는 $y$, $z$-axis and ($w$).', 'Quoted $`a_1 + b_1`$ here.'
  ].join('\n\n'));
  await page.waitForFunction(() => document.querySelectorAll('#preview .katex').length === 5);
  assert.deepEqual(await page.locator('#preview p').evaluateAll((items) => items.map((item) => item.querySelectorAll('.katex').length)), [0, 0, 0, 0, 4, 1]);
  assert.equal(await page.locator('#preview a').first().getAttribute('href'), 'https://example.com/$http');

  // GitHub heading links, HTML anchors, and formulas in headings.
  const filler = 'line\n\n'.repeat(60);
  await openText(page, `# Links\n\n[amp](#a--b) [name](#custom)\n\n${filler}## A & B\n\n${filler}<a name="custom"></a>\n\n## Energy $E=mc^2$\n\n${filler}`);
  assert.equal(await page.locator('#outlineList a').nth(2).textContent(), 'Energy E=mc^2');
  for (const [link, target] of [['amp', '#preview h2 >> nth=0'], ['name', '#preview [data-anchor="custom"]']]) {
    await page.locator('#preview a', { hasText: link }).click();
    await page.waitForFunction((element) => {
      const top = element.getBoundingClientRect().top - document.querySelector('#documentScroller').getBoundingClientRect().top;
      return top > -5 && top < 60;
    }, await page.locator(target).elementHandle());
    await page.locator('#documentScroller').evaluate((element) => { element.style.scrollBehavior = 'auto'; element.scrollTop = 0; });
  }

  // Common HTML is rendered. Everything else stays text.
  await openText(page, [
    '# HTML', '', '<!-- hidden note -->', '', '<p align="center" onclick="window.hacked=1" style="color:red" id="toast">Press <kbd>Ctrl</kbd><br>now</p>', '',
    '<details><summary>More</summary>', '', '**inside** findable', '', '</details>', '',
    'H<sub>2</sub>O and <mark>marked</mark> <button>no</button>', '',
    '<a href="javascript:window.hacked=1">bad</a> <a href="java&#115;cript:window.hacked=1">worse</a> <a href="https://example.com/">good</a>', '',
    '<img src="https://example.com/x.png" alt="remote" onerror="window.hacked=1"> <img src="data:image/png;base64,AA" alt="inline">', '',
    '<svg onload="window.hacked=1"></svg><iframe src="https://example.com"></iframe>', '', '<script>window.hacked=1</script>'
  ].join('\n'));
  const text = await page.locator('#preview').innerText();
  assert.equal(text.includes('hidden note'), false);
  for (const shown of ['<button>no</button>', '<script>', '<iframe', '<svg', 'remote', 'inline']) assert.ok(text.includes(shown), shown);
  assert.equal(await page.locator('#preview p[align="center"] kbd').textContent(), 'Ctrl');
  assert.equal(await page.locator('#preview sub').textContent(), '2');
  assert.equal(await page.locator('#preview').evaluate((root) => root.querySelectorAll('script,iframe,svg,button,img,[onclick],[style],[onerror],#toast,[href^="java"]').length), 0);
  assert.equal(await page.locator('#preview a', { hasText: 'good' }).getAttribute('href'), 'https://example.com/');
  await page.locator('#preview a', { hasText: 'worse' }).click();
  assert.match(await page.locator('div.toast').innerText(), /only Markdown files/);
  assert.equal(await page.evaluate(() => window.hacked), undefined);
  // A match inside a closed section opens it.
  await search(page, 'inside findable', '1/1');
  assert.equal(await page.locator('#preview details').evaluate((element) => element.open), true);

  // Matches run through bold text and highlighted code.
  await openText(page, '# Search\n\nSome **bold** words, some bold words\n\n```js\nfunction greet() { return 1; }\n```\n\none\n\ntwo\n\nİİ target');
  await search(page, 'some bold words', '1/2');
  assert.equal(await page.locator('#preview mark.current').count(), 3);
  await page.locator('#nextButton').click();
  assert.equal(await page.locator('#preview mark.current').count(), 1);
  await search(page, 'function greet()', '1/1');
  await search(page, 'one two', 'No matches');
  await search(page, 'target', '1/1');
  assert.equal(await page.locator('#preview mark').textContent(), 'target');
  await search(page, '', '');
  assert.equal(await page.locator('#preview p').first().innerHTML(), 'Some <strong>bold</strong> words, some bold words');

  // Front matter from other tools, callouts, and formatting inside a highlight.
  await openText(page, '---\ntitle: Post\n# comment\ncategories:\n  - x\nauthor:\n  name: me\n---\n> [!info]- My *title*\n> Body\n\n> [!WARNING]\n> Careful\n\n> [!unknown] kept\n\n==**strong** and `code`==');
  assert.equal(await page.locator('#preview h1').textContent(), 'Post');
  assert.equal((await page.locator('#preview').innerText()).includes('categories'), false);
  assert.deepEqual(await page.locator('#preview .alert-title').allTextContents(), ['My title', 'Warning']);
  assert.match(await page.locator('#preview blockquote').nth(2).innerText(), /\[!unknown\] kept/);
  assert.equal(await page.locator('#preview .note-highlight strong').textContent(), 'strong');
  assert.equal(await page.locator('#preview .note-highlight code').textContent(), 'code');

  // A dark page prints dark text on white.
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await openText(page, '# Print\n\n```js\nconst a = 1;\n```');
  await page.emulateMedia({ media: 'print' });
  const printed = await page.locator('#preview .code-block').evaluate((block) => [getComputedStyle(block).backgroundColor, getComputedStyle(block.querySelector('.hljs-keyword')).color]);
  assert.deepEqual(printed, ['rgb(242, 244, 248)', 'rgb(0, 0, 0)']);
  assert.deepEqual(page.problems, []);
  await page.context().close();
}

// Browser folders use real directory handles from the origin private file system.
async function folder() {
  const page = await newPage(() => {
    window.writeNote = async (path, data) => {
      let dir = await navigator.storage.getDirectory();
      const parts = path.split('/');
      for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part, { create: true });
      const stream = await (await dir.getFileHandle(parts.at(-1), { create: true })).createWritable();
      await stream.write(data);
      await stream.close();
    };
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('vault');
  });
  await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(8, 8);
    canvas.getContext('2d');
    const png = await canvas.convertToBlob();
    await window.writeNote('vault/README.md', '# Home\n\n[guide](guide/start.md)\n');
    await window.writeNote('vault/guide/start.md', '# Start\n\n![up](../assets/dot.png) ![svg](../assets/pic.svg) ![[named.png|120]] ![gone](../../secret.png)\n\n[up](../README.md) [pdf](file.pdf)\n');
    await window.writeNote('vault/assets/dot.png', png);
    await window.writeNote('vault/assets/deep/named.png', png);
    await window.writeNote('vault/assets/pic.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><rect width="9" height="9"/></svg>');
    await window.writeNote('secret.png', png);
  });
  await page.locator('#welcomeFolderButton').click();
  await page.locator('#preview h1', { hasText: 'Home' }).waitFor();
  // Relative Markdown links count as links and backlinks.
  assert.deepEqual(await page.locator('#outgoingList .file-title').allTextContents(), ['Start']);
  await page.locator('#backlinkList .file-title', { hasText: 'Start' }).waitFor();
  await page.locator('#preview a', { hasText: 'guide' }).click();
  await page.locator('#preview h1', { hasText: 'Start' }).waitFor();
  await page.waitForFunction(() => {
    const images = [...document.querySelectorAll('#preview img')];
    return images.length === 3 && images.every((image) => image.src.startsWith('blob:') && image.complete && image.naturalWidth > 0);
  });
  assert.equal(await page.locator('#preview img').nth(2).getAttribute('width'), '120');
  assert.match(await page.locator('#preview').innerText(), /gone/);

  // A note that changed while another one was open is current when it is shown again.
  await page.evaluate(() => window.writeNote('vault/README.md', '# Home\n\nEdited meanwhile.\n'));
  await page.locator('#backButton').click();
  await page.locator('#preview', { hasText: 'Edited meanwhile.' }).waitFor();

  // New notes appear when the window gets focus again. The filter stays.
  await page.locator('#fileFilter').fill('late');
  await page.evaluate(() => window.writeNote('vault/later.md', '# Later note\n'));
  await page.waitForTimeout(2100);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.locator('#fileList .file-title', { hasText: 'Later note' }).waitFor();
  assert.equal(await page.locator('#fileList .file-link:visible').count(), 1);
  await page.locator('#fileFilter').press('Enter');
  await page.locator('.file-hit', { hasText: 'later.md:1' }).waitFor();
  assert.deepEqual(page.problems, []);
  await page.context().close();
}

// The desktop bridge answers out of order. The last note picked must win.
async function desktop() {
  const page = await newPage(() => {
    const note = (name, text) => ({ name, path: `C:\\n\\${name}`, relative: name, title: '', tags: [], text });
    const files = [note('a.md', '# A\n\n[site](https://example.com/) [mail](mailto:a@example.com)'), note('slow.md', '# Slow'), note('fast.md', '# Fast')];
    window.opened = [];
    window.__TAURI__ = {
      opener: { openUrl: async (url) => { window.opened.push(url); } },
      core: {
        invoke: async (command, args) => {
          if (command === 'startup_open') return { kind: 'directory', library: { root: 'C:\\n', files }, document: files[0] };
          if (command === 'read_document') {
            if (args.path.endsWith('slow.md')) await new Promise((done) => setTimeout(done, 400));
            return files.find((file) => file.path === args.path);
          }
          if (command === 'note_stamp') return { modified_ms: 1, len: 1 };
          if (command === 'backlinks') return [];
          return null;
        }
      }
    };
  });
  await page.locator('#preview a', { hasText: 'site' }).click();
  await page.locator('#preview a', { hasText: 'mail' }).click();
  assert.deepEqual(await page.evaluate(() => window.opened), ['https://example.com/', 'mailto:a@example.com']);
  await page.locator('#fileList .file-link', { hasText: 'slow.md' }).click();
  await page.locator('#fileList .file-link', { hasText: 'fast.md' }).click();
  await page.waitForTimeout(700);
  assert.equal(await page.locator('#preview h1').textContent(), 'Fast');
  assert.deepEqual(page.problems, []);
  await page.context().close();
}

async function pages() {
  // The Korean address is Korean for everyone, and finds its files one folder up.
  const korean = await newPage(null, { path: 'ko/' });
  const failed = [];
  korean.on('response', (response) => { if (!response.ok()) failed.push(response.url()); });
  assert.equal(await korean.locator('#openButton').textContent(), '파일 열기');
  assert.equal(await korean.locator('#guide').isVisible(), true);
  await korean.locator('#exampleButton').click();
  await korean.locator('#preview h1', { hasText: '뷰어 둘러보기' }).waitFor();
  await korean.locator('#preview .katex').first().waitFor();
  await korean.locator('#mermaidButton').click();
  await korean.frameLocator('#preview iframe').locator('svg .node').first().waitFor();
  // Choosing a language changes the address too, and the open note stays.
  await korean.locator('#languageSelect').selectOption('en');
  await korean.waitForURL(server.url);
  assert.deepEqual(await korean.locator('#guide a[hreflang], link[rel="icon"], link[rel="manifest"]').evaluateAll((links) => links.map((link) => link.href)),
    ['icon.svg', 'manifest.webmanifest', '', 'ko/'].map((path) => server.url + path));
  assert.equal(await korean.locator('#preview h1').textContent(), '뷰어 둘러보기');
  await korean.reload();
  assert.equal(await korean.locator('#openButton').textContent(), 'Open file');
  await korean.locator('#guide a[hreflang="ko"]').click();
  await korean.waitForURL('**/ko/');
  assert.deepEqual(failed, []);
  assert.deepEqual(korean.problems, []);
  // It also opens without a connection.
  await korean.evaluate(() => navigator.serviceWorker.ready);
  await korean.context().setOffline(true);
  await korean.reload();
  await openText(korean, '# 오프라인');
  await korean.context().close();

  // The first page follows the system until a language is chosen.
  const first = await newPage(null, { locale: 'ko-KR' });
  assert.equal(await first.locator('#openButton').textContent(), '파일 열기');
  await first.locator('#guide a[hreflang="en"]').click();
  await first.locator('#openButton', { hasText: 'Open file' }).waitFor();
  // The start screen scrolls instead of losing its top.
  await first.setViewportSize({ width: 390, height: 420 });
  assert.ok(await first.locator('.welcome-mark').evaluate((mark) => mark.getBoundingClientRect().top >= document.querySelector('#welcome').getBoundingClientRect().top));
  await first.context().close();
}

async function offline() {
  const page = await newPage();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.context().setOffline(true);
  await page.reload();
  await openText(page, '# Offline\n\n$x^2$\n\n```js\nconst a = 1;\n```');
  assert.equal(await page.locator('#preview .katex').count(), 1);
  assert.equal(await page.locator('#preview .hljs-keyword').count(), 1);
  assert.deepEqual(page.problems, []);
  await page.context().close();
}

try {
  const checks = { reading, folder, desktop, pages, offline };
  const results = await Promise.allSettled(Object.values(checks).map((check) => check()));
  results.forEach((result, index) => {
    if (result.status === 'rejected') {
      console.error(`${Object.keys(checks)[index]} failed:`, result.reason);
      process.exitCode = 1;
    }
  });
  if (!process.exitCode) console.log(`Feature tests passed (${Object.keys(checks).join(', ')}).`);
} finally {
  await browser.close();
  await server.close();
}
