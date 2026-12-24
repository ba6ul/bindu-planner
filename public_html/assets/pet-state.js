// The Focus page pet: what is saved about it, the treats it has, and which pose it is in. Pure functions, no DOM.
// Soft stakes only. It can be sleepy for a while, but never sick, sad, gone or dead, and nothing earned is taken back,
// not even when the history it came from is deleted.
export const SPECIES = ['cat', 'dog'];
export const COATS = ['midnight', 'ginger', 'grey', 'cream', 'cocoa'];
export const POSES = ['sit', 'loaf', 'sleep', 'sprawl', 'belly', 'stretch', 'peek'];
// Things to wear, and how many weeks that met WEEK_GOAL unlock each. The weeks need not be in a row.
export const WEAR = { none: 0, bell: 1, bow: 3, crown: 8 };
const STREAK_WEAR = { bell: 3, bow: 7, crown: 30 }; // the runs of focus days that used to unlock them
// Who it is. The trait and favourite spot are drawn once, when the pet arrives; the spot is for the person to find.
export const TRAITS = { cuddly: ['sit', 'sprawl'], playful: ['stretch', 'belly'], sleepy: ['sleep', 'loaf'], curious: ['peek', 'sit'] };
export const SPOTS = ['head', 'back', 'tail'];
// Friendship is one bar, filled by focus minutes. It starts a fifth full and never goes down.
export const LEVELS = [0, 120, 600, 1500, 3000]; // focus minutes for each level; the last one fills the bar
const BOND_LEVELS = [0, 10, 40, 100, 200]; // the levels of pets saved when petting filled the bar
export const TRICKS = { spin: 0, wave: 1, roll: 2 }; // the friendship level that teaches each
// Things it brings back. They are kept in its settings.
export const FINDS = ['feather', 'shell', 'acorn', 'marble', 'leaf', 'button'];
export const GIFT_CHANCE = .25; // of a finished session; the interface never mentions it
export const GIFT_TREATS = 2;
export const WEEK_GOAL = 4; // focus days a week
export const PET_NAME_MAX = 16;
export const FIRST_TREATS = 3;
export const TREAT_MINUTES = 10; // shorter sessions do not earn a treat
export const AWAY_MS = 5 * 60000; // gone this long, the pet has moved by the time you are back

const count = value => (Number.isInteger(value) && value >= 0 ? value : 0);
const oneOf = (list, value) => (list.includes(value) ? value : list[0]);
const sessions = history => (Array.isArray(history) ? history : []).filter(h => h && typeof h.day === 'string');
// A session stopped early (`stopped`) keeps its minutes but earns no treat.
const finished = history => sessions(history).filter(h => !h.stopped);
export const earned = history => finished(history).filter(h => h.minutes >= TREAT_MINUTES).length;
const minutesOf = list => list.reduce((sum, h) => sum + (h.minutes > 0 ? h.minutes : 0), 0);

// Saved state may be missing or hand-edited. Sessions logged before the pet arrived earn nothing.
// `got` and `minutes` are what it has been credited with; `seenCount` and `seenMinutes` say how much of the history that covers.
export function petDefaults(raw, history, today = '', random = Math.random) {
  const pet = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const draw = list => list[Math.min(list.length - 1, Math.floor(random() * list.length))];
  const text = value => (typeof value === 'string' ? value.trim().slice(0, PET_NAME_MAX) : '');
  const credited = Number.isInteger(pet.got) && pet.got >= 0;
  const oldLevel = BOND_LEVELS.filter(points => count(pet.bond) >= points).length - 1;
  return {
    species: oneOf(SPECIES, pet.species),
    coat: oneOf(COATS, pet.coat),
    name: text(pet.name),
    you: text(pet.you),
    wear: oneOf(Object.keys(WEAR), pet.wear),
    got: credited ? pet.got : Number.isInteger(pet.base) ? Math.max(0, earned(history) - pet.base) : 0,
    seenCount: credited ? count(pet.seenCount) : earned(history),
    minutes: credited ? count(pet.minutes) : Math.max(LEVELS[oldLevel], pet.since ? minutesOf(sessions(history).filter(h => h.day >= pet.since)) : 0),
    seenMinutes: credited ? count(pet.seenMinutes) : minutesOf(sessions(history)),
    eaten: count(pet.eaten),
    weeks: Math.max(count(pet.weeks), goalWeeks(history)),
    // Unlocked under the old streak rule, and kept for good.
    owned: Array.isArray(pet.owned) ? Object.keys(STREAK_WEAR).filter(id => pet.owned.includes(id))
      : Object.hasOwn(pet, 'species') ? Object.keys(STREAK_WEAR).filter(id => Math.max(count(pet.best), bestStreak(history)) >= STREAK_WEAR[id]) : [],
    since: /^\d{4}-\d{2}-\d{2}$/.test(pet.since) ? pet.since : today,
    trait: Object.hasOwn(TRAITS, pet.trait) ? pet.trait : draw(Object.keys(TRAITS)),
    spot: SPOTS.includes(pet.spot) ? pet.spot : draw(SPOTS),
    found: pet.found === true,
    finds: Object.fromEntries(FINDS.map(id => [id, count(pet.finds?.[id])]).filter(([, n]) => n)),
    gentle: pet.gentle === true,
    sound: pet.sound !== false,
  };
}

