// Focus heat map panel: draws the yearly, monthly and weekly grids from focus-heatmap.js and wires up
// the range switch, previous/next, tag filter, day details and arrow-key navigation.
import { ask } from './ask.js?v=ask-1';
import { gridFor, glance, addDays, dayMs, startOfWeek } from './focus-heatmap.js?v=heat-2';
import { canBackfill, editsLeft, manualSessions, saveManual, removeManual, EDITS_PER_DAY, BACKFILL_DAYS } from './focus-backfill.js?v=stop-1';

const STEP = { // arrow key -> days to move, per view (the year grid runs down the days, the others across)
  year: { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 },
  month: { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 },
  week: { ArrowLeft: -1, ArrowRight: 1 },
};

// root: the panel element. getData(): the focus state ({history, tags}). today(): today's day key.
// save(): persists the focus state after a session is added, edited or removed by hand.
// The panel can be minimised to a single row of at-a-glance totals; that choice is a per-device preference.
const PREF = 'edi_focus_heat_collapsed';
// Minimised until the person expands it: the row carries today's numbers, which used to live on the timer card.
const readCollapsed = () => { try { return localStorage.getItem(PREF) !== '0'; } catch { return true; } };
const saveCollapsed = value => { try { localStorage.setItem(PREF, value ? '1' : '0'); } catch { /* Storage may be unavailable. */ } };

