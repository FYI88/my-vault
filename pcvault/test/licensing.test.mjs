import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('the packaged app carries its license, notices and policies', () => {
  const { extraResources } = JSON.parse(read('package.json')).build;
  assert.deepEqual(extraResources.map((r) => r.from).sort(), ['../DISCLAIMER.md', '../LICENSE', '../PRIVACY.md', '../THIRD_PARTY_NOTICES.md']);
  for (const { from } of extraResources) assert.ok(read(from).length > 200, from);
});

test('the spellchecker, which can fetch dictionaries online, stays off', () => {
  assert.match(read('main.js'), /spellcheck: false/);
});