// Credits what was added to the history since last time. Returns whether anything was.
export function credit(pet, history) {
  const now = earned(history), minutes = minutesOf(sessions(history));
  const more = Math.max(0, now - pet.seenCount), longer = Math.max(0, minutes - pet.seenMinutes);
  pet.got += more; pet.minutes += longer;
  pet.seenCount = now; pet.seenMinutes = minutes;
  return more > 0 || longer > 0;
}

export const treats = pet => Math.max(0, FIRST_TREATS + pet.got - pet.eaten);

// Gives one treat. Returns false, changing nothing, when there are none.
export function feed(pet) {
  if (treats(pet) < 1) return false;
  pet.eaten++;
  return true;
}

const dayNumber = key => Math.round(Date.parse(`${key}T00:00:00Z`) / 86400000);
// The longest run of days with focus on them. Only used to carry over what the old rule unlocked.
function bestStreak(history) {
  const days = [...new Set(sessions(history).map(h => dayNumber(h.day)))].filter(Number.isFinite).sort((a, b) => a - b);
  let best = 0, run = 0, last = null;
  for (const day of days) {
    run = last !== null && day === last + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    last = day;
  }
  return best;
}
// Weeks start on Sunday, like the heat map and the Calendar page. Day 0, 1 January 1970, was a Thursday.
const weekStart = day => day - (day + 4) % 7;
// How many calendar weeks reached the goal.
export function goalWeeks(history) {
  const weeks = new Map();
  for (const day of new Set(sessions(history).map(h => dayNumber(h.day)))) if (Number.isFinite(day)) weeks.set(weekStart(day), (weeks.get(weekStart(day)) || 0) + 1);
  return [...weeks.values()].filter(days => days >= WEEK_GOAL).length;
}
// Days with focus in the week of `today`.
export function weekDays(history, today) {
  const now = dayNumber(today), start = weekStart(now);
  return new Set(sessions(history).map(h => dayNumber(h.day)).filter(day => day >= start && day <= now)).size;
}
// Energy follows the days with a finished session among the last three: none is sleepy, one is normal, more is playful.
// Someone who has never focused yet gets a normal pet, and so does everyone with "Gentle pet" on.
export function energy(pet, history, today) {
  const done = finished(history);
  if (pet.gentle || !done.length) return 'normal';
  const now = dayNumber(today), days = new Set(done.map(h => dayNumber(h.day)).filter(day => day > now - 3 && day <= now)).size;
  return days > 1 ? 'playful' : days ? 'normal' : 'sleepy';
}
export const THROWS = { sleepy: 3, normal: 5, playful: 6 }; // before it has had enough of fetch

export const level = pet => LEVELS.filter(minutes => pet.minutes >= minutes).length - 1;
export const friendship = pet => Math.min(1, .2 + .8 * pet.minutes / LEVELS[LEVELS.length - 1]);
export const daysTogether = (pet, today) => Math.max(1, dayNumber(today) - dayNumber(pet.since) + 1 || 1);
export const knownTricks = pet => Object.keys(TRICKS).filter(trick => level(pet) >= TRICKS[trick]);
// Brings back the thing it has found least often so far. Returns which.
export function bringFind(pet, random = Math.random) {
  const least = Math.min(...FINDS.map(id => pet.finds[id] || 0)), pool = FINDS.filter(id => (pet.finds[id] || 0) === least);
  const id = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
  pet.finds = Object.fromEntries(FINDS.map(find => [find, (pet.finds[find] || 0) + (find === id ? 1 : 0)]).filter(([, n]) => n));
  return id;
}

export const unlocked = (pet, wear) => pet.weeks >= WEAR[wear] || pet.owned.includes(wear);
// Counts the weeks again; the number never drops. Returns what that newly unlocked.
export function countWeeks(pet, history) {
  const locked = Object.keys(WEAR).filter(id => !unlocked(pet, id));
  pet.weeks = Math.max(pet.weeks, goalWeeks(history));
  return locked.filter(id => unlocked(pet, id));
}

// A pose other than the last one. It sleeps while you focus, and mostly at night. Its trait and energy make some
// poses more likely.
const ENERGY_POSES = { sleepy: ['sleep', 'loaf', 'sprawl'], normal: POSES, playful: ['sit', 'stretch', 'belly', 'peek', 'sprawl'] };
export function pickPose({ last, hour, focusing, trait, energy: mood = 'normal', random = Math.random }) {
  if (focusing) return 'sleep';
  const pool = hour >= 22 || hour < 6 ? ['sleep', 'loaf', 'sprawl', 'belly'] : ENERGY_POSES[mood];
  const choices = [...pool, ...pool.filter(pose => TRAITS[trait]?.includes(pose))].filter(pose => pose !== last);
  return choices[Math.min(choices.length - 1, Math.floor(random() * choices.length))];
}
