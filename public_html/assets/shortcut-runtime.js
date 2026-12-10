// Listens for shortcuts in the shell and inside every tab's page (a key pressed in an
// iframe never reaches the shell on its own), then runs the matching action.
// The actions and their default keys live in shortcuts.js.
const SEQUENCE_MS = 1200;
const TEXT_INPUT = 'textarea, select, input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit]):not([type=reset]):not([type=color]):not([type=file])';
// Controls that Enter or Space activate natively; the shortcuts leave those keys to them.
const ACTIVATABLE = 'button, a[href], summary, [role=button], [role=tab], [role=menuitem]';

// `win` and `doc` are the shell's window and document (passed in so tests can fake them).
export function mountShortcuts({ currentTab, frames, frameOf, go, handlers, timer, hint, win = window, doc = document }) {
  const api = win.lifeOsShortcuts;
  let bindings = api.resolve();
  let pending = '';
  let pendingTimer = 0;
  win.addEventListener('app-storage-change', () => { bindings = api.resolve(); });

  const clearPending = () => { pending = ''; clearTimeout(pendingTimer); hint(''); };
  const typing = el => !!el && (el.isContentEditable || !!el.closest?.(TEXT_INPUT));
  const visible = el => el.getClientRects().length > 0;

  function runTarget(action, tab) {
    const page = frameOf(tab)?.contentDocument;
    if (!page) return false;
    const el = [...page.querySelectorAll(action.target.selector)].find(item => visible(item) && !item.disabled);
    if (!el) return false;
    if (action.target.mode === 'focus') { el.focus(); el.select?.(); } else el.click();
    return true;
  }
  let savedTimer = 0;
  const flash = text => { hint(text); clearTimeout(savedTimer); savedTimer = setTimeout(() => hint(''), 1500); };
  // Each page keeps its own queue of pending saves, so wait for every page that is open.
  const everyStore = () => [win, ...frames.map(id => frameOf(id)).filter(frame => frame?.getAttribute('src')).map(frame => frame.contentWindow)];
  function run(action, tab, event) {
    if (action.id.startsWith('go.')) { go(action.id.slice(3)); return true; }
    if (action.id === 'app.search') {
      const search = bindings.find(item => item.scope === tab && item.id === `${tab}.search`);
      return !!search && runTarget(search, tab);
    }
    // Changes save as you type; this waits for the server to confirm every one.
    if (action.id === 'app.save') {
      Promise.all(everyStore().map(store => store?.appStorage?.flush?.()))
        .then(() => flash(win.lifeOsI18n.t('Saved')), error => flash(error.message));
      return true;
    }
    if (action.id === 'app.submit') {
      const form = event.target.closest?.('form');
      if (!form) return false;
      form.requestSubmit();
      return true;
    }
    if (handlers[action.id]) { handlers[action.id](); return true; }
    return action.target ? runTarget(action, tab) : false;
  }

  function onKey(event) {
    if (event.defaultPrevented || event.isComposing) return;
    const combo = api.comboFromEvent(event);
    if (!combo) return;
    const el = event.target;
    const tab = currentTab();
    const inScope = item => item.keys && (item.scope === 'global' || item.scope === tab);
    // Typing in a field, or a dialog in front of the page, wins over plain keys. Only
    // Ctrl/Alt/Meta shortcuts marked `typing` (save, search, submit) still run there.
    if (typing(el) || doc.querySelector('dialog[open]') || el?.ownerDocument?.querySelector('dialog[open]')) {
      clearPending();
      const hit = api.decide('', combo, bindings.filter(item => inScope(item) && item.typing));
      if (hit.type === 'run' && !event.repeat && run(hit.action, tab, event)) event.preventDefault();
      return;
    }

    // On Focus, typing digits sets the length: "4", "5" then Enter means 45 minutes.
    if (tab === 'focus' && !pending) {
      if (/^\d$/.test(combo)) { event.preventDefault(); timer.digit(combo); return; }
      if (timer.hasDigits() && (combo === 'Backspace' || combo === 'Escape')) { event.preventDefault(); timer.undoDigit(combo === 'Escape'); return; }
    }
    // Enter and Space already press a focused button or link; leave them that.
    if ((event.key === 'Enter' || event.key === ' ') && el?.closest?.(ACTIVATABLE)) { clearPending(); return; }
    if (event.repeat) { if (pending || bindings.some(item => item.keys === combo)) event.preventDefault(); return; }

    const result = api.decide(pending, combo, bindings.filter(inScope));
    if (result.type === 'pending') {
      event.preventDefault();
      pending = result.prefix; clearTimeout(pendingTimer); pendingTimer = setTimeout(clearPending, SEQUENCE_MS);
      hint(api.displayText(result.prefix) + ' …');
      return;
    }
    clearPending();
    if (result.type === 'run' && run(result.action, tab, event)) event.preventDefault();
  }

  const attach = page => { if (page) page.addEventListener('keydown', onKey); };
  attach(doc);
  for (const id of frames) {
    const frame = frameOf(id);
    frame.addEventListener('load', () => { try { attach(frame.contentDocument); } catch { /* A page from another origin cannot be reached. */ } });
  }
}
