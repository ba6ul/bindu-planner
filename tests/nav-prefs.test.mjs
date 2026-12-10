import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const script = fs.readFileSync(new URL('../public_html/assets/nav-prefs.js', import.meta.url), 'utf8');
function load(stored = {}) {
  const store = new Map(Object.entries(stored));
  const listeners = [];
  const root = { dataset: {} };
  const context = {
    document: { documentElement: root },
    localStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) },
    addEventListener: (type, fn) => listeners.push([type, fn]),
  };
  context.window = context;
  vm.runInNewContext(script, context);
  return { nav: context.lifeOsNav, root, store, context };
}

test('missing, broken or hostile values fall back to the defaults', () => {
  const { nav } = load();
  for (const raw of [null, '', 'nope', '[]', '{"collapse":"yes","hidden":"finance"}']) {
    // Round-trip through JSON: the parser runs in another VM realm, so its arrays are not this realm's Array.
    assert.deepEqual(JSON.parse(JSON.stringify(nav.parse(raw))), { position: 'start', collapse: false, hidden: [] });
  }
});

test('only known tabs can be hidden, once each, and Settings can never be', () => {
  const { nav } = load();
  const prefs = nav.parse('{"collapse":true,"hidden":["finance","finance","settings","dashboard","x y","focus"]}');
  assert.equal(prefs.collapse, true);
  assert.deepEqual([...prefs.hidden], ['finance', 'focus']);
});

test('only the four docking positions are accepted', () => {
  const { nav } = load();
  for (const position of ['start', 'end', 'top', 'bottom']) assert.equal(nav.parse({ position }).position, position);
  for (const position of ['left', 'center', '', null, 7]) assert.equal(nav.parse({ position }).position, 'start');
});

test('apply writes the data attributes the stylesheet matches on', () => {
  const { nav } = load();
  const root = { dataset: {} };
  nav.apply({ position: 'end', collapse: true, hidden: ['finance', 'focus'] }, root);
  assert.equal(root.dataset.navPos, 'end');
  assert.equal(root.dataset.navCollapse, 'auto');
  assert.equal(root.dataset.navHidden, 'finance focus');
  // A horizontal bar never collapses, even if the preference is on.
  nav.apply({ position: 'top', collapse: true, hidden: [] }, root);
  assert.equal(root.dataset.navCollapse, 'off');
  nav.apply({ position: 'start', collapse: false, hidden: [] }, root);
  assert.equal(root.dataset.navCollapse, 'off');
  assert.equal('navHidden' in root.dataset, false);
});

test('the cached copy is applied immediately on load', () => {
  const { root } = load({ bindu_nav_cache: '{"collapse":true,"hidden":["goals"]}' });
  assert.equal(root.dataset.navCollapse, 'auto');
  assert.equal(root.dataset.navHidden, 'goals');
});

test('every hideable tab has a matching rule in os.css and a nav link', () => {
  const { nav } = load();
  const css = fs.readFileSync(new URL('../public_html/assets/os.css', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../public_html/index.html', import.meta.url), 'utf8');
  const js = fs.readFileSync(new URL('../public_html/assets/os.js', import.meta.url), 'utf8');
  for (const { id } of nav.TABS) {
    assert.ok(css.includes(`html[data-nav-hidden~=${id}] .os-nav nav a[href="#${id}"]`), `${id} css rule`);
    assert.ok(html.includes(`<a href="#${id}">`) || js.includes(`<a href="#${id}">`), `${id} link`);
  }
});
