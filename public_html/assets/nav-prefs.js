// Sidebar preferences: where the navigation is docked, whether the side rail
// auto-collapses to icons, and which tabs the user has hidden. Stored per account as one JSON value under `edi_nav_v1`.
//
// The result is written onto <html> as data attributes (data-nav-pos,
// data-nav-collapse and a space-separated data-nav-hidden) and os.css does the rest. A copy lives in
// localStorage so the very next page load paints the right sidebar before the
// account's state has been fetched, instead of flashing the default.
(() => {
  const KEY = 'edi_nav_v1';
  const CACHE = 'bindu_nav_cache';
  // Tabs a person can hide. Overview and Settings always stay, so
  // there is always a way back to this page.
  const TABS = [
    { id: 'growth', label: 'Growth' }, { id: 'focus', label: 'Focus' }, { id: 'finance', label: 'Finance' },
    { id: 'habittify', label: 'Habittify' }, { id: 'todo', label: 'Todo' }, { id: 'kanban', label: 'Kanban' },
    { id: 'calendar', label: 'Calendar' }, { id: 'goals', label: 'Goals' }, { id: 'notepad', label: 'Notepad' },
    { id: 'notes', label: 'Notes' }, { id: 'activity', label: 'Activity' },
  ];
  const ids = new Set(TABS.map(tab => tab.id));
  // `start` and `end` follow the reading direction, so the default sits on the
  // right in right-to-left languages. `top` and `bottom` are a horizontal bar.
  const POSITIONS = ['start', 'end', 'top', 'bottom'];

  function parse(raw) {
    let value = null;
    try { value = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { /* fall back to defaults */ }
    const hidden = Array.isArray(value?.hidden) ? [...new Set(value.hidden.filter(id => ids.has(id)))] : [];
    const position = POSITIONS.includes(value?.position) ? value.position : 'start';
    return { position, collapse: value?.collapse === true, hidden };
  }

  function apply(prefs, root = document.documentElement) {
    root.dataset.navPos = prefs.position;
    // Only a side rail can collapse; a horizontal bar always shows its labels.
    root.dataset.navCollapse = prefs.collapse && (prefs.position === 'start' || prefs.position === 'end') ? 'auto' : 'off';
    if (prefs.hidden.length) root.dataset.navHidden = prefs.hidden.join(' ');
    else delete root.dataset.navHidden;
  }

  function load() {
    try { return parse(window.appStorage.getItem(KEY)); } catch { return parse(null); }
  }

  const remember = prefs => { try { localStorage.setItem(CACHE, JSON.stringify(prefs)); } catch { /* private mode */ } };

  // Saves, repaints this window and waits for the server. Other windows (the
  // shell, when this runs inside the Settings frame) hear about it through the
  // storage broadcast.
  async function save(prefs) {
    const next = parse(prefs);
    window.appStorage.setItem(KEY, JSON.stringify(next));
    apply(next); remember(next);
    await window.appStorage.flush();
    return next;
  }

  const sync = () => { const prefs = load(); apply(prefs); remember(prefs); };

  try { apply(parse(localStorage.getItem(CACHE))); } catch { apply(parse(null)); }
  if (window.appStorageReady) window.appStorageReady.then(sync, () => {});
  window.addEventListener('app-storage-change', () => { if (window.appStorage) sync(); });

  window.lifeOsNav = { KEY, TABS, POSITIONS, parse, apply, load, save, isHidden: id => load().hidden.includes(id) };
})();
