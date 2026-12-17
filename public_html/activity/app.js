// Activity: the log of every saved change (activity.php), dressed up as a
// "Time Machine". XP, levels, streaks and stickers are worked out here from the
// log itself, so nothing extra is stored. Rewind restores one section to the
// version it had before a change, through appStorage so open apps update.
(async () => {
  await window.appStorageReady;
  const {t, number, date, digits} = window.lifeOsI18n;
  const esc = globalThis.lifeOsHtml.escapeHtml;
  const $ = id => document.getElementById(id);
  const n = value => number(value);

  const SECTIONS = {
    focus: {label: t('Focus'), icon: '⏱️', color: 'teal', href: '#focus'},
    finance: {label: t('Finance'), icon: '💸', color: 'lilac', href: '#finance'},
    habits: {label: t('Habittify'), icon: '🌿', color: 'green', href: '#habittify'},
    kanban: {label: t('Kanban'), icon: '🗂️', color: 'coral', href: '#kanban'},
    goals: {label: t('Goals'), icon: '🎯', color: 'yellow', href: '#goals'},
    notes: {label: t('Notes'), icon: '📌', color: 'peach', href: '#notes'},
    notepad: {label: t('Notepad'), icon: '📝', color: 'mint', href: '#notepad'},
    todo: {label: t('Todo'), icon: '✅', color: 'green', href: '#todo'},
    growth: {label: t('Growth'), icon: '🌱', color: 'green', href: '#growth'},
    calendar: {label: t('Calendar'), icon: '📅', color: 'teal', href: '#calendar'},
    settings: {label: t('Settings'), icon: '⚙️', color: 'cream', href: '#settings'},
  };
  const LEVELS = [t('Rookie'), t('Tinkerer'), t('Keeper'), t('Archivist'), t('Chronicler'), t('Time Lord')];

  // XP: every logged change is worth 10, plus 1 per extra save merged into it
  // (up to 10). A rescue (rewind) is worth 25. Level n needs 50·n² XP.
  const xpOf = entry => entry.action === 'restore' ? 25 : 10 + Math.min(entry.edits - 1, 10);
  const levelOf = xp => Math.floor(Math.sqrt(xp / 50)) + 1;
  const levelFloor = level => 50 * (level - 1) ** 2;

  const dayKey = ms => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const clock = ms => date(new Date(ms), {hour: 'numeric', minute: '2-digit'});

  let entries = [];
  let stats = null;
  let filter = '';
  let thisDevice = '';
  let loading = false;
  let exhausted = false;

  // The server hashes device keys before sending them; hash ours the same way.
  if (appStorage.clientId && crypto.subtle) {
    try {
      const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('c:' + appStorage.clientId));
      thisDevice = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
    } catch { /* not a secure context */ }
  }

  async function fetchPage(before) {
    const url = new URL('/activity.php', location.origin);
    if (before) url.searchParams.set('before', before);
    if (filter) url.searchParams.set('section', filter);
    const response = await fetch(url, {headers: {Accept: 'application/json'}, cache: 'no-store', redirect: 'error'});
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || t('Unable to read the activity log.'));
    return payload;
  }

  async function load(reset = true) {
    if (loading) return;
    loading = true;
    try {
      const payload = await fetchPage(reset ? null : entries.at(-1)?.id);
      if (reset) { entries = payload.entries; if (payload.stats) stats = payload.stats; }
      else entries = entries.concat(payload.entries);
      exhausted = payload.entries.length < 40;
      if (reset && !filter && payload.stats) renderStats();
      renderTimeline();
    } catch (error) {
      toast(error.message, 'sad');
    } finally { loading = false; }
  }

  // ── scoreboard, level and stickers ──────────────────────────────
  function streakOf(days) {
    const set = new Set(days.map(dayKey));
    const cursor = new Date();
    if (!set.has(dayKey(cursor.getTime()))) cursor.setDate(cursor.getDate() - 1);
    let streak = 0;
    while (set.has(dayKey(cursor.getTime()))) { streak++; cursor.setDate(cursor.getDate() - 1); }
    return streak;
  }

  function renderStats() {
    const s = stats;
    const xp = s.xp;
    const level = levelOf(xp);
    const from = levelFloor(level), to = levelFloor(level + 1);
    const pct = Math.round(((xp - from) / (to - from)) * 100);
    $('levelNumber').textContent = n(level);
    $('levelTitle').textContent = LEVELS[Math.min(level, LEVELS.length) - 1];
    $('xpFill').style.width = pct + '%';
    $('xpBar').setAttribute('aria-valuenow', String(pct));
    $('xpText').textContent = t('{xp} XP · {left} to level {next}', {xp: n(xp), left: n(to - xp), next: n(level + 1)});
    const streak = streakOf(s.days);
    $('statChanges').textContent = n(s.edits);
    $('statStreak').textContent = streak ? n(streak) + ' 🔥' : n(0);
    $('statRescues').textContent = n(s.restores);
    $('statDevices').textContent = n(s.devices);
    renderBadges(s, streak);
    renderFilters(s);
  }

  function renderBadges(s, streak) {
    const hours = s.days.map(ms => new Date(ms).getHours());
    const perDay = {};
    for (const ms of s.days) perDay[dayKey(ms)] = (perDay[dayKey(ms)] || 0) + 1;
    const busiest = Math.max(0, ...Object.values(perDay));
    const sections = Object.keys(s.sections).length;
    const badges = [
      {icon: '🌟', name: t('First steps'), hint: t('Log your first change'), got: s.entries >= 1},
      {icon: '🛟', name: t('Rescuer'), hint: t('Rewind a mistake'), got: s.restores >= 1},
      {icon: '⏳', name: t('Time Lord'), hint: t('Rewind 5 times'), got: s.restores >= 5},
      {icon: '🦉', name: t('Night owl'), hint: t('Edit after 11 pm'), got: hours.some(h => h >= 23 || h < 4)},
      {icon: '🐦', name: t('Early bird'), hint: t('Edit before 7 am'), got: hours.some(h => h >= 4 && h < 7)},
      {icon: '🧭', name: t('Explorer'), hint: t('Change 5 different sections'), got: sections >= 5},
      {icon: '🤹', name: t('Juggler'), hint: t('Edit from 2 devices'), got: s.devices >= 2},
      {icon: '🏃', name: t('Marathon'), hint: t('30 changes in one day'), got: busiest >= 30},
      {icon: '🔥', name: t('On a roll'), hint: t('A 7-day streak'), got: streak >= 7},
      {icon: '🌿', name: t('Green thumb'), hint: t('10 habit check-ins or edits'), got: (s.sections.habits || 0) >= 10},
    ];
    const got = badges.filter(b => b.got).length;
    $('badgeCount').textContent = t('{got} of {total}', {got: n(got), total: n(badges.length)});
    $('badges').innerHTML = badges.map((b, i) => `<li class="tm-badge${b.got ? ' got' : ''}" style="--r:${((i * 37) % 7) - 3}deg" title="${esc(b.hint)}"><span class="tm-badge-icon" aria-hidden="true">${b.got ? b.icon : '🔒'}</span><span class="tm-badge-name">${esc(b.name)}</span><span class="tm-badge-hint">${esc(b.got ? t('Unlocked') : b.hint)}</span></li>`).join('');
  }

  function renderFilters(s) {
    const chips = [['', t('Everything'), s.entries, '✨']].concat(Object.entries(s.sections).sort((a, b) => b[1] - a[1]).map(([id, count]) => [id, SECTIONS[id]?.label || id, count, SECTIONS[id]?.icon || '•']));
    $('filters').innerHTML = chips.map(([id, label, count, icon]) => `<button type="button" class="tm-filter" data-section="${esc(id)}" aria-pressed="${id === filter}"><span aria-hidden="true">${icon}</span> ${esc(label)} <span class="tm-filter-count">${esc(n(count))}</span></button>`).join('');
  }

  // ── timeline ────────────────────────────────────────────────────
  function summaryText(entry) {
    const s = entry.summary || {};
    if (s.checkin) {
      const [y, m, d] = s.checkin.date.split('-').map(Number);
      const day = date(new Date(y, m - 1, d), {month: 'short', day: 'numeric'});
      return s.checkin.done ? t('Checked off “{habit}” for {day}', {habit: s.checkin.habit, day}) : t('Unchecked “{habit}” for {day}', {habit: s.checkin.habit, day});
    }
    const quote = list => list.map(name => `“${name}”`).join(', ');
    const parts = [];
    if (s.added) parts.push(s.names?.added?.length ? t('Added {names}', {names: quote(s.names.added)}) + (s.added > s.names.added.length ? ' ' + t('and {count} more', {count: n(s.added - s.names.added.length)}) : '') : t('{count} added', {count: n(s.added)}));
    if (s.changed) parts.push(s.names?.changed?.length ? t('Changed {names}', {names: quote(s.names.changed)}) + (s.changed > s.names.changed.length ? ' ' + t('and {count} more', {count: n(s.changed - s.names.changed.length)}) : '') : t('{count} changed', {count: n(s.changed)}));
    if (s.removed) parts.push(s.names?.removed?.length ? t('Removed {names}', {names: quote(s.names.removed)}) + (s.removed > s.names.removed.length ? ' ' + t('and {count} more', {count: n(s.removed - s.names.removed.length)}) : '') : t('{count} removed', {count: n(s.removed)}));
    if (!parts.length) parts.push(s.tweaked ? t('Tweaked settings or order') : t('Saved'));
    return parts.join(' · ');
  }

  function dayLabel(key) {
    const today = dayKey(Date.now());
    const y = new Date(); y.setDate(y.getDate() - 1);
    if (key === today) return t('Today');
    if (key === dayKey(y.getTime())) return t('Yesterday');
    const [yy, mm, dd] = key.split('-').map(Number);
    return date(new Date(yy, mm - 1, dd), {weekday: 'long', month: 'long', day: 'numeric'});
  }

  function deviceIcon(entry) {
    if (entry.source === 'api') return '🤖';
    if (entry.source === 'cli') return '🖥️';
    return /iPhone|Android/.test(entry.device) ? '📱' : /iPad/.test(entry.device) ? '📲' : '💻';
  }

  function entryHtml(entry, latestOfKey) {
    const sec = SECTIONS[entry.section] || {label: entry.section, icon: '•', color: 'cream', href: ''};
    const time = entry.lastAt - entry.at > 60000 ? `${clock(entry.at)}–${clock(entry.lastAt)}` : clock(entry.at);
    const mine = thisDevice && entry.deviceKey === thisDevice;
    const restore = entry.action === 'restore';
    const label = entry.summary?.category ? t('Habit categories') : sec.label;
    const title = restore ? t('Rewound {section}', {section: label}) : label;
    const extra = entry.edits > 1 ? `<span class="tm-pill">${esc(t('{count} saves', {count: n(entry.edits)}))}</span>` : '';
    const button = entry.logOnly ? ''
      : entry.restorable
      ? `<button type="button" class="tm-rewind" data-entry="${entry.id}"><span aria-hidden="true">⏪</span> ${esc(latestOfKey ? t('Undo') : t('Rewind to before'))}</button>`
      : `<span class="tm-pill tm-new">${esc(t('Brand new'))}</span>`;
    return `<li class="tm-entry${restore ? ' is-restore' : ''}" data-color="${sec.color}">
      <span class="tm-entry-icon sb-chip" aria-hidden="true">${restore ? '🛟' : sec.icon}</span>
      <div class="tm-entry-body">
        <div class="tm-entry-top"><strong>${esc(title)}</strong><span class="tm-xp-chip">${esc(t('+{xp} XP', {xp: n(xpOf(entry))}))}</span></div>
        <p class="tm-entry-summary">${esc(summaryText(entry))}</p>
        <p class="tm-entry-meta"><time datetime="${new Date(entry.at).toISOString()}">${esc(digits(time))}</time> · <span aria-hidden="true">${deviceIcon(entry)}</span> ${esc(entry.device)}${mine ? ` <span class="tm-pill tm-mine">${esc(t('This device'))}</span>` : ''} ${extra}</p>
      </div>
      <div class="tm-entry-actions">${button}</div>
    </li>`;
  }

  function renderTimeline() {
    $('empty').hidden = entries.length > 0;
    $('more').hidden = exhausted || !entries.length;
    const seen = new Set();
    const groups = new Map();
    for (const entry of entries) {
      const latest = !seen.has(entry.key);
      seen.add(entry.key);
      const key = dayKey(entry.at);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(entryHtml(entry, latest));
    }
    $('timeline').innerHTML = [...groups].map(([key, items]) => {
      const dayXp = entries.filter(e => dayKey(e.at) === key).reduce((sum, e) => sum + xpOf(e), 0);
      return `<section class="tm-day"><h3 class="tm-day-title"><span class="sb-hand">${esc(dayLabel(key))}</span><span class="tm-day-xp">${esc(t('+{xp} XP', {xp: n(dayXp)}))}</span></h3><ol class="tm-entries">${items.join('')}</ol></section>`;
    }).join('');
  }

  // ── rewind ──────────────────────────────────────────────────────
  function ask(entry) {
    const sec = SECTIONS[entry.section] || {label: entry.section};
    const later = entries.filter(e => e.key === entry.key && e.id > entry.id).length;
    $('confirmText').textContent = t('{section} goes back to how it was just before {time}.', {section: sec.label, time: digits(clock(entry.at)) + ' · ' + dayLabel(dayKey(entry.at))});
    $('confirmWarn').hidden = later === 0;
    $('confirmWarn').textContent = later ? t('{count} later changes to {section} will be replaced too. You can rewind this rewind afterwards.', {count: n(later), section: sec.label}) : '';
    const dialog = $('confirm');
    dialog.returnValue = '';
    dialog.showModal();
    return new Promise(resolve => dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), {once: true}));
  }

  async function rewind(entry) {
    if (!(await ask(entry))) return;
    try {
      if (entry.section === 'habits') await rewindHabit(entry);
      else await rewindDocument(entry);
      celebrate();
      toast(t('Rescued! {section} is back. +25 XP', {section: SECTIONS[entry.section]?.label || entry.section}), 'happy');
      await load();
    } catch (error) {
      toast(error.message, 'sad');
    }
  }

  // Habittify rows are not shared documents: post directly, then reload Habittify if it is open.
  async function rewindHabit(entry) {
    const response = await fetch('/activity.php', {
      method: 'POST', redirect: 'error',
      headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': await appStorage.csrfToken(), ...(appStorage.clientId ? {'X-Client-Id': appStorage.clientId} : {})},
      body: JSON.stringify({entry: entry.id}),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) throw new Error(result.error || t('Rewind failed.'));
    try { const frame = window.top.document.getElementById('habittify'); if (frame?.getAttribute('src')) frame.contentWindow.location.reload(); } catch { /* not inside the shell */ }
  }

  async function rewindDocument(entry) {
      await appStorage.sync();
      await appStorage.mutateItems([entry.key], async ({csrf, revisions}) => {
        const response = await fetch('/activity.php', {
          method: 'POST', redirect: 'error',
          headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': csrf, ...(appStorage.clientId ? {'X-Client-Id': appStorage.clientId} : {})},
          body: JSON.stringify({entry: entry.id, expectedRevision: revisions[entry.key]}),
        });
        const result = await response.json().catch(() => ({}));
        if (response.status === 409) throw new Error(t('That section just changed somewhere else. Try again.'));
        if (!response.ok || !result.ok) throw new Error(result.error || t('Rewind failed.'));
        return {updates: {[result.key]: {value: result.value, revision: result.revision}}};
      });
  }

  function celebrate() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = $('confetti');
    const colors = ['--sb-coral', '--sb-yellow', '--sb-green', '--sb-teal', '--sb-lilac', '--sb-peach'];
    box.innerHTML = Array.from({length: 60}, (_, i) => `<i style="--x:${Math.random() * 100}vw;--d:${(Math.random() * 0.6 + 0.9).toFixed(2)}s;--delay:${(Math.random() * 0.25).toFixed(2)}s;--spin:${Math.round(Math.random() * 720 - 360)}deg;background:var(${colors[i % colors.length]})"></i>`).join('');
    box.classList.remove('go'); void box.offsetWidth; box.classList.add('go');
    setTimeout(() => { box.classList.remove('go'); box.innerHTML = ''; }, 2000);
  }

  let toastTimer;
  function toast(text, mood) {
    const el = $('toast');
    el.textContent = text;
    el.dataset.mood = mood;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 4200);
  }

  // ── wiring ──────────────────────────────────────────────────────
  $('timeline').addEventListener('click', event => {
    const button = event.target.closest('.tm-rewind');
    if (!button) return;
    const entry = entries.find(e => e.id === Number(button.dataset.entry));
    if (entry) rewind(entry);
  });
  $('filters').addEventListener('click', event => {
    const chip = event.target.closest('.tm-filter');
    if (!chip) return;
    filter = chip.dataset.section;
    for (const other of $('filters').querySelectorAll('.tm-filter')) other.setAttribute('aria-pressed', String(other === chip));
    load();
  });
  $('more').addEventListener('click', () => load(false));
  // Edits made in other apps show up when you come back here.
  let refresh;
  const soon = () => { clearTimeout(refresh); refresh = setTimeout(() => { if (!document.hidden) load(); }, 1200); };
  addEventListener('app-storage-change', soon);
  addEventListener('message', event => { if (event.origin === location.origin && event.data?.type === 'activity-refresh') load(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });

  load();
})();
