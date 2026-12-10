// Collector-card view of the active board: every card becomes a numbered collector card.
// Read-only: it only draws what is already in `state` and opens the normal card editor.
// Stages are the board's own lists, in order. Lists a card has not reached yet show as "?" silhouettes.
// Only active while the scrapbook theme is on (body.sb-theme); otherwise the normal board is shown.
// The chosen view is kept in this browser only (localStorage), not in the saved boards.
(function () {
  const t = (key, values) => window.lifeOsI18n ? window.lifeOsI18n.t(key, values) : key.replace(/\{(\w+)\}/g, (_, name) => values?.[name] ?? '');
  const VIEW_KEY = 'kanban_view_pref';
  const MAX_LEFT = 3;
  const MAX_TYPES = 3;
  const themed = document.body.classList.contains('sb-theme');
  const host = document.getElementById('collectorView');
  const main = document.getElementById('boardMain');
  const switcher = document.getElementById('viewSwitch');
  if (!host || !main || !switcher) return;
  if (!themed) { switcher.hidden = true; host.hidden = true; return; }
  switcher.hidden = false;

  let view = 'board';
  try { view = localStorage.getItem(VIEW_KEY) === 'projects' ? 'projects' : 'board'; } catch (e) { /* private mode: stay on the board */ }

  function applyView() {
    main.dataset.view = view;
    host.hidden = view !== 'projects';
    document.getElementById('columnsContainer').hidden = view === 'projects';
    switcher.querySelectorAll('button[data-view]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.view === view));
    });
  }

  switcher.addEventListener('click', event => {
    const button = event.target.closest('button[data-view]');
    if (!button) return;
    view = button.dataset.view === 'projects' ? 'projects' : 'board';
    try { localStorage.setItem(VIEW_KEY, view); } catch (e) { /* ignore */ }
    applyView();
    if (view === 'projects') renderCollectorView();
  });

  function open(element) {
    const card = element.closest('.dex-card');
    if (!card) return;
    openCardModal({ boardId: state.activeBoardId, columnId: card.dataset.columnId, cardId: card.dataset.cardId });
  }
  host.addEventListener('click', event => open(event.target));

  function typeStickers(board, card) {
    const labels = (card.labelIds || []).map(id => (board.labelDefs || []).find(label => label.id === id)).filter(Boolean);
    const shown = labels.slice(0, MAX_TYPES).map(label =>
      `<span class="dex-type" style="background:${safeLabelColor(label.color)};color:${labelTextColor(label.color)}">${escapeHtml(label.name)}</span>`);
    if (labels.length > MAX_TYPES) shown.push(`<span class="dex-type dex-type-more">+${labels.length - MAX_TYPES}</span>`);
    return shown.join('');
  }

  function chain(columns, current) {
    const items = columns.map((column, index) => {
      const status = index < current ? 'reached' : index === current ? 'current' : 'future';
      const glyph = status === 'reached' ? '✓' : status === 'current' ? '★' : '?';
      const note = status === 'future' ? t('not reached yet') : status === 'current' ? t('now') : t('done');
      return `<li class="dex-stage is-${status}" style="--k:${index}"><span class="dex-blob" aria-hidden="true">${glyph}</span><small title="${escapeHtml(column.name)}">${escapeHtml(column.name)}</small><span class="sr-only">${escapeHtml(column.name)}: ${note}</span></li>`;
    });
    return `<ol class="dex-chain" style="--n:${columns.length}" aria-label="${escapeHtml(t('Progress: stage {current} of {total}', { current: current + 1, total: columns.length }))}">${items.join('')}</ol>`;
  }

  function whatsLeft(card, finished) {
    if (finished) return `<h4>${t("What's left")}</h4><p class="dex-note">${t('Nothing. This one is finished.')}</p>`;
    const open = (card.checklist || []).filter(item => item && !item.done && String(item.text || '').trim());
    if (open.length) {
      const items = open.slice(0, MAX_LEFT).map(item => `<li dir="auto">${escapeHtml(item.text)}</li>`).join('');
      const more = open.length > MAX_LEFT ? `<p class="dex-more">${t('and {count} more', { count: open.length - MAX_LEFT })}</p>` : '';
      return `<h4>${t("What's left")}</h4><ul class="dex-todo">${items}</ul>${more}`;
    }
    const done = (card.checklist || []).length;
    if (done) return `<h4>${t("What's left")}</h4><p class="dex-note">${t('Every checklist item is ticked.')}</p>`;
    const text = String(card.description || '').trim();
    return `<h4>${t("What's left")}</h4><p class="dex-note" dir="auto">${text ? escapeHtml(text.slice(0, 110)) + (text.length > 110 ? '...' : '') : t('No checklist yet. Add one when you are ready.')}</p>`;
  }

  window.renderCollectorView = function renderCollectorView() {
    if (!themed) return;
    applyView();
    const board = getActiveBoard();
    if (!board) { host.innerHTML = ''; return; }
    let number = 0;
    const cards = [];
    board.columns.forEach((column, columnIndex) => {
      const finished = columnIndex === board.columns.length - 1 && board.columns.length > 1;
      column.cards.forEach(card => {
        number += 1;
        const due = /^\d{4}-\d{2}-\d{2}$/.test(card.dueDate || '') ? card.dueDate : '';
        const title = String(card.title || '').trim() || t('Untitled');
        cards.push(`<article class="dex-card" data-column-id="${escapeHtml(column.id)}" data-card-id="${escapeHtml(card.id)}" style="--i:${number}">
          <span class="dex-fix" aria-hidden="true"></span>
          <header class="dex-head"><span class="dex-no">${t('No.')} ${String(number).padStart(3, '0')}</span>${due ? `<span class="dex-due" title="${escapeHtml(t('Due {date}', { date: due }))}">◷ ${escapeHtml(formatCardDueDate(due))}</span>` : ''}</header>
          <h3 class="dex-title"><button type="button" class="dex-name" title="${escapeHtml(title)}" aria-label="${escapeHtml(t('Open {title}', { title }))}"><span dir="auto">${escapeHtml(title)}</span></button></h3>
          <div class="dex-types">${typeStickers(board, card)}</div>
          ${chain(board.columns, columnIndex)}
          <section class="dex-left" aria-label="${t('What is left')}">${whatsLeft(card, finished)}</section>
        </article>`);
      });
    });
    host.innerHTML = cards.length ? cards.join('') : `<div class="dex-empty"><h3>${t('No cards yet')}</h3><p>${t('Add a card on the Board view and it will show up here as a collector card.')}</p></div>`;
  };

  applyView();
})();
