import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withDefaults } from '../public_html/assets/focus-tags.js';
import { canBackfill, editsLeft, manualSessions, saveManual, removeManual, headStart, headStartMax, EDITS_PER_DAY } from '../public_html/assets/focus-backfill.js';

const TODAY = '2026-12-11';
const fresh = () => withDefaults({ history: [{ day: '2026-12-10', minutes: 25, at: 1 }] });

test('only today and the 7 days before it can take an added session', () => {
  assert.ok(canBackfill(TODAY, TODAY));
  assert.ok(canBackfill('2026-12-04', TODAY));
  assert.ok(!canBackfill('2026-12-03', TODAY));
  assert.ok(!canBackfill('2026-12-12', TODAY));
  assert.ok(!canBackfill('nonsense', TODAY));
});

test('an added session is an ordinary history record marked manual', () => {
  const data = fresh();
  assert.equal(saveManual(data, { day: '2026-12-09', minutes: 40, tag: 'study' }, TODAY), null);
  const [h] = manualSessions(data, '2026-12-09');
  assert.equal(h.minutes, 40);
  assert.equal(h.tag, 'study');
  assert.equal(h.manual, true);
  assert.ok(h.id);
  assert.equal(data.history.length, 2);
});

test('three adds or edits per real day, shared across every past day', () => {
  const data = fresh();
  assert.equal(saveManual(data, { day: '2026-12-10', minutes: 10 }, TODAY), null);
  assert.equal(saveManual(data, { day: '2026-12-09', minutes: 10 }, TODAY), null);
  const id = manualSessions(data, '2026-12-09')[0].id;
  assert.equal(saveManual(data, { id, minutes: 20 }, TODAY), null); // an edit spends one too
  assert.equal(editsLeft(data, TODAY), 0);
  assert.match(saveManual(data, { day: '2026-12-08', minutes: 10 }, TODAY).error, /history edits/);
  // The budget resets the next day.
  assert.equal(editsLeft(data, '2026-12-12'), EDITS_PER_DAY);
  assert.equal(saveManual(data, { day: '2026-12-08', minutes: 10 }, '2026-12-12'), null);
});

test('saving an unchanged session costs no edit; removing is free', () => {
  const data = fresh();
  saveManual(data, { day: '2026-12-09', minutes: 30 }, TODAY);
  const id = manualSessions(data, '2026-12-09')[0].id;
  assert.equal(saveManual(data, { id, minutes: 30 }, TODAY), null);
  assert.equal(editsLeft(data, TODAY), 2);
  assert.ok(removeManual(data, id));
  assert.equal(editsLeft(data, TODAY), 2);
  assert.equal(manualSessions(data, '2026-12-09').length, 0);
});

test('timer records cannot be edited or removed', () => {
  const data = withDefaults({ history: [{ day: '2026-12-10', minutes: 25, id: 'x' }] });
  assert.match(saveManual(data, { id: 'x', minutes: 5 }, TODAY).error, /no longer exists/);
  assert.equal(removeManual(data, 'x'), false);
  assert.equal(data.history.length, 1);
});

test('minutes, tags and the 24 hour day are checked', () => {
  const data = fresh();
  assert.ok(saveManual(data, { day: '2026-12-09', minutes: 0 }, TODAY));
  assert.ok(saveManual(data, { day: '2026-12-09', minutes: 181 }, TODAY));
  assert.ok(saveManual(data, { day: '2026-12-09', minutes: 2.5 }, TODAY));
  assert.ok(saveManual(data, { day: '2026-12-01', minutes: 20 }, TODAY));
  assert.equal(saveManual(data, { day: '2026-12-09', minutes: 20, tag: 'gone' }, TODAY), null);
  assert.equal(manualSessions(data, '2026-12-09')[0].tag, undefined);
  const full = withDefaults({ history: Array.from({ length: 8 }, () => ({ day: '2026-12-09', minutes: 180 })) });
  assert.match(saveManual(full, { day: '2026-12-09', minutes: 1 }, TODAY).error, /24 hours/);
});

test('a head start moves a running Pomodoro deadline earlier, or shortens a paused one', () => {
  const now = 1_000_000;
  const running = { mode: 'focus', deadline: now + 25 * 60000, remaining: 1500 };
  assert.equal(headStart(running, 10, now), null);
  assert.equal(running.deadline, now + 15 * 60000);
  const idle = { mode: 'focus', deadline: null, remaining: 1500 };
  assert.equal(headStart(idle, 10, now), null);
  assert.equal(idle.remaining, 900);
});

test('a head start must leave time on the clock and only applies to Pomodoro', () => {
  const idle = { mode: 'focus', deadline: null, remaining: 1500 };
  assert.equal(headStartMax(idle, 0), 24);
  assert.ok(headStart(idle, 25, 0));
  assert.equal(idle.remaining, 1500);
  assert.match(headStart({ mode: 'short', deadline: null, remaining: 300 }, 1, 0).error, /Pomodoro/);
});

test('minutes done counts whole minutes of a Pomodoro, running or paused, and never a break', async () => {
  const { minutesDone } = await import('../public_html/assets/focus-backfill.js');
  const state = { mode: 'focus', lengths: { focus: 25 }, remaining: 1500, deadline: null };
  assert.equal(minutesDone(state, 0), 0);
  assert.equal(minutesDone({ ...state, remaining: 1441 }, 0), 0);
  assert.equal(minutesDone({ ...state, remaining: 300 }, 0), 20);
  assert.equal(minutesDone({ ...state, deadline: 300000 }, 0), 20);
  assert.equal(minutesDone({ ...state, mode: 'short', remaining: 10 }, 0), 0);
});
