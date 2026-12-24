// Focus tags: what a completed focus session was spent on. Each tag owns a colour so
// sessions can later be drawn as a colour-coded heat map. Pure functions, no DOM.
export const PALETTE = ['#7da5ee', '#39e6ad', '#f3c969', '#e9918c', '#b69ce0', '#6bc6ce', '#f09a5b', '#c49bff'];
export const NAME_MAX = 24;
export const SESSIONS_MAX = 12; // most focus sessions a set can have before its long break
const HEX = /^#[0-9a-f]{6}$/i;

export const DEFAULT_TAGS = [
  { id: 'coding', name: 'Coding', color: PALETTE[0] },
  { id: 'editing', name: 'Editing', color: PALETTE[3] },
  { id: 'study', name: 'Study', color: PALETTE[2] },
  { id: 'writing', name: 'Writing', color: PALETTE[4] },
  { id: 'admin', name: 'Admin', color: PALETTE[5] },
];

const validTag = t => t && typeof t.id === 'string' && t.id && typeof t.name === 'string' && t.name.trim() && HEX.test(t.color || '');

// Saved focus state may be missing, older (no tags yet) or hand-edited. Always return a usable shape.
// A missing tag list is seeded with the defaults; an emptied list stays empty.
export function withDefaults(raw) {
  const data = {
    history: [], lengths: { focus: 25, short: 5, long: 15 }, mode: 'focus', remaining: 1500, deadline: null, round: 0,
    ...(raw && typeof raw === 'object' ? raw : {}),
  };
  data.tags = Array.isArray(data.tags) ? data.tags.filter(validTag).map(t => ({ ...t })) : DEFAULT_TAGS.map(t => ({ ...t }));
  if (!Number.isInteger(data.sessions) || data.sessions < 1 || data.sessions > SESSIONS_MAX) data.sessions = 4;
  if (!data.tags.some(t => t.id === data.activeTag && !t.archived)) data.activeTag = null;
  return data;
}

export const visibleTags = data => data.tags.filter(t => !t.archived);

// First palette colour no visible tag uses yet, so new tags look different from existing ones.
export function nextColor(data) {
  const used = new Set(visibleTags(data).map(t => t.color.toLowerCase()));
  return PALETTE.find(c => !used.has(c)) || PALETTE[visibleTags(data).length % PALETTE.length];
}

// Adds a tag, or updates it when `id` matches an existing one. Returns an error string, or '' on success.
export function saveTag(data, { id, name, color }) {
  name = String(name || '').trim().slice(0, NAME_MAX);
  if (!name) return 'Give the tag a name.';
  if (!HEX.test(color || '')) return 'Pick a colour.';
  const clash = visibleTags(data).some(t => t.id !== id && t.name.toLowerCase() === name.toLowerCase());
  if (clash) return 'That tag already exists.';
  const existing = id && data.tags.find(t => t.id === id);
  if (existing) { existing.name = name; existing.color = color; existing.archived = false; return ''; }
  data.tags.push({ id: id || crypto.randomUUID().slice(0, 8), name, color });
  return '';
}

// Tags that past sessions point at are archived instead of deleted, so history keeps its name and colour.
export function removeTag(data, id) {
  const used = data.history.some(h => h.tag === id);
  if (used) { const t = data.tags.find(x => x.id === id); if (t) t.archived = true; }
  else data.tags = data.tags.filter(t => t.id !== id);
  if (data.activeTag === id) data.activeTag = null;
}

// The history record for a finished focus session. `at` is when it ended, in epoch milliseconds, so the
// Calendar can place it on a timeline later (it started `minutes` before that). Records saved before this
// field existed have no `at` and still count towards their day.
// A session stopped early passes the `minutes` it lasted; otherwise the full length is logged.
export function sessionRecord(data, day, at, minutes = data.lengths.focus, stopped = false) {
  return {
    day, minutes,
    ...(stopped ? { stopped: true } : {}),
    ...(Number.isFinite(at) ? { at } : {}),
    ...(data.activeTag ? { tag: data.activeTag } : {}),
  };
}
