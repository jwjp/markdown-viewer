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
  const resolved = NoteModel.findLibraryFile(wiki.files, wiki.target, wiki.from);
  assert.equal(resolved ? resolved.relative : null, wiki.resolved, wiki.name);
}

for (const links of fixtures.links) {
  const targets = NoteModel.wikiFileTargets(links.text).map((link) => link.target);
  assert.deepEqual(outside(targets), links.targets, links.name);
}

assert.equal(NoteModel.noteExcerpt('# Title\n\nHello preview.\n\n## Later\n\nAfter the heading.\n', 'Later'), 'After the heading.');
assert.equal(NoteModel.noteExcerpt('# Title\n\nHello preview.\n', ''), 'Title Hello preview.');
assert.equal(
  NoteModel.embedSection('# Title\n\nIntro\n\n## Later\n\nAfterwards.\n\n## Next\n\nMore.\n', 'Later'),
  '## Later\n\nAfterwards.\n'
);
assert.equal(NoteModel.embedSection('# Hello World\n\nBody\n', 'hello-world'), '# Hello World\n\nBody\n');
assert.equal(NoteModel.embedSection('# Title\n\nIntro\n', ''), '# Title\n\nIntro\n');
assert.equal(NoteModel.embedSection('# Title\n\n## Later\n\nHi\n', 'missing'), '');
const longEmbed = Array.from({ length: 90 }, (_, index) => `line ${index}`).join('\n');
const cappedEmbed = NoteModel.embedSection(longEmbed, '');
assert.equal(cappedEmbed.endsWith('\n…'), true);
assert.equal(cappedEmbed.split('\n').length, 81);

console.log(`Note model fixtures passed (${fixtures.notes.length} notes, ${fixtures.wiki.length} wiki targets, ${fixtures.links.length} link scans).`);
