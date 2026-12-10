// Scrapbook theme for the Today screen: the "next thing" sticky note, the Welcome back
// sticker and the Comebacks count. Read-only: it never writes data, it only reads what
// dashboard.js already loaded (published on globalThis.lifeOsToday and the 'life-today' event).
// Comebacks and "welcome back" are derived from existing habit logs and focus history,
// so nothing new is stored and there is no new backend field.

const esc = globalThis.lifeOsHtml.escapeHtml;
const t = (key, values) => globalThis.lifeOsI18n ? globalThis.lifeOsI18n.t(key, values) : key.replace(/\{(\w+)\}/g, (_, name) => values?.[name] ?? '');
const count = value => globalThis.lifeOsI18n ? globalThis.lifeOsI18n.number(value) : String(value);
const AWAY_DAYS = 3;           // this many quiet days in a row before a return counts as a comeback
const MAX_CHOICES = 6;
const DONE = /done|complete|finished|shipped|archive/i;
const DOING = /doing|progress|wip|working|active|today|now/i;

const LEAVES = `<svg viewBox="0 0 560 96" preserveAspectRatio="xMaxYMin meet" aria-hidden="true" focusable="false">
  <g class="la"><path d="M590 -10C560 40 480 66 410 44C436-14 510-40 590-10Z"/><path d="M360 -10C346 30 296 52 246 40C262 -6 314-26 360-10Z"/></g>
  <g class="lb"><path d="M500 -12C486 28 436 50 386 38C402-8 454-28 500-12Z"/><path d="M180 -8C182 22 150 44 112 40C112 8 140-14 180-8Z"/></g>
  <g class="lc"><path d="M300 -10C310 18 280 38 248 34C246 6 270-12 300-10Z"/><path d="M570 30C556 56 520 66 490 54C504 30 540 20 570 30Z"/></g>
</svg>`;

const SPROUT = `<svg class="sb-ico" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M24 43V27" style="stroke:var(--sb-green-deep)" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M24 29C24 18 16 11 5 12c0 11 8 18 19 17Z" style="fill:var(--sb-green)"/><path d="M24 25c0-9 7-16 18-15 0 10-7 16-18 15Z" style="fill:var(--sb-mint)"/><path d="M12 14c4 3 8 7 11 13" style="stroke:var(--sb-green-deep)" stroke-width="2" stroke-linecap="round" fill="none" opacity=".6"/></svg>`;
const LOOP = `<svg viewBox="0 0 48 48" width="30" height="30" aria-hidden="true" focusable="false"><path d="M38 24a14 14 0 1 1-4.6-10.4" style="stroke:var(--sb-ink)" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M39 7v11H28" style="stroke:var(--sb-ink)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`;

const dayDiff = (a, b) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 864e5);

// ── what to do next ────────────────────────────────────────────────
// Order: a card already in progress, then a habit not done today, then other open cards, then goals.
export function pickChoices(data) {
  const out = [];
  const cards = (data.cards || []).filter(item => item?.card?.title && !DONE.test(item.column || ''));
  const asCard = item => ({
    kind: 'work', sec: 'work', label: t('Kanban card'), href: '#kanban',
    title: String(item.card.title),
    meta: item.column && item.board ? t('{column} on {board}', { column: item.column, board: item.board }) : (item.column || item.board || '')
  });
  cards.filter(item => DOING.test(item.column || '')).slice(0, 2).forEach(item => out.push(asCard(item)));

  const doneToday = new Set(((data.logs || {})[data.today] || []).map(String));
  (data.habits || []).filter(habit => !doneToday.has(String(habit.id))).slice(0, 2).forEach(habit =>
    out.push({ kind: 'habit', sec: 'habits', label: t('Habit'), href: '#habittify', title: `${habit.icon || ''} ${habit.name}`.trim(), meta: t('A small one for today') }));

  cards.filter(item => !DOING.test(item.column || '')).slice(0, 2).forEach(item => out.push(asCard(item)));

  [...(data.goals || [])]
    .filter(entry => entry?.goal?.title)
    .sort((a, b) => (a.goal.deadline || '9999') < (b.goal.deadline || '9999') ? -1 : 1)
    .slice(0, 2)
    .forEach(({ goal }) => out.push({ kind: 'goal', sec: 'goals', label: t('Goal'), href: '#goals', title: String(goal.title), meta: goal.deadline ? t('Aiming for {date}', { date: goal.deadline }) : t('No deadline, no rush') }));
  return out.slice(0, MAX_CHOICES);
}