export function mountHeatmap({ root, getData, today, i18n, save = () => {} }) {
  const { t, number, date } = i18n;
  const esc = value => lifeOsHtml.escapeHtml(value);
  const $ = selector => root.querySelector(selector);
  const state = { view: 'year', offset: 0, tag: null, focusDay: null, collapsed: readCollapsed() };
  let signature = '', cellMap = {};

  // Day keys are Gregorian; format them in UTC so a locale's own calendar or timezone never moves a day.
  const fmt = (key, options) => date(dayMs(key), { timeZone: 'UTC', calendar: 'gregory', ...options });
  const minutesText = m => m < 60 ? t('{minutes} min', { minutes: number(m) })
    : m % 60 ? t('{hours} h {minutes} min', { hours: number(Math.floor(m / 60)), minutes: number(m % 60) })
    : t('{hours} h', { hours: number(m / 60) });
  const sessionsText = n => n === 1 ? t('1 session') : t('{count} sessions', { count: number(n) });
  const daysText = n => n === 1 ? t('1 day') : t('{count} days', { count: number(n) });
  const dayNumber = key => number(Number(key.slice(8)));

  const tagOf = (data, id) => data.tags.find(x => x.id === id);
  const tagName = (data, id) => (id && tagOf(data, id)?.name) || t('No tag');
  const tagColor = (data, id) => (id && tagOf(data, id)?.color) || '#9a8f7a';

  function summary(cell) {
    return cell.minutes ? `${minutesText(cell.minutes)}, ${sessionsText(cell.sessions)}` : t('No focus sessions');
  }
  function cellLabel(cell) {
    return `${fmt(cell.day, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}: ${summary(cell)}`;
  }
  const live = cell => !cell.future && !cell.outside;

  // ---- pieces ----
  function renderFilter(data) {
    const used = new Set(data.history.map(h => h.tag).filter(Boolean));
    const tags = data.tags.filter(x => !x.archived || used.has(x.id));
    $('#fhFilter').innerHTML = [`<button type="button" class="tag-pill" data-tag="" aria-pressed="${!state.tag}">${esc(t('All tags'))}</button>`]
      .concat(tags.map(x => `<button type="button" class="tag-pill" data-tag="${esc(x.id)}" style="--tag:${esc(x.color)}" aria-pressed="${state.tag === x.id}"><i class="tag-dot" aria-hidden="true"></i>${esc(x.name)}</button>`)).join('');
  }

  function rangeText(grid) {
    if (grid.kind === 'month') return fmt(grid.from, { month: 'long', year: 'numeric' });
    if (grid.kind === 'week') return `${fmt(grid.from, { month: 'short', day: 'numeric' })} – ${fmt(grid.to, { month: 'short', day: 'numeric', year: 'numeric' })}`;
    return `${fmt(grid.from, { month: 'short', year: 'numeric' })} – ${fmt(grid.to, { month: 'short', year: 'numeric' })}`;
  }

  const weekdayName = (grid, i, width = 'short') => fmt(addDays(startOfWeek(grid.from), i), { weekday: width });

  function cellButton(cell, data, inner = '') {
    if (!live(cell)) return `<i class="fh-cell" data-empty="${cell.outside ? 'outside' : 'future'}">${inner}</i>`;
    return `<button type="button" class="fh-cell" tabindex="-1" data-day="${cell.day}" data-level="${cell.level}" aria-label="${esc(cellLabel(cell))}">${inner}</button>`;
  }

  function yearHtml(grid, data) {
    const months = grid.labels.map(l => `<span style="grid-column:${l.column + 1}">${esc(fmt(`${l.year}-${String(l.month).padStart(2, '0')}-01`, { month: 'short' }))}</span>`).join('');
    const names = Array.from({ length: 7 }, (_, i) => `<span>${i % 2 ? esc(weekdayName(grid, i)) : ''}</span>`).join('');
    const cells = grid.columns.map(column => column.map(c => cellButton(c, data)).join('')).join('');
    return `<div class="fh-year" style="--cols:${grid.columns.length}"><span></span><div class="fh-months">${months}</div><div class="fh-days" aria-hidden="true">${names}</div><div class="fh-cells">${cells}</div></div>`;
  }

  function monthHtml(grid, data) {
    const names = Array.from({ length: 7 }, (_, i) => `<span>${esc(weekdayName({ from: grid.columns[0][0].day }, i))}</span>`).join('');
    const cells = grid.columns.map(row => row.map(c => cellButton(c, data, c.outside ? '' : `<span>${dayNumber(c.day)}</span>`)).join('')).join('');
    return `<div class="fh-month"><div class="fh-weekdays" aria-hidden="true">${names}</div><div class="fh-mgrid">${cells}</div></div>`;
  }

  function weekHtml(grid, data) {
    const bars = grid.columns[0].map(c => {
      const pct = grid.max ? (c.minutes / grid.max) * 100 : 0;
      const segments = c.tags.map(x => `<i style="--tag:${esc(tagColor(data, x.id))};flex:${x.minutes}"></i>`).join('');
      const label = live(c) ? ` data-day="${c.day}" tabindex="-1" aria-label="${esc(cellLabel(c))}"` : ' data-empty="future"';
      return `<${live(c) ? 'button type="button"' : 'div'} class="fh-bar"${label}><b>${c.minutes ? esc(minutesText(c.minutes)) : ''}</b><span class="fh-stack"><span style="height:${pct}%">${segments}</span></span><em>${esc(fmt(c.day, { weekday: 'short' }))}</em><small>${dayNumber(c.day)}</small></${live(c) ? 'button' : 'div'}>`;
    }).join('');
    return `<div class="fh-week">${bars}</div>`;
  }

  function renderFoot(grid) {
    const { stats } = grid;
    $('#fhTotals').innerHTML = [
      [minutesText(stats.minutes), t('Total focus')],
      [number(stats.sessions), t('Sessions')],
      [number(stats.activeDays), t('Active days')],
      [daysText(stats.bestStreak), t('Best streak')],
    ].map(([value, label]) => `<div><strong>${esc(value)}</strong><span>${esc(label)}</span></div>`).join('');
  }

  function showDay(cell, data) {
    const title = fmt(cell.day, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    const split = cell.tags.length ? `<ul>${cell.tags.map(x => `<li style="--tag:${esc(tagColor(data, x.id))}"><i class="tag-dot" aria-hidden="true"></i>${esc(tagName(data, x.id))} · ${esc(minutesText(x.minutes))}</li>`).join('')}</ul>` : '';
    $('#fhDetail').innerHTML = `<strong>${esc(title)}</strong> <span>${esc(summary(cell))}</span>${split}${editHtml(cell, data)}`;
  }

  // Missed sessions: a quiet text link on the last few days, plus a chip per session added by hand.
  function editHtml(cell, data) {
    if (!canBackfill(cell.day, today())) return '';
    const chips = manualSessions(data, cell.day).map(h => `<button type="button" class="fh-manual" data-edit="${esc(h.id)}" style="--tag:${esc(tagColor(data, h.tag))}" title="${esc(t('Edit this added session'))}"><i class="tag-dot" aria-hidden="true"></i>${esc(t('Added'))} · ${esc(minutesText(h.minutes))}${h.tag ? ` · ${esc(tagName(data, h.tag))}` : ''}</button>`).join('');
    const add = editsLeft(data, today())
      ? `<button type="button" class="fh-add-link" data-add="${cell.day}">${esc(t('+ add missed session'))}</button>`
      : `<span class="fh-add-spent">${esc(t('No history edits left today'))}</span>`;
    return `<div class="fh-edits">${chips}${add}</div>`;
  }

  // ---- add / edit form ----
  const form = $('#fhAdd');
  let editing = null; // { day, id, tag }
  function formTags(data) {
    const tags = data.tags.filter(x => !x.archived || x.id === editing.tag);
    $('#fhAddTags').innerHTML = tags.map(x => `<button type="button" class="tag-pill" data-tag="${esc(x.id)}" style="--tag:${esc(x.color)}" aria-pressed="${editing.tag === x.id}"><i class="tag-dot" aria-hidden="true"></i>${esc(x.name)}</button>`).join('');
  }
  function formNote(data) {
    const left = editsLeft(data, today());
    $('#fhAddNote').textContent = t('{left} of {total} history edits left today.', { left: number(left), total: number(EDITS_PER_DAY) });
  }
  function openForm(day, id = null) {
    const data = getData();
    const record = id && manualSessions(data, day).find(h => h.id === id);
    editing = { day, id: record ? id : null, tag: record ? record.tag || null : data.activeTag || null };
    $('#fhAddTitle').textContent = `${t(record ? 'Edit added session' : 'Add a missed session')} · ${fmt(day, { weekday: 'short', month: 'short', day: 'numeric' })}`;
    $('#fhAddMin').value = record ? record.minutes : data.lengths.focus;
    $('#fhAddMin').setCustomValidity('');
    $('#fhSave').textContent = t(record ? 'Save' : 'Add');
    $('#fhDelete').hidden = !record;
    formTags(data); formNote(data);
    form.hidden = false;
    $('#fhAddMin').focus(); $('#fhAddMin').select();
  }
  function closeForm() { form.hidden = true; editing = null; }
  function changed() { save(); update(true); if (cellMap[state.focusDay]) showDay(cellMap[state.focusDay], getData()); }

  $('#fhDetail').addEventListener('click', e => {
    const add = e.target.closest('[data-add]'), edit = e.target.closest('[data-edit]');
    if (add) openForm(add.dataset.add);
    else if (edit) { const h = getData().history.find(x => x.manual && x.id === edit.dataset.edit); if (h) openForm(h.day, h.id); }
  });
  $('#fhAddTags').addEventListener('click', e => {
    const pill = e.target.closest('.tag-pill');
    if (!pill || !editing) return;
    editing.tag = editing.tag === pill.dataset.tag ? null : pill.dataset.tag;
    formTags(getData());
  });
  $('#fhAddMin').addEventListener('input', () => $('#fhAddMin').setCustomValidity(''));
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (!editing) return;
    const result = saveManual(getData(), { id: editing.id, day: editing.day, minutes: $('#fhAddMin').value, tag: editing.tag }, today());
    if (result) { $('#fhAddMin').setCustomValidity(t(result.error, Object.fromEntries(Object.entries(result.vars).map(([k, v]) => [k, number(v)])))); $('#fhAddMin').reportValidity(); return; }
    state.focusDay = editing.day;
    closeForm(); changed();
  });
  $('#fhDelete').addEventListener('click', async () => {
    const entry = editing;
    if (entry?.id && await ask(t('Remove this added session?'), t('Remove'))) { removeManual(getData(), entry.id); state.focusDay = entry.day; closeForm(); changed(); }
  });
  $('#fhCancel').addEventListener('click', closeForm);
  form.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closeForm(); } });

  // The minimised row: sessions and minutes focused today, and this month's focus time at the far end.
  function renderGlance(data) {
    const g = glance(data.history, today());
    const stat = (value, label, cls = '') => `<div${cls}><strong>${esc(value)}</strong><span>${esc(label)}</span></div>`;
    $('#fhGlance').innerHTML = stat(number(g.today.sessions), t('sessions today'))
      + stat(number(g.today.minutes), t('minutes focused'))
      + stat(minutesText(g.month.minutes), t('this month'), ' class="fh-glance-end"');
  }
  function applyCollapsed() {
    root.dataset.collapsed = String(state.collapsed);
    $('#fhToggle').setAttribute('aria-expanded', String(!state.collapsed));
    $('#fhContent').hidden = state.collapsed;
  }

  // ---- render ----
  function update(force = false) {
    const data = getData();
    const manual = data.history.filter(h => h && h.manual).map(h => `${h.id}:${h.minutes}:${h.tag || ''}`).join(',');
    const sig = [today(), data.history.length, manual, data.backfill?.count, JSON.stringify(data.tags), state.view, state.offset, state.tag, state.collapsed].join('|');
    if (!force && sig === signature) return;
    signature = sig;
    renderGlance(data);
    applyCollapsed();
    if (state.collapsed) return; // the grid is only drawn while it is visible
    if (state.tag && !data.tags.some(x => x.id === state.tag)) state.tag = null;

    const grid = gridFor(state.view, data.history, today(), state.offset, state.tag);
    root.style.setProperty('--fh', state.tag ? tagColor(data, state.tag) : 'var(--fh-default)');
    root.dataset.view = state.view;
    for (const b of root.querySelectorAll('[data-fh]')) b.setAttribute('aria-pressed', String(b.dataset.fh === state.view));
    // Earlier ranges stay reachable while they hold days a missed session can still be added to.
    $('#fhPrev').disabled = !grid.hasEarlier && addDays(today(), -BACKFILL_DAYS) >= grid.from;
    $('#fhNext').disabled = !grid.hasLater;
    $('#fhRange').textContent = rangeText(grid);
    renderFilter(data);

    const body = $('#fhBody');
    body.innerHTML = state.view === 'week' ? weekHtml(grid, data) : state.view === 'month' ? monthHtml(grid, data) : yearHtml(grid, data);
    if (state.view === 'year') body.scrollLeft = body.scrollWidth; // open on the most recent weeks
    renderFoot(grid);

    const cells = grid.columns.flat().filter(live);
    const rove = cells.find(c => c.day === state.focusDay) || cells[cells.length - 1];
    if (rove) {
      state.focusDay = rove.day;
      body.querySelector(`[data-day="${rove.day}"]`)?.setAttribute('tabindex', '0');
    }
    const detail = $('#fhDetail');
    if (!grid.stats.sessions) detail.textContent = t('No focus sessions in this range yet.');
    else if (rove && rove.minutes) showDay(rove, data);
    else detail.textContent = t('Hover or tap a day to see its sessions.');
    cellMap = Object.fromEntries(cells.map(c => [c.day, c]));
  }

  // ---- events ----
  function focusCell(day, { move = false } = {}) {
    const el = $('#fhBody').querySelector(`[data-day="${day}"]`);
    if (!el) return false;
    $('#fhBody').querySelector('[tabindex="0"]')?.setAttribute('tabindex', '-1');
    el.setAttribute('tabindex', '0');
    state.focusDay = day;
    if (move) el.focus();
    if (cellMap[day]) showDay(cellMap[day], getData());
    return true;
  }
  const cellAt = event => event.target.closest?.('[data-day]');
  const fhBody = $('#fhBody');
  fhBody.addEventListener('mouseover', e => { const el = cellAt(e); if (el && cellMap[el.dataset.day]) showDay(cellMap[el.dataset.day], getData()); });
  // Hovering previews other days; leaving the grid goes back to the day you picked, so its links stay reachable.
  fhBody.addEventListener('mouseleave', () => { if (cellMap[state.focusDay]) showDay(cellMap[state.focusDay], getData()); });
  fhBody.addEventListener('click', e => { const el = cellAt(e); if (el) focusCell(el.dataset.day); });
  fhBody.addEventListener('focusin', e => { const el = cellAt(e); if (el) focusCell(el.dataset.day); });
  fhBody.addEventListener('keydown', e => {
    const el = cellAt(e), step = STEP[state.view][e.key];
    if (!el || !step) return;
    e.preventDefault();
    focusCell(addDays(el.dataset.day, step), { move: true });
  });

  for (const b of root.querySelectorAll('[data-fh]')) b.addEventListener('click', () => { state.view = b.dataset.fh; state.offset = 0; state.focusDay = null; update(true); });
  $('#fhPrev').addEventListener('click', () => { state.offset++; state.focusDay = null; update(true); });
  $('#fhNext').addEventListener('click', () => { state.offset = Math.max(0, state.offset - 1); state.focusDay = null; update(true); });
  $('#fhFilter').addEventListener('click', e => {
    const pill = e.target.closest('.tag-pill');
    if (!pill) return;
    state.tag = pill.dataset.tag || null;
    state.offset = 0;
    update(true);
  });

  // Opening unfolds the card from its current height while the heat map fades in; closing does the reverse.
  // A click halfway through starts again from wherever the card is.
  let folding = [];
  function toggleFold() {
    const from = root.offsetHeight, content = $('#fhContent');
    const faded = content.hidden ? 0 : Number(getComputedStyle(content).opacity);
    folding.forEach(animation => animation.cancel()); folding = [];
    if (!state.collapsed) closeForm();
    state.collapsed = !state.collapsed; saveCollapsed(state.collapsed); update(true);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const to = root.offsetHeight, closing = state.collapsed;
    content.hidden = false; // stays in view while it folds away
    const timing = { duration: closing ? 260 : 380, easing: 'cubic-bezier(.22,1,.36,1)' };
    const box = { boxSizing: 'border-box', overflow: 'clip' };
    const fold = root.animate([{ ...box, height: from + 'px' }, { ...box, height: to + 'px' }], timing);
    folding = [fold,
      content.animate([{ opacity: faded }, { opacity: closing ? 0 : 1 }], { duration: closing ? 160 : 380, easing: 'ease-out', fill: 'forwards' }),
      $(closing ? '#fhGlance' : '.fh-controls').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' })];
    const running = folding;
    fold.onfinish = () => { content.hidden = state.collapsed; running.forEach(animation => animation.cancel()); };
  }
  $('#fhToggle').addEventListener('click', toggleFold);

  update(true);
  requestAnimationFrame(() => root.classList.add('fh-ready')); // animate the chevron only for toggles, not the first paint
  return { update };
}
