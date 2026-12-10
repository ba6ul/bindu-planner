import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, addMonths, startOfWeek, totalsByDay, levelFor, yearGrid, monthGrid, weekGrid, gridFor, glance } from '../public_html/assets/focus-heatmap.js';

const TODAY = '2026-12-10'; // a Thursday
const history = [
  { day: '2026-12-10', minutes: 25, tag: 'coding', at: 1796900000000 },
  { day: '2026-12-10', minutes: 50, tag: 'study' },
  { day: '2026-12-09', minutes: 25 },
  { day: '2026-12-01', minutes: 25, tag: 'coding' },
  { day: '2026-01-15', minutes: 100, tag: 'coding' },
];

test('day maths crosses months, years and leap days without drifting', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2024-02-28', 2), '2024-03-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(startOfWeek('2026-12-10'), '2026-12-06'); // weeks start on Sunday
  assert.equal(startOfWeek('2026-12-06'), '2026-12-06');
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2026-01', -1), '2025-12');
});

test('totals group sessions by day, split them by tag, and skip malformed records', () => {
  const totals = totalsByDay([...history, null, { day: 'soon', minutes: 25 }, { day: '2026-12-02', minutes: 0 }, { day: '2026-12-03' }]);
  assert.equal(totals.size, 4);
  assert.deepEqual(totals.get('2026-12-10'), { minutes: 75, sessions: 2, byTag: { coding: 25, study: 50 } });
  assert.deepEqual(totals.get('2026-12-09').byTag, { '': 25 }); // untagged sessions still count
  assert.equal(totalsByDay(undefined).size, 0);
});

test('a tag filter keeps only that tag\'s sessions', () => {
  const totals = totalsByDay(history, 'coding');
  assert.equal(totals.get('2026-12-10').minutes, 25);
  assert.equal(totals.has('2026-12-09'), false);
});

test('levels scale with the busiest day, from 1 to 4, and empty stays 0', () => {
  assert.equal(levelFor(0, 100), 0);
  assert.equal(levelFor(5, 0), 0);
  assert.equal(levelFor(1, 100), 1);
  assert.equal(levelFor(25, 100), 1);
  assert.equal(levelFor(26, 100), 2);
  assert.equal(levelFor(75, 100), 3);
  assert.equal(levelFor(100, 100), 4);
});

test('yearly grid is 53 Sunday-first weeks of 7 days ending in the current week', () => {
  const grid = yearGrid(totalsByDay(history), TODAY, TODAY);
  assert.equal(grid.columns.length, 53);
  assert.ok(grid.columns.every(c => c.length === 7));
  assert.equal(grid.columns[0][0].day, '2025-12-07');
  const last = grid.columns[52];
  assert.equal(last[0].day, '2026-12-06');
  assert.deepEqual(last.map(c => c.future), [false, false, false, false, false, true, true]); // Fri and Sat are still ahead
  assert.equal(last[4].minutes, 75);
  assert.equal(last[4].level, 3); // 75 of the year's busiest 100 minutes
  assert.deepEqual(grid.stats, { minutes: 225, sessions: 5, activeDays: 4, bestStreak: 2 });
});

test('yearly grid labels the column where each month begins', () => {
  const grid = yearGrid(totalsByDay([]), TODAY, TODAY);
  assert.deepEqual(grid.labels.slice(0, 3).map(l => [l.month, l.year]), [[1, 2026], [2, 2026], [3, 2026]]);
  assert.equal(grid.labels.at(-1).month, 12);
  const jan = grid.labels[0];
  assert.equal(grid.columns[jan.column].some(c => c.day === '2026-01-01'), true);
});

test('an earlier year is cut off at its end day, not at today', () => {
  const grid = gridFor('year', history, TODAY, 1);
  assert.equal(grid.to, '2025-12-10');
  assert.equal(grid.stats.sessions, 0);
  assert.equal(grid.hasLater, true);
});

test('monthly grid lays out a calendar and blanks the neighbouring months', () => {
  const grid = monthGrid(totalsByDay(history), '2026-12', TODAY);
  assert.equal(grid.columns.length, 5); // Dec 2026 starts on a Tuesday and spans 5 weeks
  assert.deepEqual(grid.columns[0].map(c => c.outside), [true, true, false, false, false, false, false]);
  assert.equal(grid.columns[0][2].day, '2026-12-01');
  assert.equal(grid.columns[0][2].minutes, 25);
  assert.equal(grid.columns.flat().filter(c => !c.outside).length, 31);
  assert.equal(grid.columns.flat().find(c => c.day === '2026-12-11').future, true);
  assert.equal(monthGrid(totalsByDay([]), '2024-02', '2024-03-01').columns.flat().filter(c => !c.outside).length, 29);
});

test('weekly grid is the seven days around any day, and tags split the bar', () => {
  const grid = weekGrid(totalsByDay(history), TODAY, TODAY);
  assert.equal(grid.columns.length, 1);
  assert.deepEqual([grid.columns[0][0].day, grid.columns[0][6].day], ['2026-12-06', '2026-12-12']);
  const thursday = grid.columns[0][4];
  assert.deepEqual(thursday.tags, [{ id: 'study', minutes: 50 }, { id: 'coding', minutes: 25 }]); // biggest share first
  assert.equal(grid.stats.minutes, 100);
});

test('navigation knows when there is nothing earlier or later to show', () => {
  const now = gridFor('month', history, TODAY, 0);
  assert.equal(now.hasLater, false);
  assert.equal(now.hasEarlier, true); // January has sessions
  assert.equal(gridFor('month', history, TODAY, 10).hasEarlier, true);  // February: January has sessions
  assert.equal(gridFor('month', history, TODAY, 11).hasEarlier, false); // January: nothing before it
  assert.equal(gridFor('week', [], TODAY, 0).hasEarlier, false);
});

test('records saved before sessions had a timestamp still count', () => {
  const old = [{ day: '2026-12-10', minutes: 25 }];
  assert.equal(gridFor('week', old, TODAY).stats.sessions, 1);
});

test('the minimised summary has sessions and minutes today, and this month, across all tags', () => {
  const g = glance(history, TODAY);
  assert.deepEqual(g.today, { minutes: 75, sessions: 2 });
  assert.deepEqual(g.month, { minutes: 125, sessions: 4 }); // 1 to 10 Dec; January is not this month
  assert.deepEqual(glance([], TODAY), { today: { minutes: 0, sessions: 0 }, month: { minutes: 0, sessions: 0 } });
  assert.deepEqual(glance(history, '2027-01-02').today, { minutes: 0, sessions: 0 }); // a new day starts at zero
});
