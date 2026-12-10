// Focus heat map: turns saved focus sessions into the cells of a yearly, monthly or weekly grid.
// Pure functions, no DOM. Days are 'YYYY-MM-DD' strings (the same day keys the timer saves), and all
// date maths runs in UTC on those strings, so the user's timezone can never shift a session to another cell.

export const WEEK_START = 0; // Sunday: matches the Calendar page and GitHub's contribution graph
export const LEVELS = 4;     // intensity steps above empty
const DAY_MS = 86400000;
const KEY = /^\d{4}-\d{2}-\d{2}$/;

export const dayMs = key => toMs(key);
const toMs = key => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const toKey = ms => new Date(ms).toISOString().slice(0, 10);
export const addDays = (key, n) => toKey(toMs(key) + n * DAY_MS);
export const weekday = key => new Date(toMs(key)).getUTCDay();
export const startOfWeek = key => addDays(key, -((weekday(key) - WEEK_START + 7) % 7));
export const monthOf = key => key.slice(0, 7);
export const addMonths = (month, n) => { const [y, m] = month.split('-').map(Number); return toKey(Date.UTC(y, m - 1 + n, 1)).slice(0, 7); };
const daysInMonth = month => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };

// Minutes, session count and a per-tag split for every day that has sessions. `tag` limits it to one tag.
// Sessions without a tag are grouped under the '' id. Malformed records are skipped, never thrown on.
export function totalsByDay(history, tag = null) {
  const totals = new Map();
  for (const h of Array.isArray(history) ? history : []) {
    if (!h || typeof h.day !== 'string' || !KEY.test(h.day) || !(h.minutes > 0)) continue;
    if (tag && h.tag !== tag) continue;
    const entry = totals.get(h.day) || { minutes: 0, sessions: 0, byTag: {} };
    const id = h.tag || '';
    entry.minutes += h.minutes;
    entry.sessions += 1;
    entry.byTag[id] = (entry.byTag[id] || 0) + h.minutes;
    totals.set(h.day, entry);
  }
  return totals;
}

export const earliestDay = totals => [...totals.keys()].sort()[0] || null;

function cell(day, totals, today) {
  const entry = totals.get(day);
  return {
    day, future: day > today, outside: false, level: 0,
    minutes: entry ? entry.minutes : 0,
    sessions: entry ? entry.sessions : 0,
    // Largest share first, so a tooltip leads with what the day was mostly spent on.
    tags: entry ? Object.entries(entry.byTag).map(([id, minutes]) => ({ id, minutes })).sort((a, b) => b.minutes - a.minutes) : [],
  };
}
const blank = day => ({ day, future: false, outside: true, level: 0, minutes: 0, sessions: 0, tags: [] });

// Step 1..LEVELS by share of the busiest day on screen, so a quiet week still shows contrast.
export function levelFor(minutes, max) {
  if (!(minutes > 0) || !(max > 0)) return 0;
  return Math.min(LEVELS, Math.max(1, Math.ceil((minutes / max) * LEVELS)));
}

// Fills in levels and totals once every cell of the range is known.
function finish(columns, extra = {}) {
  const days = columns.flat().filter(c => !c.future && !c.outside);
  const max = days.reduce((n, c) => Math.max(n, c.minutes), 0);
  for (const c of columns.flat()) c.level = levelFor(c.minutes, max);
  let streak = 0, best = 0;
  for (const c of days) { streak = c.minutes > 0 ? streak + 1 : 0; best = Math.max(best, streak); }
  return {
    ...extra, columns, max,
    stats: {
      minutes: days.reduce((n, c) => n + c.minutes, 0),
      sessions: days.reduce((n, c) => n + c.sessions, 0),
      activeDays: days.filter(c => c.minutes > 0).length,
      bestStreak: best,
    },
  };
}

// Yearly: 53 week-columns of 7 days ending at `end` (a rolling year, like GitHub's graph).
// `labels` marks the columns where a new month begins.
export function yearGrid(totals, end, today) {
  const first = startOfWeek(addDays(end, -364));
  const columns = [], labels = [];
  for (let start = first; start <= end; start = addDays(start, 7)) {
    const column = Array.from({ length: 7 }, (_, i) => {
      const day = addDays(start, i);
      return day > end ? { ...blank(day), future: true } : cell(day, totals, today);
    });
    const firstOfMonth = column.find(c => c.day.endsWith('-01') && !c.future);
    if (firstOfMonth) labels.push({ column: columns.length, month: Number(firstOfMonth.day.slice(5, 7)), year: Number(firstOfMonth.day.slice(0, 4)) });
    columns.push(column);
  }
  return finish(columns, { kind: 'year', from: first, to: end, labels });
}

// Monthly: calendar rows (weeks) of 7 days; days that belong to the neighbouring months are blank.
export function monthGrid(totals, month, today) {
  const firstDay = `${month}-01`, count = daysInMonth(month);
  const rows = [];
  for (let start = startOfWeek(firstDay); start < addDays(firstDay, count); start = addDays(start, 7)) {
    rows.push(Array.from({ length: 7 }, (_, i) => {
      const day = addDays(start, i);
      return monthOf(day) === month ? cell(day, totals, today) : blank(day);
    }));
  }
  return finish(rows, { kind: 'month', month, from: firstDay, to: addDays(firstDay, count - 1) });
}

// Weekly: the 7 days of the week containing `anyDay`. Returned as one row.
export function weekGrid(totals, anyDay, today) {
  const start = startOfWeek(anyDay);
  const row = Array.from({ length: 7 }, (_, i) => cell(addDays(start, i), totals, today));
  return finish([row], { kind: 'week', from: start, to: addDays(start, 6) });
}

// The grid for a view, `offset` steps back from today (0 = now, 1 = the previous week/month/year).
export function gridFor(view, history, today, offset = 0, tag = null) {
  const totals = totalsByDay(history, tag);
  const grid = view === 'week' ? weekGrid(totals, addDays(today, -7 * offset), today)
    : view === 'month' ? monthGrid(totals, addMonths(monthOf(today), -offset), today)
    : yearGrid(totals, addDays(today, -365 * offset), today);
  const earliest = earliestDay(totalsByDay(history, tag));
  return { ...grid, hasEarlier: !!earliest && earliest < grid.from, hasLater: offset > 0 };
}

// The at-a-glance numbers shown when the panel is minimised: sessions and focus minutes today, and focus
// time this month, across all tags. Independent of the range and tag filter the full view is showing.
export function glance(history, today) {
  const totals = totalsByDay(history);
  const since = from => {
    let minutes = 0, sessions = 0;
    for (let day = from; day <= today; day = addDays(day, 1)) {
      const entry = totals.get(day);
      if (entry) { minutes += entry.minutes; sessions += entry.sessions; }
    }
    return { minutes, sessions };
  };
  return { today: since(today), month: since(`${monthOf(today)}-01`) };
}
