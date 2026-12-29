import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { strict as assert } from 'node:assert';

const sandbox = {};
runInContext(readFileSync(new URL('../docs/note-model.js', import.meta.url), 'utf8'), createContext(sandbox), {
  filename: 'note-model.js'
});
const { NoteModel } = sandbox;
const fixtures = JSON.parse(readFileSync(new URL('./fixtures/note-model.json', import.meta.url), 'utf8'));
// Values created in the vm keep that realm's prototypes. Copy them out before deepEqual.
const outside = (values) => Array.from(values);

for (const note of fixtures.notes) {
  const meta = NoteModel.noteMeta(note.text);
  const preview = NoteModel.previewDocument(note.text);
  assert.equal(meta.title, note.title, note.name);
  assert.deepEqual(outside(meta.tags), note.tags, note.name);
  assert.deepEqual(outside(meta.aliases), note.aliases || [], note.name);
  assert.equal(preview.title, note.previewTitle, note.name);
  assert.deepEqual(outside(preview.tags), note.tags, note.name);
  assert.equal(preview.body, note.body, note.name);
}

for (const wiki of fixtures.wiki) {
  const match = NoteModel.matchLibraryFile(wiki.files, wiki.target, wiki.from);
  assert.equal(match.file ? match.file.relative : null, wiki.resolved, wiki.name);
  if (Object.hasOwn(wiki, 'ambiguous')) assert.equal(match.ambiguous, wiki.ambiguous, wiki.name);
}

for (const key of Object.keys(fixtures.limits)) {
  assert.equal(NoteModel.limits[key], fixtures.limits[key], key);
}
for (const item of fixtures.index) {
  assert.equal(NoteModel.indexedLimit(item.budget, item.filesLeft), item.limit, item.name);
}
for (const item of fixtures.search) {
  const hits = Array.from(NoteModel.searchHits(item.text, item.query), (hit) => ({ line: Number(hit.line), snippet: String(hit.snippet) }));
  assert.deepEqual(hits, item.hits, item.name);
}

for (const links of fixtures.links) {
  const targets = NoteModel.noteLinks(links.text).map((link) => (link.path ? `path:${link.target}` : link.target));
  assert.deepEqual(outside(targets), links.targets, links.name);
}

for (const item of fixtures.paths) {
  assert.equal(NoteModel.resolveRelative(item.from, item.link), item.resolved, item.link);
}
const files = [{ name: 'a.md', relative: 'guide/a.md' }, { name: 'a.md', relative: 'a.md' }];
assert.equal(NoteModel.matchNoteLink(files, { target: '../A.md', path: true }, 'guide/b.md').file.relative, 'a.md');
assert.equal(NoteModel.matchNoteLink(files, { target: 'missing.md', path: true }, 'guide/b.md').file, null);

for (const [heading, slug] of [['A & B', 'a--b'], ['my_func()', 'my_func'], ['🚀 Start', '-start'], ['한글 제목', '한글-제목'], ['!', 'section']]) {
  assert.equal(NoteModel.slugify(heading), slug, heading);
}

assert.equal(NoteModel.noteExcerpt('# Title\n\nHello preview.\n\n## Later\n\nAfter the heading.\n', 'Later'), 'After the heading.');
assert.equal(NoteModel.noteExcerpt('# Title\n\nHello preview.\n', ''), 'Title Hello preview.');
const later = NoteModel.embedSection('# Title\n\nIntro\n\n## Later\n\nAfterwards.\n\n## Next\n\nMore.\n', 'Later');
assert.equal(later.text, '## Later\n\nAfterwards.\n');
assert.equal(later.missing, false);
assert.equal(later.truncated, false);
const slug = NoteModel.embedSection('# Hello World\n\nBody\n', 'hello-world');
assert.equal(slug.text, '# Hello World\n\nBody\n');
assert.equal(slug.missing, false);
const whole = NoteModel.embedSection('# Title\n\nIntro\n', '');
assert.equal(whole.text, '# Title\n\nIntro\n');
assert.equal(whole.truncated, false);
const missing = NoteModel.embedSection('# Title\n\n## Later\n\nHi\n', 'missing');
assert.equal(missing.text, '');
assert.equal(missing.missing, true);
const fenced = NoteModel.embedSection('## Setup\n\n```sh\n# install\n```\n\nDone.\n\n## Next\n', 'Setup');
assert.equal(fenced.text, '## Setup\n\n```sh\n# install\n```\n\nDone.\n');
const setext = NoteModel.embedSection('Title\n===\n\nIntro\n\nPart\n---\n\nText\n', 'part');
assert.equal(setext.text, 'Part\n---\n\nText\n');
assert.equal(NoteModel.embedSection('## A & B\n\nText\n', 'a--b').missing, false);
assert.equal(NoteModel.noteExcerpt('See [the guide](a.md) and [[note|that note]] in snake_case.\n', ''), 'See the guide and that note in snake_case.');
const longEmbed = Array.from({ length: 90 }, (_, index) => `line ${index}`).join('\n');
const cappedEmbed = NoteModel.embedSection(longEmbed, '');
assert.equal(cappedEmbed.truncated, true);
assert.equal(cappedEmbed.text.endsWith('\n…'), true);
assert.equal(cappedEmbed.text.split('\n').length, 81);

console.log(`Note model fixtures passed (${fixtures.notes.length} notes, ${fixtures.wiki.length} wiki targets, ${fixtures.links.length} link scans).`);
