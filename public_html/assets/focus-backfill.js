// Fixing focus history by hand: sessions the timer missed (forgot to start it, the browser crashed) and a
// head start for a session that began before the timer did. Pure functions on the saved focus state, no DOM.
//
// Added sessions are ordinary history records with `manual: true` and an `id`, so the heat map, totals and
// Overview count them like any other. Only records added here can be edited or removed; timer records stay as
// they were logged. To keep history honest, the window and the edit budget are small and fixed:
//   - only today and the BACKFILL_DAYS days before it can take an added session;
//   - EDITS_PER_DAY adds or edits in all, per real calendar day, shared across every past day (removing is free).
import { addDays } from './focus-heatmap.js?v=heat-2';
import { remainingSeconds } from './timer.mjs';

export const BACKFILL_DAYS = 7;
export const EDITS_PER_DAY = 3;
export const MAX_MINUTES = 180; // the longest Pomodoro the timer allows
const DAY_MINUTES = 1440;
const KEY = /^\d{4}-\d{2}-\d{2}$/;

// Error keys returned below are English interface strings; the page passes them to t() with `vars`.
const fail = (error, vars = {}) => ({ error, vars });

export const canBackfill = (day, today) =>
  typeof day === 'string' && KEY.test(day) && day <= today && day >= addDays(today, -BACKFILL_DAYS);

const usedToday = (data, today) => (data.backfill && data.backfill.day === today && data.backfill.count > 0 ? data.backfill.count : 0);
export const editsLeft = (data, today) => Math.max(0, EDITS_PER_DAY - usedToday(data, today));

export const manualSessions = (data, day) => data.history.filter(h => h && h.manual && h.id && h.day === day);

// Adds a session to `day`, or edits the added session `id`. Returns null on success, or { error, vars }.
export function saveManual(data, { id = null, day, minutes, tag = null }, today) {
  const existing = id ? data.history.find(h => h && h.manual && h.id === id) : null;
  if (id && !existing) return fail('That session no longer exists.');
  day = existing ? existing.day : day;
  if (!canBackfill(day, today)) return fail('Sessions can only be added to the last {days} days.', { days: BACKFILL_DAYS });
  minutes = Number(minutes);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_MINUTES) return fail('Choose 1 to {max} minutes.', { max: MAX_MINUTES });
  tag = tag && data.tags.some(x => x.id === tag) ? tag : null;
  if (existing && existing.minutes === minutes && (existing.tag || null) === tag) return null; // nothing changed: costs no edit
  if (!editsLeft(data, today)) return fail('You have used today’s {count} history edits. Try again tomorrow.', { count: EDITS_PER_DAY });
  const total = data.history.reduce((n, h) => n + (h && h !== existing && h.day === day && h.minutes > 0 ? h.minutes : 0), 0);
  if (total + minutes > DAY_MINUTES) return fail('A day can’t hold more than 24 hours of focus.');

  if (existing) {
    existing.minutes = minutes;
    if (tag) existing.tag = tag; else delete existing.tag;
  } else {
    data.history.push({ day, minutes, ...(tag ? { tag } : {}), manual: true, id: crypto.randomUUID().slice(0, 8) });
  }
  data.backfill = { day: today, count: usedToday(data, today) + 1 };
  return null;
}

// Removing an added session is always allowed and costs no edit. Timer records are never touched.
export function removeManual(data, id) {
  const before = data.history.length;
  data.history = data.history.filter(h => !(h && h.manual && h.id === id));
  return data.history.length < before;
}

// The most minutes a head start can count right now: it must leave at least a second on the clock.
export const headStartMax = (state, now) => Math.max(0, Math.floor((remainingSeconds(state, now) - 1) / 60));

// Whole minutes done in the current Pomodoro (a head start included), for saving a session stopped early.
export const minutesDone = (state, now) =>
  state.mode === 'focus' ? Math.max(0, Math.floor((state.lengths.focus * 60 - remainingSeconds(state, now)) / 60)) : 0;

// "I've already been focusing for 10 minutes": takes that time off the current Pomodoro, running or not.
// The full session length is still logged when it ends. Returns null on success, or { error, vars }.
export function headStart(state, minutes, now) {
  if (state.mode !== 'focus') return fail('A head start only works on a Pomodoro session.');
  minutes = Number(minutes);
  const max = headStartMax(state, now);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > max) return fail('Choose 1 to {max} minutes.', { max });
  if (state.deadline !== null) state.deadline -= minutes * 60000;
  else state.remaining -= minutes * 60;
  return null;
}
