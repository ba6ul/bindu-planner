// A yes/no question in the app's own style, in place of the browser's confirm() box.
// ask('Delete it?', 'Delete') resolves to true for yes, and to false for Cancel, Esc or a click outside.
let box = null;

export function ask(question, yes) {
  closeAsk();
  const t = window.lifeOsI18n.t;
  const dialog = box = document.createElement('dialog');
  dialog.className = 'tag-form ask-form';
  dialog.setAttribute('aria-labelledby', 'askTitle');
  dialog.innerHTML = '<strong id="askTitle"></strong><div class="tag-actions"><button type="button" id="askYes"></button><button type="button" id="askNo"></button></div>';
  const [title, yesButton, noButton] = ['#askTitle', '#askYes', '#askNo'].map(id => dialog.querySelector(id));
  title.textContent = question; yesButton.textContent = yes; noButton.textContent = t('Cancel');
  document.querySelector('.focus-page').append(dialog);
  return new Promise(resolve => {
    yesButton.onclick = () => dialog.close('yes');
    noButton.onclick = () => dialog.close();
    dialog.onclick = event => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } };
    dialog.onclose = () => { dialog.remove(); if (box === dialog) box = null; resolve(dialog.returnValue === 'yes'); };
    dialog.showModal(); noButton.focus();
  });
}
// Used when the question no longer applies, for example because the timer ran out.
export function closeAsk() { box?.close(); }
