import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withDefaults, visibleTags, nextColor, saveTag, removeTag, sessionRecord, PALETTE, DEFAULT_TAGS } from '../public_html/assets/focus-tags.js';

test('older saved focus data gains the default tags, an emptied list stays empty', () => {
  assert.equal(withDefaults({ history: [{ day: '2026-12-01', minutes: 25 }] }).tags.length, DEFAULT_TAGS.length);
  assert.equal(withDefaults({ tags: [] }).tags.length, 0);
  assert.deepEqual(withDefaults(null).history, []);
});
test('tags with unsafe colours or no name are dropped on load', () => {
  const data = withDefaults({ tags: [{ id: 'a', name: 'X', color: 'red;background:url(x)' }, { id: 'b', name: ' ', color: '#112233' }, { id: 'c', name: 'Ok', color: '#112233' }] });
  assert.deepEqual(data.tags.map(t => t.id), ['c']);
});
test('a session records its tag only when one is selected', () => {
  const data = withDefaults(null);
  assert.deepEqual(sessionRecord(data, '2026-12-08'), { day: '2026-12-08', minutes: 25 });
  data.activeTag = 'coding';
  assert.deepEqual(sessionRecord(data, '2026-12-08'), { day: '2026-12-08', minutes: 25, tag: 'coding' });
});
test('a session records when it ended so the Calendar can place it later', () => {
  const data = withDefaults(null);
  assert.deepEqual(sessionRecord(data, '2026-12-08', 1796734800000), { day: '2026-12-08', minutes: 25, at: 1796734800000 });
  assert.equal('at' in sessionRecord(data, '2026-12-08', undefined), false);
  assert.equal('at' in sessionRecord(data, '2026-12-08', NaN), false);
});
test('new tags get an unused colour and duplicate names are refused', () => {
  const data = withDefaults(null);
  assert.equal(saveTag(data, { name: 'Reading', color: nextColor(data) }), '');
  assert.equal(new Set(visibleTags(data).map(t => t.color)).size, visibleTags(data).length);
  assert.notEqual(saveTag(data, { name: 'reading', color: PALETTE[0] }), '');
  assert.notEqual(saveTag(data, { name: '  ', color: PALETTE[0] }), '');
});
test('removing a tag archives it when history uses it so old sessions keep their colour', () => {
  const data = withDefaults({ history: [{ day: 'd', minutes: 25, tag: 'study' }], activeTag: 'study' });
  removeTag(data, 'study');
  assert.equal(data.tags.find(t => t.id === 'study').archived, true);
  assert.equal(data.activeTag, null);
  removeTag(data, 'admin');
  assert.equal(data.tags.some(t => t.id === 'admin'), false);
});
test('a session stopped early records the minutes it lasted', () => {
  const data = withDefaults(null);
  assert.deepEqual(sessionRecord(data, '2026-12-08', 1796734800000, 12), { day: '2026-12-08', minutes: 12, at: 1796734800000 });
});