// ── comebacks ──────────────────────────────────────────────────────
// A comeback is an active day that follows at least AWAY_DAYS quiet days. Only positives are counted.
export function readRhythm(data) {
  const active = new Set();
  for (const [day, ids] of Object.entries(data.logs || {})) if (Array.isArray(ids) && ids.length) active.add(day);
  for (const [day, minutes] of Object.entries(data.focusByDay || {})) if (minutes > 0) active.add(day);
  const days = [...active].filter(day => day <= data.today).sort();
  let comebacks = 0;
  for (let i = 1; i < days.length; i++) if (dayDiff(days[i], days[i - 1]) - 1 >= AWAY_DAYS) comebacks++;
  const last = days[days.length - 1];
  const todayActive = active.has(data.today);
  const quietDays = last && last < data.today ? dayDiff(data.today, last) - 1 : 0;
  const prior = days[days.length - 2];
  return {
    comebacks,
    welcomeBack: !todayActive && quietDays >= AWAY_DAYS,
    justCameBack: todayActive && days.length > 1 && last === data.today && dayDiff(last, prior) - 1 >= AWAY_DAYS
  };
}

// ── rendering ──────────────────────────────────────────────────────
let host = null;
let choice = 0;
let choiceKey = '';
let lastData = null;
let lastHtml = '';

function mount() {
  const main = document.getElementById('dashboard');
  if (!main || host) return Boolean(host);
  const leaves = document.createElement('div');
  leaves.className = 'sb-leaves';
  leaves.innerHTML = LEAVES;
  main.prepend(leaves);
  host = document.createElement('section');
  host.className = 'sb-today';
  host.setAttribute('aria-label', t('Your next thing'));
  main.querySelector('.dash-topbar').after(host);
  host.addEventListener('click', event => {
    if (!event.target.closest('[data-another]')) return;
    choice += 1;
    render();
    host.querySelector('[data-another]')?.focus();
  });
  return true;
}

function render() {
  if (!mount() || !lastData) return;
  const choices = pickChoices(lastData);
  const rhythm = readRhythm(lastData);
  const key = choices.map(item => item.title).join('|');
  if (key !== choiceKey) { choiceKey = key; choice = 0; }
  const current = choices.length ? choices[choice % choices.length] : null;

  const kicker = rhythm.welcomeBack ? t('Just this one thing') : t('Next thing to do');
  const note = current ? `
    <h2 class="sb-next-title" dir="auto">${esc(current.title)}</h2>
    <p class="sb-next-meta"><span class="sb-type" data-sec="${current.sec}">${esc(current.label)}</span>${current.meta ? `<span dir="auto">${esc(current.meta)}</span>` : ''}</p>
    <div class="sb-next-actions"><a class="sb-btn" href="${current.href}">${t("Let's go")}</a>${choices.length > 1 ? `<button type="button" class="sb-link" data-another>${t('Show me another')}</button>` : ''}</div>`
    : `
    <h2 class="sb-next-title">${t("Nothing waiting. Pick one tiny thing.")}</h2>
    <p class="sb-next-meta">${t("Add a card, a habit or a goal, or simply rest.")}</p>
    <div class="sb-next-actions"><a class="sb-btn" href="#kanban">${t("Add a card")}</a></div>`;

  let side = '';
  if (rhythm.welcomeBack) side += `<div class="sb-welcome sb-sticker">${SPROUT}<div><h3>${t('Welcome back!')}</h3><p>${t("Good to see you. Let's start with just one thing.")}</p></div></div>`;
  else if (rhythm.justCameBack) side += `<div class="sb-welcome sb-sticker">${SPROUT}<div><h3>${t('You came back!')}</h3><p>${t('That is the hardest part, and it is counted.')}</p></div></div>`;
  side += `<div class="sb-comebacks sb-sticker"><span class="sb-ico">${LOOP}</span><div><div class="sb-big" aria-hidden="true">${count(rhythm.comebacks)}</div></div><div><div class="sb-hand">${t(rhythm.comebacks === 1 ? 'comeback' : 'comebacks')}</div><p>${rhythm.comebacks ? t('Every restart counts.') : t('Your first comeback will show up here.')}</p></div><span class="sr-only" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">${t(rhythm.comebacks === 1 ? '{count} comeback' : '{count} comebacks', { count: count(rhythm.comebacks) })}</span></div>`;

  const html = `<article class="sb-note sb-next${rhythm.welcomeBack ? ' is-gentle' : ''}" aria-live="polite"><i class="sb-tape" aria-hidden="true"></i><span class="sb-hand sb-note-kicker">${kicker}</span>${note}</article><aside class="sb-side" aria-label="${t('Your comebacks')}">${side}</aside>`;
  if (html === lastHtml) return;
  lastHtml = html;
  host.innerHTML = html;
}

function update(data) { lastData = data; render(); }

addEventListener('life-today', event => update(event.detail));
if (globalThis.lifeOsToday) update(globalThis.lifeOsToday);
