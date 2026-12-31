import assert from 'node:assert/strict';
import test from 'node:test';
import { journalTags, openTasks } from '../src/journal.mjs';

const year = (y, days) => ({ year: y, days: Object.fromEntries(Object.entries(days).map(([k, text]) => [k, { text }])) });

test('tags are counted once per day across years, and are not found inside links or headings', () => {
  const tags = journalTags([
    year(2025, { '2025-01-01': '#Travel and #travel again, #été' }),
    year(2026, { '2026-01-01': '#travel https://a.test/#section word#nope\n# Heading #1' }),
  ]);
  assert.deepEqual(tags, [['travel', 2], ['été', 1]]);
});

test('open to-dos come newest first with the exact source line', () => {
  const tasks = openTasks([year(2026, {
    '2026-01-01': 'x\n- [ ] call mum',
    '2026-02-01': '[ ] first\n[x] done\n  [ ] second\n[ ]',
  })]);
  assert.deepEqual(tasks.map((t) => [t.key, t.line, t.text]), [
    ['2026-02-01', 0, 'first'], ['2026-02-01', 2, 'second'], ['2026-01-01', 1, 'call mum'],
  ]);
  assert.equal(tasks[2].source, '- [ ] call mum');
});

test('empty and mood-only days are harmless', () => {
  const blob = { year: 2026, days: { '2026-01-01': { mood: 'sunny' }, '2026-01-02': null } };
  assert.deepEqual(journalTags([blob]), []);
  assert.deepEqual(openTasks([blob]), []);
});
