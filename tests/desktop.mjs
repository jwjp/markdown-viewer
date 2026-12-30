// Drives the built Windows app through WebView2, for faults a browser cannot show:
// Tauri's permissions, its changes to the content security policy, and the Rust commands.
// Build it first with "npm run test:desktop:build". That build has its own identifier,
// so an installed copy keeps its recent files and settings.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const app = resolve('src-tauri/target/debug/markdown-viewer.exe');
assert(existsSync(app), 'Run "npm run test:desktop:build" first.');

const root = mkdtempSync(join(tmpdir(), 'markdown-viewer-desktop-'));
const vault = join(root, 'vault');
mkdirSync(join(vault, 'docs'), { recursive: true });
writeFileSync(join(vault, 'README.md'), '# Home\n\n[[회의록 2026]] and [guide](docs/guide.md)\n\n[web](https://example.com/)\n');
// This name once ended the app: the extension was cut in the middle of a character.
writeFileSync(join(vault, '회의록 2026.md'), '# 회의\n\n[[README]]\n');
writeFileSync(join(vault, 'docs', 'guide.md'), '# Guide\n\n![dot](../dot.svg)\n\n[home](../README.md)\n\n```mermaid\nflowchart LR\n  A --> B\n```\n');
writeFileSync(join(vault, 'dot.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><circle cx="20" cy="20" r="18"/></svg>');

// The debugging port is built into the test app. WebView2 ignores the environment variable
// for it in an elevated process, which is what CI runs.
const { app: { windows: [window] } } = JSON.parse(readFileSync('tests/desktop.conf.json', 'utf8'));
const port = Number(/--remote-debugging-port=(\d+)/.exec(window.additionalBrowserArgs)[1]);
await new Promise((done, fail) => {
  const server = createServer().once('error', () => fail(new Error(`Port ${port} is in use. Is the test app still open?`)));
  server.listen(port, '127.0.0.1', () => server.close(done));
});
let child;
let stderr = '';
let exited;
function start(argument) {
  child = spawn(app, [argument], { stdio: ['ignore', 'ignore', 'pipe'] });
  child.stderr.on('data', (data) => { stderr += data; });
  exited = new Promise((done) => child.once('exit', done));
}
start(vault);
// Where the app notes what is open.
const { identifier } = JSON.parse(readFileSync('tests/desktop.conf.json', 'utf8'));
const config = join(process.env.APPDATA, identifier);

async function connect() {
  const started = Date.now();
  const deadline = started + 60000;
  for (;;) {
    assert.equal(child.exitCode, null, `The app closed while starting.\n${stderr}`);
    try {
      const connected = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
      console.log(`Connected to the app after ${Date.now() - started} ms.`);
      return connected;
    } catch (error) {
      if (Date.now() > deadline) {
        console.error(execFileSync('powershell', ['-NoProfile', '-Command',
          "Get-CimInstance Win32_Process -Filter \"Name='msedgewebview2.exe' or Name='markdown-viewer.exe'\" | ForEach-Object { $_.Name + ' ' + $_.CommandLine }"], { encoding: 'utf8' }));
        throw error;
      }
      await new Promise((done) => setTimeout(done, 250));
    }
  }
}

let browser;
try {
  browser = await connect();
  const context = browser.contexts()[0];
  const page = context.pages()[0] || await context.waitForEvent('page');
  page.setDefaultTimeout(15000);
  await page.waitForURL(/tauri\.localhost/);

  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (/content security policy/i.test(message.text())) errors.push(message.text()); });

  // The folder opens, and both notes that link here are found.
  const heading = page.locator('#preview h1');
  const waitForNote = (title) => page.waitForFunction((text) => document.querySelector('#preview h1')?.textContent.trim() === text, title);
  await waitForNote('Home');
  await page.waitForFunction(() => document.body.innerText.includes('회의록 2026.md'));
  const backlinks = await page.evaluate(async (path) => {
    const { invoke } = window.__TAURI__.core;
    const listing = await invoke('list_markdown_files', { directory: path });
    return JSON.stringify(listing);
  }, vault);
  assert(backlinks.includes('회의록 2026.md') && backlinks.includes('guide.md'));

  // The guide for web visitors stays out of the app.
  assert.equal(await page.locator('#guide').evaluate((guide) => getComputedStyle(guide).display), 'none');

  // A wiki link to the note with the mixed name.
  await page.locator('#preview a', { hasText: '회의록 2026' }).click();
  await waitForNote('회의');
  await page.locator('#preview a', { hasText: 'README' }).click();
  await waitForNote('Home');

  // Web links are allowed, other schemes are not. The allowed one opens a browser, so only CI tries it.
  const openUrl = (url) => page.evaluate((target) => window.__TAURI__.opener.openUrl(target).then(() => 'opened', String), url);
  assert.match(await openUrl('file:///C:/Windows/win.ini'), /not allowed/i);
  if (process.env.CI) assert.equal(await openUrl('https://example.com/'), 'opened');

  // An image above the note, inside the opened folder.
  await page.locator('#preview a', { hasText: 'guide' }).click();
  await waitForNote('Guide');
  await page.waitForFunction(() => document.querySelector('#preview img')?.naturalWidth > 0);

  // A diagram keeps its styles: without them every shape is filled with black.
  if (await page.locator('#mermaidButton').getAttribute('aria-pressed') !== 'true') await page.locator('#mermaidButton').click();
  await page.locator('#preview iframe').waitFor();
  const frame = await (await page.locator('#preview iframe').elementHandle()).contentFrame();
  await frame.locator('svg .node rect').first().waitFor();
  const fill = await frame.locator('svg .node rect').first().evaluate((shape) => getComputedStyle(shape).fill);
  assert.notEqual(fill, 'rgb(0, 0, 0)', 'The diagram lost its styles.');

  assert.equal(await heading.textContent(), 'Guide');
  assert.deepEqual(errors, []);
  assert.equal(child.exitCode, null, `The app closed during the test.\n${stderr}`);

  // After an update, the new version shows the same note and folder. The app was started with only the folder.
  const note = join(config, 'open', `${child.pid}.json`);
  const guide = () => { try { return JSON.parse(readFileSync(note, 'utf8')); } catch { return {}; } };
  for (let tries = 0; tries < 50 && !guide().document?.endsWith('guide.md'); tries++) await new Promise((done) => setTimeout(done, 100));
  const shown = guide();
  assert(shown.document?.endsWith('guide.md') && shown.folder?.endsWith('vault'), JSON.stringify(shown));
  await browser.close();
  child.kill();
  await exited;
  assert(!existsSync(note), 'The note of a closed window stayed.');
  writeFileSync(join(config, 'reopen.json'), JSON.stringify([shown]));
  start('--reopen');
  browser = await connect();
  const again = browser.contexts()[0].pages()[0] || await browser.contexts()[0].waitForEvent('page');
  await again.waitForFunction(() => document.querySelector('#preview h1')?.textContent.trim() === 'Guide');
  await again.waitForFunction(() => document.body.innerText.includes('회의록 2026.md'));
  assert(!existsSync(join(config, 'reopen.json')), 'The list would be opened again.');
  console.log('Desktop app test passed.');
} finally {
  await browser?.close().catch(() => {});
  child.kill();
  await exited;
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
