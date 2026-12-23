import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

const sample = `# Hello world

A [link](https://example.com) and **bold** text.

## Details

## Details

> [!NOTE]
> Remember this

| A | B |
|---|---|
| 1 | 2 |

- [x] Complete
- [ ] Next

\`\`\`js
function greet() {
  return "hi";
}
\`\`\`

<script>window.hacked=true</script>`;

const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  await page.addInitScript(() => {
    localStorage.removeItem('markdown-viewer-theme');
    localStorage.removeItem('markdown-viewer-font-size');
    localStorage.removeItem('markdown-viewer-measure');
    localStorage.removeItem('markdown-viewer-recent');
    localStorage.removeItem('markdown-viewer-scrolls');
    localStorage.removeItem('markdown-viewer-folder');
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(pathToFileURL(resolve('docs/index.html')).href);
  const folderAvailable = await page.evaluate(() => typeof window.showDirectoryPicker === 'function');
  assert.equal(await page.locator('#folderButton').isHidden(), !folderAvailable);
  assert.equal(await page.locator('#welcomeFolderButton').isHidden(), !folderAvailable);
  await page.locator('#fileInput').setInputFiles({
    name: 'example.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(sample)
  });
  await page.locator('#preview h1').waitFor();
  assert.equal(await page.locator('#preview h1').textContent(), 'Hello world');
  assert.match(await page.locator('#documentFooter').innerText(), /characters/);
  assert.equal(await page.locator('#mermaidButton').getAttribute('aria-pressed'), 'false');
  assert.equal(await page.locator('#preview h1').getAttribute('id'), 'hello-world');
  assert.equal(await page.locator('#outlineList a').count(), 3);
  assert.equal(await page.locator('#preview h2').nth(1).getAttribute('id'), 'details-1');
  assert.equal(await page.locator('#preview table').count(), 1);
  assert.equal(await page.locator('#preview input[type=checkbox]').count(), 2);
  assert.equal(await page.locator('#preview .hljs-keyword').count() > 0, true);
  assert.equal(await page.locator('#preview .code-copy').textContent(), 'Copy');
  assert.equal(await page.locator('#preview .alert-title').textContent(), 'Note');
  assert.equal(await page.evaluate(() => window.hacked), undefined);
  assert.equal(await page.locator('#preview script').count(), 0);
  assert.equal(await page.locator('#backButton').isDisabled(), true);
  await page.locator('#languageSelect').selectOption('ko');
  assert.equal(await page.locator('#openButton').textContent(), '파일 열기');
  assert.equal(await page.locator('#preview .alert-title').textContent(), '참고');
  await page.locator('#searchInput').fill('bold');
  await page.waitForTimeout(200);
  assert.equal(await page.locator('#searchCount').textContent(), '1/1');
  await page.locator('#fontLargerButton').click();
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--reading-size').trim()), '18px');
  await page.locator('#widthButton').click();
  assert.equal(await page.locator('html').getAttribute('data-measure'), 'wide');
  assert.equal(readFileSync('docs/style.css', 'utf8').includes('@media print'), true);
  assert.equal(await page.locator('link[href="./style.css"]').count(), 1);
  mkdirSync('.test-artifacts', { recursive: true });
  await page.screenshot({ path: '.test-artifacts/viewer-preview.png', fullPage: true });
  await page.locator('#focusButton').click();
  assert.equal(await page.locator('.topbar').isHidden(), true);
  assert.equal(await page.locator('#toolbar').isHidden(), true);
  assert.equal(await page.locator('#focusExit').isVisible(), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.topbar').isHidden(), false);
  assert.equal(await page.locator('#focusExit').isHidden(), true);
  await page.evaluate(() => {
    const preview = document.querySelector('#preview');
    for (const alt of ['Diagram', 'Second']) {
      const img = document.createElement('img');
      img.alt = alt;
      img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
      img.style.display = 'block';
      img.style.width = '80px';
      img.style.height = '40px';
      preview.append(img);
    }
  });
  await page.locator('#preview img[alt="Diagram"]').click();
  await page.locator('#lightbox:not([hidden])').waitFor();
  assert.equal(await page.locator('#lightboxImage').getAttribute('alt'), 'Diagram');
  assert.equal(await page.locator('#lightboxNext').isVisible(), true);
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('#lightboxImage').getAttribute('alt'), 'Second');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#lightbox').isHidden(), true);
  await page.locator('#sourceButton').click();
  assert.equal(await page.locator('#source').isVisible(), true);
  await page.locator('#themeButton').click();
  assert.equal(await page.evaluate(() => localStorage.getItem('markdown-viewer-theme')), 'light');
  await page.locator('#themeButton').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  assert.equal(await page.locator('#themeButton').getAttribute('aria-label'), '시스템 테마로 전환');
  await page.screenshot({ path: '.test-artifacts/viewer-smoke.png', fullPage: true });
  await page.locator('#themeButton').click();
  assert.equal(await page.evaluate(() => localStorage.getItem('markdown-viewer-theme')), null);
  await page.locator('#previewButton').click();
  await page.locator('#fileInput').setInputFiles({
    name: 'second.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('# Second file\n')
  });
  await page.locator('#preview h1', { hasText: 'Second file' }).waitFor();
  assert.equal(await page.locator('#backButton').isDisabled(), false);
  await page.locator('#backButton').click();
  await page.locator('#preview h1', { hasText: 'Hello world' }).waitFor();
  await page.locator('#forwardButton').click();
  await page.locator('#preview h1', { hasText: 'Second file' }).waitFor();
  await page.locator('#fileInput').setInputFiles({
    name: 'hangul.md',
    mimeType: 'text/markdown',
    buffer: Buffer.concat([Buffer.from('# '), Buffer.from('bec8b3e7', 'hex'), Buffer.from('\n')])
  });
  await page.locator('#preview h1', { hasText: '안녕' }).waitFor();
  const notes = `---
title: Front title
---

See the note[^1] and [[Other note]].

![[photo.png|Diagram]]

\`\`\`
[^1]: inside code
![[secret.png]]
\`\`\`

[^1]: The footnote text.
`;
  await page.locator('#fileInput').setInputFiles({
    name: 'notes.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(notes)
  });
  await page.locator('#preview h1', { hasText: 'Front title' }).waitFor();
  assert.equal(await page.locator('#preview h1').getAttribute('id'), 'front-title');
  assert.equal(await page.title(), 'Front title — Markdown Viewer');
  assert.equal(await page.locator('#outlineList a').first().textContent(), 'Front title');
  assert.equal((await page.locator('#preview .footnote-ref').textContent()).trim(), '1');
  assert.equal(await page.locator('#preview .footnotes li').count(), 1);
  assert.match(await page.locator('#preview .footnotes').innerText(), /The footnote text/);
  assert.equal(await page.locator('#preview .footnotes .footnote-back').getAttribute('aria-label'), '본문으로 돌아가기');
  assert.equal(await page.locator('#preview a.wiki-link').count(), 1);
  assert.equal(await page.locator('#preview a.wiki-link').getAttribute('data-wiki'), 'Other note');
  assert.equal(await page.locator('#preview a.wiki-missing').count(), 0);
  await page.waitForFunction(() => {
    const preview = document.querySelector('#preview');
    const image = preview.querySelector('img[data-local-src="photo.png"]');
    const shown = image ? image.alt === 'Diagram' : preview.textContent.includes('Diagram');
    const leaked = preview.querySelector('img[data-local-src="secret.png"], a[data-wiki="secret.png"]');
    return shown && !leaked;
  });
  assert.equal(await page.locator('#backlinksPanel').isHidden(), true);
  assert.match(await page.locator('#preview .code-block').innerText(), /inside code/);
  const outsideNotes = await page.locator('#preview').evaluate((element) => {
    const clone = element.cloneNode(true);
    clone.querySelector('.footnotes')?.remove();
    clone.querySelector('.code-block')?.remove();
    return clone.textContent;
  });
  assert.equal(outsideNotes.includes('The footnote text'), false);
  assert.equal(outsideNotes.includes('title: Front title'), false);
  await page.locator('#preview .footnote-ref a').click();
  await page.locator('#footnotePop:not([hidden])').waitFor();
  assert.match(await page.locator('#footnotePop').innerText(), /The footnote text/);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#footnotePop').isHidden(), true);
  await page.locator('#sourceButton').click();
  assert.match(await page.locator('#sourceText').textContent(), /title: Front title/);
  assert.match(await page.locator('#sourceText').textContent(), /\[\^1\]: The footnote text/);
  const marked = [
    '# Marks',
    '',
    'Keep ==this phrase== visible.',
    '',
    '%%hidden remark%%',
    '',
    '%%',
    'block note',
    '%%',
    '',
    '`%%stay%%`',
    '',
    '```',
    '%%stay block%%',
    '```',
    ''
  ].join('\n');
  await page.locator('#previewButton').click();
  await page.locator('#fileInput').setInputFiles({
    name: 'marks.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(marked)
  });
  await page.locator('#preview h1', { hasText: 'Marks' }).waitFor();
  assert.equal(await page.locator('#preview .note-highlight').textContent(), 'this phrase');
  const markedText = await page.locator('#preview').innerText();
  assert.equal(markedText.includes('hidden remark'), false);
  assert.equal(markedText.includes('block note'), false);
  assert.match(await page.locator('#preview :not(pre) > code').innerText(), /%%stay%%/);
  assert.match(await page.locator('#preview pre').innerText(), /%%stay block%%/);
  await page.locator('#searchInput').fill('phrase');
  await page.waitForTimeout(200);
  assert.equal(await page.locator('#searchCount').textContent(), '1/1');
  await page.locator('#searchInput').fill('');
  await page.locator('#sourceButton').click();
  assert.match(await page.locator('#sourceText').textContent(), /hidden remark/);
  assert.match(await page.locator('#sourceText').textContent(), /block note/);
  const outlineParts = ['# Start', ''];
  for (let index = 0; index < 40; index += 1) outlineParts.push(`## Part ${index}`, '', 'Words.', '');
  outlineParts.push('## End', '', 'Done.', '');
  for (let index = 0; index < 40; index += 1) outlineParts.push('A spacer paragraph so the last heading can reach the top.');
  await page.locator('#previewButton').click();
  await page.locator('#fileInput').setInputFiles({
    name: 'outline.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(outlineParts.join('\n'))
  });
  await page.locator('#preview h2', { hasText: 'End' }).waitFor();
  // Opening a note restores its scroll on the next frame. Keep End at the top
  // until that restore has finished and the outline has brought the link into view.
  await page.waitForFunction(() => {
    const scroller = document.querySelector('#documentScroller');
    const heading = [...document.querySelectorAll('#preview h2')].find((item) => item.textContent === 'End');
    if (!scroller || !heading) return false;
    scroller.style.scrollBehavior = 'auto';
    const top = heading.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
    if (Math.abs(scroller.scrollTop - top) > 2) scroller.scrollTop = top;
    const link = [...document.querySelectorAll('#outlineList a')].find((item) => item.textContent === 'End');
    if (!link?.classList.contains('active')) return false;
    const panel = document.querySelector('#outlinePanel').getBoundingClientRect();
    const rect = link.getBoundingClientRect();
    return rect.top >= panel.top - 2 && rect.bottom <= panel.bottom + 2;
  });
  const listed = `---
title: "Listed plan"
tags:
  - alpha
  - beta
---

Body text.
`;
  await page.locator('#previewButton').click();
  await page.locator('#fileInput').setInputFiles({
    name: 'listed.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(listed)
  });
  await page.locator('#preview h1', { hasText: 'Listed plan' }).waitFor();
  const listedText = await page.locator('#preview').innerText();
  assert.equal(listedText.includes('title:'), false);
  assert.equal(listedText.includes('alpha'), false);
  assert.match(listedText, /Body text/);
  const math = [
    '# Math',
    '',
    'Inline $E=mc^2$ and a price of $5 and $10.',
    '',
    '$$',
    'a^2+b^2=c^2',
    '$$',
    '',
    '\\(x+y\\)',
    '',
    '\\[',
    'y=x',
    '\\]',
    '',
    '$<script>window.hacked=true</script>$',
    '',
    '```',
    '$E=mc^2$',
    '```',
    ''
  ].join('\n');
  await page.locator('#fileInput').setInputFiles({
    name: 'math.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(math)
  });
  await page.locator('#preview h1', { hasText: 'Math' }).waitFor();
  await page.locator('#preview .math-display .katex').first().waitFor();
  assert.equal(await page.locator('#preview .math-inline .katex').count(), 3);
  assert.equal(await page.locator('#preview .math-display .katex').count(), 2);
  assert.match(await page.locator('#preview').innerText(), /\$5 and \$10/);
  assert.match(await page.locator('#preview pre').innerText(), /\$E=mc\^2\$/);
  assert.equal(await page.locator('#preview pre .katex').count(), 0);
  assert.equal(await page.locator('#preview script').count(), 0);
  assert.equal(await page.evaluate(() => window.hacked), undefined);
  await page.locator('#searchInput').fill('mc');
  await page.waitForTimeout(200);
  assert.equal(await page.locator('#preview .katex mark').count(), 0);
  assert.equal(await page.locator('#preview pre mark').count(), 1);
  assert.equal(await page.locator('#searchCount').textContent(), '1/1');
  await page.locator('#sourceButton').click();
  await page.locator('#searchInput').fill('mc');
  await page.waitForTimeout(200);
  assert.equal(await page.locator('#searchCount').textContent(), '1/2');
  await page.locator('#previewButton').click();
  const jump = [
    '# Top',
    '',
    '[Words](<#Later section>)',
    '',
    '[[#Later section]]',
    '',
    ...Array.from({ length: 40 }, () => 'filler line\n'),
    '',
    '## Later section',
    '',
    'Landed here.',
    '',
    ...Array.from({ length: 30 }, () => 'after the heading\n')
  ].join('\n');
  await page.locator('#fileInput').setInputFiles({
    name: 'jump.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(jump)
  });
  await page.locator('#preview h1', { hasText: 'Top' }).waitFor();
  await page.waitForFunction(() => document.querySelector('#documentScroller').scrollTop < 2);
  const headingGap = () => page.evaluate(() => {
    const heading = document.querySelector('#preview h2');
    const scroller = document.querySelector('#documentScroller');
    return heading.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
  });
  const headingSettled = () => page.waitForFunction(() => {
    const heading = document.querySelector('#preview h2');
    const scroller = document.querySelector('#documentScroller');
    const gap = heading.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    return gap > 20 && gap < 45;
  });
  assert.equal((await headingGap()) > 400, true);
  await page.locator('#preview a', { hasText: /^Words$/ }).click();
  await headingSettled();
  await page.evaluate(() => {
    const scroller = document.querySelector('#documentScroller');
    scroller.style.scrollBehavior = 'auto';
    scroller.scrollTop = 0;
  });
  assert.equal((await headingGap()) > 400, true);
  await page.locator('#preview a.wiki-link').click();
  await headingSettled();
  assert.deepEqual(errors, []);

  const systemPage = await browser.newPage({ viewport: { width: 1280, height: 850 }, colorScheme: 'dark' });
  await systemPage.addInitScript(() => localStorage.removeItem('markdown-viewer-theme'));
  await systemPage.goto(pathToFileURL(resolve('docs/index.html')).href);
  assert.equal(await systemPage.locator('html').getAttribute('data-theme'), 'dark');
  await systemPage.close();

  const updatePage = await browser.newPage();
  await updatePage.addInitScript(() => {
    localStorage.removeItem('markdown-viewer-folder');
    window.updateCalls = [];
    window.__TAURI__ = {
      core: {
        invoke: async (command) => {
          window.updateCalls.push(command);
          if (command === 'startup_open') return null;
          if (command === 'prepare_update') return '0.1.2';
          if (command === 'install_update') return null;
          throw new Error(`Unexpected command: ${command}`);
        }
      }
    };
  });
  await updatePage.goto(pathToFileURL(resolve('docs/index.html')).href);
  await updatePage.locator('#updateInstallButton:visible').waitFor();
  assert.equal(await updatePage.locator('#updateMessage').textContent(), 'Version 0.1.2 is ready to install.');
  await updatePage.screenshot({ path: '.test-artifacts/update-preview.png', fullPage: true });
  await updatePage.locator('#languageSelect').selectOption('ko');
  assert.equal(await updatePage.locator('#updateMessage').textContent(), '버전 0.1.2 업데이트를 설치할 수 있습니다.');
  await updatePage.locator('#updateInstallButton').click();
  assert.deepEqual(await updatePage.evaluate(() => window.updateCalls), ['startup_open', 'prepare_update', 'install_update']);
  assert.equal(await updatePage.locator('#updateMessage').textContent(), '업데이트를 설치하는 중…');

  const tagPage = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  await tagPage.addInitScript(() => {
    localStorage.removeItem('markdown-viewer-theme');
    localStorage.removeItem('markdown-viewer-font-size');
    localStorage.removeItem('markdown-viewer-measure');
    localStorage.removeItem('markdown-viewer-recent');
    localStorage.removeItem('markdown-viewer-scrolls');
    localStorage.removeItem('markdown-viewer-folder');
    window.__TAURI__ = {
      core: {
        invoke: async (command, args) => {
          if (command === 'startup_open') {
            return {
              kind: 'directory',
              library: {
                root: 'C:\\notes',
                truncated: false,
                files: [
                  { name: 'readme.md', path: 'C:\\notes\\readme.md', relative: 'readme.md', title: 'Welcome', tags: ['work', 'home'] },
                  { name: 'plan.md', path: 'C:\\notes\\plan.md', relative: 'plan.md', title: 'Plan', tags: ['work'] },
                  { name: 'house.md', path: 'C:\\notes\\house.md', relative: 'house.md', title: 'House', tags: ['home'] },
                  { name: 'search.md', path: 'C:\\notes\\search.md', relative: 'search.md', title: '검색', tags: [], aliases: ['찾기'] },
                  { name: 'deep.md', path: 'C:\\notes\\notes\\deep.md', relative: 'notes/deep.md', title: 'Deep', tags: [] },
                  { name: 'leaf.md', path: 'C:\\notes\\notes\\sub\\leaf.md', relative: 'notes/sub/leaf.md', title: 'Leaf', tags: [] }
                ]
              },
              document: {
                name: 'readme.md',
                path: 'C:\\notes\\readme.md',
                text: '---\ntitle: Welcome\ntags: [work, home]\n---\n\n# Welcome\n\nSee [[Plan#Later]] and [[찾기]].\n\n![[Plan#Later]]\n'
              }
            };
          }
          if (command === 'prepare_update') return null;
          if (command === 'backlinks') {
            return [{ path: 'C:\\notes\\plan.md', relative: 'plan.md', line: 2, snippet: 'See [[readme]]' }];
          }
          if (command === 'read_note_prefix') {
            return '# Plan\n\nThe plan starts here.\n\n## Later\n\nAfterwards.\n';
          }
          if (command === 'note_stamp') {
            window.stampCounts = window.stampCounts || {};
            const path = String(args?.path || '');
            window.stampCounts[path] = (window.stampCounts[path] || 0) + 1;
            const changed = Boolean(window.noteChanged) && path.endsWith('search.md') && window.stampCounts[path] >= 2;
            return changed ? { modified_ms: 2, len: 64 } : { modified_ms: 1, len: 32 };
          }
          if (command === 'read_document') {
            const name = String(args?.path || '').split('\\').pop();
            if (name === 'plan.md') {
              return { name, path: args.path, text: '# Plan\n\nThe plan starts here.\n\n## Later\n\nAfterwards.\n' };
            }
            if (name === 'search.md') {
              const extra = window.noteChanged ? '\n\nUpdated from disk.\n' : '';
              return { name, path: args.path, text: `---\naliases: [찾기]\n---\n# 검색\n${extra}` };
            }
            const titles = { 'readme.md': 'Welcome', 'house.md': 'House' };
            return { name, path: args.path, text: `# ${titles[name] || name}\n` };
          }
          throw new Error(`Unexpected command: ${command}`);
        }
      }
    };
  });
  const tagErrors = [];
  tagPage.on('pageerror', (error) => tagErrors.push(error.message));
  await tagPage.goto(pathToFileURL(resolve('docs/index.html')).href);
  await tagPage.locator('#tagList .tag-chip').first().waitFor();
  assert.deepEqual(await tagPage.locator('#tagList .tag-chip').allTextContents(), ['home', 'work']);
  const visibleNames = () => tagPage.locator('#fileList .file-link:visible').evaluateAll((buttons) => buttons.map((button) => button.dataset.name));
  assert.deepEqual(await visibleNames(), ['readme.md', 'plan.md', 'house.md', 'search.md', 'deep.md', 'leaf.md']);
  await tagPage.locator('#tagList .tag-chip', { hasText: /^work$/ }).click();
  assert.equal(await tagPage.locator('#tagList .tag-chip', { hasText: /^work$/ }).getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await visibleNames(), ['readme.md', 'plan.md']);
  await tagPage.locator('#fileFilter').fill('plan');
  assert.deepEqual(await visibleNames(), ['plan.md']);
  await tagPage.locator('#fileFilter').fill('');
  await tagPage.locator('#tagList .tag-chip', { hasText: /^work$/ }).click();
  assert.deepEqual(await visibleNames(), ['readme.md', 'plan.md', 'house.md', 'search.md', 'deep.md', 'leaf.md']);
  await tagPage.locator('#fileFilter').fill('home');
  assert.deepEqual(await visibleNames(), ['readme.md', 'house.md']);
  await tagPage.locator('#fileFilter').fill('');
  assert.deepEqual(await tagPage.locator('#documentFooter .tag-chip').allTextContents(), ['work', 'home']);
  await tagPage.locator('#documentFooter .tag-chip', { hasText: /^home$/ }).click();
  assert.equal(await tagPage.locator('#tagList .tag-chip', { hasText: /^home$/ }).getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await visibleNames(), ['readme.md', 'house.md']);
  await tagPage.locator('#documentFooter .tag-chip', { hasText: /^home$/ }).click();
  assert.deepEqual(await visibleNames(), ['readme.md', 'plan.md', 'house.md', 'search.md', 'deep.md', 'leaf.md']);
  assert.equal(await tagPage.locator('#outgoingPanel .outline-heading').textContent(), 'Links');
  assert.deepEqual(await tagPage.locator('#outgoingList .file-title').allTextContents(), ['Plan', '검색']);
  await tagPage.locator('.note-embed[data-ready] h2', { hasText: 'Later' }).waitFor();
  assert.match(await tagPage.locator('.note-embed').innerText(), /Afterwards/);
  assert.equal(await tagPage.locator('#outlineList a', { hasText: /^Later$/ }).count(), 0);
  await tagPage.locator('#fileFilter').fill('찾기');
  assert.deepEqual(await visibleNames(), ['search.md']);
  await tagPage.locator('#fileFilter').fill('');
  await tagPage.locator('#preview a.wiki-link', { hasText: 'Plan' }).first().hover();
  await tagPage.locator('#peekTitle', { hasText: 'Plan' }).waitFor();
  assert.match(await tagPage.locator('#peekExcerpt').textContent(), /Afterwards/);
  assert.equal(await tagPage.locator('#peekPath').textContent(), 'plan.md');
  await tagPage.locator('#peekOpen').click();
  await tagPage.locator('#preview h1', { hasText: 'Plan' }).waitFor();
  await tagPage.locator('#preview h2', { hasText: 'Later' }).waitFor();
  assert.equal(await tagPage.locator('#outgoingPanel').isHidden(), true);
  await tagPage.locator('#fileFilter').fill('ㄱㅅ');
  assert.deepEqual(await visibleNames(), ['search.md']);
  await tagPage.locator('#fileFilter').fill('');
  await tagPage.locator('#quickSwitchButton').click();
  await tagPage.locator('#quickSwitch').waitFor();
  await tagPage.locator('#quickSwitchInput').fill('ㄱㅅ');
  assert.equal(await tagPage.locator('.quick-option').count(), 1);
  assert.equal(await tagPage.locator('.quick-label').textContent(), '검색');
  await tagPage.locator('#quickSwitchInput').press('Enter');
  await tagPage.locator('#preview h1', { hasText: '검색' }).waitFor();
  assert.equal(await tagPage.locator('#quickSwitch').isHidden(), true);
  await tagPage.keyboard.press('Control+k');
  await tagPage.locator('#quickSwitchInput').waitFor();
  await tagPage.locator('#quickSwitchInput').fill('찾기');
  assert.equal(await tagPage.locator('.quick-option').count(), 1);
  assert.equal(await tagPage.locator('.quick-label').textContent(), '검색');
  await tagPage.keyboard.press('Escape');
  assert.equal(await tagPage.locator('#quickSwitch').isHidden(), true);
  await tagPage.locator('#searchInput').fill('검색');
  await tagPage.evaluate(() => { window.noteChanged = true; });
  await tagPage.locator('#preview', { hasText: 'Updated from disk.' }).waitFor({ timeout: 5000 });
  assert.equal(await tagPage.locator('#searchInput').inputValue(), '검색');
  await tagPage.locator('#searchInput').fill('');
  assert.equal(await tagPage.locator('#tagList').getAttribute('aria-label'), 'Filter by tag');
  const notesFolder = tagPage.locator('#fileList .folder-link', { hasText: /^notes$/ });
  const subFolder = tagPage.locator('#fileList .folder-link', { hasText: /^sub$/ });
  assert.equal(await notesFolder.locator('.folder-name').textContent(), 'notes');
  assert.equal(await subFolder.locator('.folder-name').textContent(), 'sub');
  await notesFolder.click();
  assert.equal(await notesFolder.getAttribute('aria-expanded'), 'false');
  assert.equal(await tagPage.locator('#fileList .file-link[data-name="deep.md"]').isHidden(), true);
  assert.equal(await tagPage.locator('#fileList .file-link[data-name="leaf.md"]').isHidden(), true);
  assert.equal(await subFolder.isHidden(), true);
  await notesFolder.click();
  assert.equal(await tagPage.locator('#fileList .file-link[data-name="deep.md"]').isHidden(), false);
  await subFolder.click();
  assert.equal(await tagPage.locator('#fileList .file-link[data-name="leaf.md"]').isHidden(), true);
  assert.equal(await tagPage.locator('#fileList .file-link[data-name="deep.md"]').isHidden(), false);
  await tagPage.locator('#fileFilter').fill('leaf');
  assert.equal(await tagPage.locator('#fileList .file-link[data-name="leaf.md"]').isHidden(), false);
  assert.equal(await subFolder.isHidden(), false);
  await tagPage.locator('#fileFilter').fill('');
  assert.equal(await tagPage.locator('#fileList .file-link[data-name="leaf.md"]').isHidden(), true);
  await subFolder.click();
  assert.equal(await tagPage.locator('#fileList .file-link[data-name="leaf.md"]').isHidden(), false);
  await tagPage.locator('#backlinkList .file-title').waitFor();
  assert.equal(await tagPage.locator('#backlinkList .file-title').textContent(), 'Plan');
  assert.equal(await tagPage.locator('#backlinkList .file-path').textContent(), 'plan.md');
  assert.equal(await tagPage.locator('#backlinkList .file-link').getAttribute('title'), 'See [[readme]]');
  await tagPage.locator('#outlineButton').click();
  assert.equal(await tagPage.locator('#sidebar').isHidden(), true);
  await tagPage.keyboard.press('Control+p');
  assert.equal(await tagPage.locator('#sidebar').isHidden(), false);
  assert.equal(await tagPage.evaluate(() => document.activeElement && document.activeElement.id), 'fileFilter');
  await tagPage.keyboard.press('ArrowDown');
  assert.equal(await tagPage.evaluate(() => document.activeElement && document.activeElement.dataset.name), 'readme.md');
  await tagPage.keyboard.press('ArrowUp');
  assert.equal(await tagPage.evaluate(() => document.activeElement && document.activeElement.id), 'fileFilter');
  await tagPage.locator('#fileFilter').fill('plan');
  await tagPage.keyboard.press('ArrowDown');
  assert.equal(await tagPage.evaluate(() => document.activeElement && document.activeElement.dataset.name), 'plan.md');
  await tagPage.locator('#fileFilter').fill('');
  await tagPage.locator('#languageSelect').selectOption('ko');
  assert.equal(await tagPage.locator('#tagList').getAttribute('aria-label'), '태그로 거르기');
  assert.equal(await tagPage.locator('#outgoingPanel .outline-heading').textContent(), '연결한 노트');
  assert.deepEqual(tagErrors, []);
  await tagPage.close();

  const linkPage = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  await linkPage.addInitScript(() => {
    localStorage.removeItem('markdown-viewer-folder');
    localStorage.removeItem('markdown-viewer-recent');
    localStorage.removeItem('markdown-viewer-scrolls');
    window.linked = [];
    window.__TAURI__ = {
      core: {
        invoke: async (command, args) => {
          if (command === 'startup_open') {
            return {
              kind: 'file',
              document: {
                name: 'start.md',
                path: 'C:\\notes\\start.md',
                text: '# Start\n\n[Other](other.md#Target)\n'
              }
            };
          }
          if (command === 'prepare_update') return null;
          if (command === 'note_stamp') return { modified_ms: 1, len: 1 };
          if (command === 'list_markdown_files') return { root: 'C:\\notes', truncated: false, files: [] };
          if (command === 'backlinks') return [];
          if (command === 'read_linked_document') {
            window.linked.push(args);
            return {
              name: 'other.md',
              path: 'C:\\notes\\other.md',
              text: ['# Other', '', ...Array.from({ length: 40 }, () => 'paragraph'), '', '## Target', '', 'Landed.', '', ...Array.from({ length: 30 }, () => 'after')].join('\n\n')
            };
          }
          throw new Error(`Unexpected command: ${command}`);
        }
      }
    };
  });
  const linkErrors = [];
  linkPage.on('pageerror', (error) => linkErrors.push(error.message));
  await linkPage.goto(pathToFileURL(resolve('docs/index.html')).href);
  await linkPage.locator('#preview a', { hasText: 'Other' }).waitFor();
  await linkPage.locator('#preview a', { hasText: 'Other' }).click();
  await linkPage.locator('#preview h2', { hasText: 'Target' }).waitFor();
  await linkPage.waitForFunction(() => {
    const heading = document.querySelector('#preview h2');
    const scroller = document.querySelector('#documentScroller');
    if (!heading || !scroller) return false;
    const gap = heading.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    return gap > 20 && gap < 45;
  });
  assert.deepEqual(await linkPage.evaluate(() => window.linked), [
    { documentPath: 'C:\\notes\\start.md', link: 'other.md' }
  ]);
  assert.deepEqual(linkErrors, []);
  await linkPage.close();

  const server = createServer((request, response) => {
    const url = new URL(request.url || '/', 'http://127.0.0.1');
    const relative = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    const filePath = resolve('docs', relative);
    if (!filePath.startsWith(resolve('docs'))) {
      response.writeHead(403);
      response.end();
      return;
    }
    try {
      const body = readFileSync(filePath);
      const type = filePath.endsWith('.js') ? 'text/javascript'
        : filePath.endsWith('.css') ? 'text/css'
        : filePath.endsWith('.html') ? 'text/html'
        : 'application/octet-stream';
      response.writeHead(200, { 'content-type': `${type}; charset=utf-8` });
      response.end(body);
    } catch {
      response.writeHead(404);
      response.end();
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address();
  const diagramPage = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  await diagramPage.addInitScript(() => {
    try { localStorage.setItem('markdown-viewer-mermaid', 'on'); } catch { /* Sandboxed diagram frames cannot use storage. */ }
  });
  const diagramErrors = [];
  diagramPage.on('pageerror', (error) => diagramErrors.push(error.message));
  await diagramPage.goto(`http://127.0.0.1:${port}/index.html`);
  await diagramPage.locator('#fileInput').setInputFiles({
    name: 'diagram.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('# Diagram\n\n```mermaid\nflowchart LR\n  Start["$$x^2$$"] --> Done\n```\n')
  });
  const frame = diagramPage.locator('iframe.mermaid-frame');
  await frame.waitFor();
  await frame.contentFrame().locator('svg').waitFor({ timeout: 20000 });
  assert.equal(await frame.contentFrame().locator('svg math').count(), 1);
  // Short labels keep compact nodes.
  const nodeWidth = await frame.contentFrame().locator('svg .node').last().evaluate((node) => node.getBBox().width);
  assert.ok(nodeWidth < 120, `Diagram node is ${nodeWidth}px wide`);
  // In the dark theme the frame must match the page, or its background turns white.
  await diagramPage.evaluate(() => localStorage.setItem('markdown-viewer-theme', 'dark'));
  await diagramPage.reload();
  await diagramPage.locator('#fileInput').setInputFiles({
    name: 'diagram.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('# Diagram\n\n```mermaid\nflowchart LR\n  Start --> Done\n```\n')
  });
  await frame.contentFrame().locator('svg').waitFor({ timeout: 20000 });
  assert.equal(await frame.contentFrame().locator('html').evaluate((html) => getComputedStyle(html).colorScheme), 'dark');
  assert.deepEqual(diagramErrors, []);
  await diagramPage.close();
  await new Promise((done) => server.close(done));
  console.log('Browser smoke test passed.');
} finally {
  await browser.close();
}
