// The pet on the Focus timer card. Stroke it (where matters), feed it, play fetch, ask for a trick, or make it yours.
// What is remembered lives in edi_pet_v1; the pose is only ever this browser's.
import { SPECIES, COATS, WEAR, PET_NAME_MAX, AWAY_MS, GIFT_CHANCE, GIFT_TREATS, WEEK_GOAL, THROWS, petDefaults, credit, treats, earned, feed, countWeeks, weekDays, energy, unlocked, pickPose, level, friendship, bringFind, knownTricks, daysTogether } from './pet-state.js?v=pet-5';
import { petSound } from './pet-sound.js?v=pet-5';
import { petSvg, ICONS } from './pet-art.js?v=pet-3';

const KEY = 'edi_pet_v1', POSE_KEY = 'bindu_pet_pose', VISIT_KEY = 'bindu_pet_visit';
const STROKE_PX = 45; // how far a hand moves over the fur for one stroke
// Play is a short break, not a pastime: after a few throws or a minute of petting it gets sleepy and offers to start focus.
const PETTING_MS = 60000, PAT_MS = 1500, TIRED_MS = 3 * 60000, REST_MS = 5 * 60000;

export function mountPet({ root, getHistory, today, i18n, say, startFocus }) {
  const { t, number } = i18n;
  const load = () => { try { return JSON.parse(appStorage.getItem(KEY)); } catch { return null; } };
  let pet = petDefaults(load(), getHistory(), today());
  let pose = '', last = '', focusing = false, shown = false, leftAt = 0, synced = true, unsaved = false, drawn = '';
  let moodTimer = 0, talkTimer = 0, trickCount = 0, seen = earned(getHistory()), game = null;
  let isNew = !appStorage.getItem(KEY), levelSeen = level(pet), thrown = 0, petted = 0, lastPlay = 0, tiredUntil = 0;
  try { last = localStorage.getItem(POSE_KEY) || ''; } catch { /* Storage may be unavailable. */ }

  // The body is not a <button>: browsers differ on whether the drawing inside one can tell what was touched.
  root.innerHTML = `<div class="pet-body" role="button" tabindex="0"></div><span class="pet-fx" aria-hidden="true"></span><p class="pet-say" role="status" dir="auto" hidden></p>
    <div class="pet-menu" role="group" aria-label="${t('Look after your pet')}" hidden><button type="button" data-pet="start">${t('Start focus')}</button><button type="button" data-pet="feed"></button><button type="button" data-pet="play"></button><button type="button" data-pet="trick" title="${t('Ask for a trick')}" aria-label="${t('Ask for a trick')}">${ICONS.trick}</button><button type="button" data-pet="edit" aria-haspopup="dialog" title="${t('Change your pet')}" aria-label="${t('Change your pet')}">${ICONS.edit}</button></div>`;
  const form = document.createElement('div');
  form.className = 'tag-form pet-form'; form.hidden = true;
  form.setAttribute('role', 'dialog'); form.setAttribute('aria-label', t('Your pet'));
  root.after(form);
  const [body, menu, fx, speech] = ['.pet-body', '.pet-menu', '.pet-fx', '.pet-say'].map(part => root.querySelector(part));
  const panel = root.parentElement;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isDog = () => pet.species === 'dog';
  const name = () => pet.name || (isDog() ? t('Your dog') : t('Your cat'));
  const toy = () => (isDog() ? ICONS.ball : ICONS.yarn);
  const mood = () => energy(pet, getHistory(), today());
  const tired = () => Date.now() < tiredUntil;
  const sound = petSound(() => pet.sound && !focusing && !document.hidden);
  const save = () => { unsaved = false; appStorage.setItem(KEY, JSON.stringify(pet)); };

  // The pet's own words go in a bubble beside it, or on the status line while its menu is in that place.
  function talk(text) {
    if (!menu.hidden) { say(text); return; }
    clearTimeout(talkTimer);
    speech.textContent = text; speech.hidden = false;
    talkTimer = setTimeout(hush, 4500);
  }
  function hush() { clearTimeout(talkTimer); speech.hidden = true; }

  function move(next) {
    endGame();
    pose = next || pickPose({ last: pose || last, hour: new Date().getHours(), focusing, trait: pet.trait, energy: mood() });
    try { localStorage.setItem(POSE_KEY, pose); } catch { /* Storage may be unavailable. */ }
    draw();
  }
  function show(temporary) { pose = temporary; draw(); } // for a moment: not the pose it rests in
  function draw() {
    const left = treats(pet);
    const state = JSON.stringify([pet.species, pet.coat, pet.name, pet.wear, pose, left]);
    if (state === drawn) return;
    drawn = state;
    root.dataset.species = pet.species; root.dataset.coat = pet.coat; root.dataset.pose = pose;
    body.innerHTML = petSvg({ species: pet.species, pose, wear: pet.wear });
    body.setAttribute('aria-label', t('Pet {name}', { name: name() }));
    const food = isDog() ? ICONS.bone : ICONS.fish, feedLabel = t('Give a treat ({count} left)', { count: number(left) });
    const feedButton = menu.querySelector('[data-pet=feed]'), playButton = menu.querySelector('[data-pet=play]');
    feedButton.innerHTML = `${food}<b>${number(left)}</b>`; feedButton.title = feedLabel; feedButton.setAttribute('aria-label', feedLabel);
    playButton.innerHTML = toy(); playButton.title = t('Play'); playButton.setAttribute('aria-label', t('Play'));
  }

  // A short reaction: happy eyes, and an animation unless the person asked for less motion.
  function addBit(kind, piece, i) {
    if (reduced() || !piece || fx.childElementCount > 8) return;
    const bit = document.createElement('i');
    bit.className = `pet-bit pet-bit-${kind}`; bit.style.setProperty('--i', i); bit.innerHTML = piece;
    fx.append(bit);
  }
  let puzzling = false;
  function calm() {
    clearTimeout(moodTimer); root.removeAttribute('data-mood'); fx.replaceChildren();
    if (pose === 'wave') move('sit');
    if (puzzling) { puzzling = false; move('sleep'); }
  }
  function react(kind, piece, pieces = 1) {
    clearTimeout(moodTimer); root.removeAttribute('data-mood'); fx.replaceChildren();
    void root.offsetWidth; // restart the animation when the same reaction repeats
    root.dataset.mood = kind;
    for (let i = 0; i < pieces; i++) addBit(kind, piece, i);
    moodTimer = setTimeout(calm, kind === 'wave' ? 4000 : kind === 'puzzled' ? 2600 : 1700);
  }

  // Keeps count of play. Returns true when that was enough and the pet lay down for a nap.
  function hadEnough(throws, petting) {
    const now = Date.now();
    if (now - lastPlay > REST_MS) { thrown = 0; petted = 0; }
    lastPlay = now; thrown += throws; petted += petting;
    if (thrown < THROWS[mood()] && petted < PETTING_MS) return false;
    thrown = 0; petted = 0; tiredUntil = now + TIRED_MS;
    calm(); hush(); sound.stop(); move('sleep'); openMenu();
    say(t('{name} is ready for a nap. Good time to focus.', { name: name() }));
    return true;
  }
  function openMenu() { menu.toggleAttribute('data-tired', tired()); menu.hidden = false; }

  function strokeAt(spot) {
    if (tired()) { react('nudge'); return; }
    if (pose === 'wave') { react('love', ICONS.heart, 3); sound.speak(pet.species); say(t('High five!')); return; }
    if (spot === 'belly' && !isDog() && level(pet) < 1) {
      react('swat'); say(t('{name} bats at your hand. Bellies are for friends!', { name: name() })); return;
    }
    const favourite = spot === pet.spot, discovered = favourite && !pet.found;
    if (discovered) pet.found = true;
    if (discovered) save();
    react('love', ICONS.heart, favourite ? 5 : 2);
    sound.stroke(pet.species, favourite);
    if (discovered || (favourite && Math.random() < .3)) sound.speak(pet.species);
    if (discovered) say(t('You found it! {name} loves that spot most.', { name: name() }));
    else if (favourite) say(t('{name} melts. That’s the spot!', { name: name() }));
    else if (spot === 'head') say(t('{name} leans into your hand.', { name: name() }));
    else if (spot === 'tail' && !isDog()) say(t('{name} flicks its tail at you.', { name: name() }));
    else say(isDog() ? t('{name} wags its tail.', { name: name() }) : t('{name} purrs.', { name: name() }));
  }
  const spotOf = event => document.elementFromPoint(event.clientX, event.clientY)?.closest('.desk-cat [data-spot]')?.dataset.spot;
  let hand = null, stroked = false;
  body.addEventListener('pointerdown', event => { if (event.button === 0) { hand = { x: event.clientX, y: event.clientY, far: 0, strokes: 0, at: event.timeStamp }; stroked = false; } });
  addEventListener('pointermove', event => {
    look(event);
    if (!hand || game || focusing || tired()) return;
    const spot = spotOf(event), passed = Math.min(100, event.timeStamp - hand.at);
    hand.at = event.timeStamp;
    if (spot && hadEnough(0, passed)) { hand = null; stroked = true; return; }
    if (spot) hand.far += Math.hypot(event.clientX - hand.x, event.clientY - hand.y);
    hand.x = event.clientX; hand.y = event.clientY;
    if (hand.far < STROKE_PX) return;
    hand.far = 0; stroked = true;
    if (hand.strokes++) { sound.stroke(pet.species, spot === pet.spot); addBit('love', ICONS.heart, hand.strokes % 3); clearTimeout(moodTimer); moodTimer = setTimeout(calm, 1700); } else strokeAt(spot);
    if (event.pointerType === 'touch' && !reduced()) navigator.vibrate?.(6); // the faintest purr
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { hand = null; });
  function pat(spot) {
    if (game) return;
    if (focusing) { react('nudge'); return; } // let the person work: one small stir, no words
    hush(); openMenu(); strokeAt(spot);
    if (!tired()) hadEnough(0, PAT_MS);
  }
  body.addEventListener('click', event => {
    if (stroked) { stroked = false; if (!focusing && !game) openMenu(); return; }
    pat(event.target.closest('[data-spot]')?.dataset.spot || 'back');
  });
  body.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault(); event.stopPropagation(); // Enter would start the timer
    if (!event.repeat) pat('head');
  });

  // Its eyes follow the pointer.
  let looking = 0;
  function look(event) {
    if (!shown || looking || focusing || reduced()) return;
    looking = requestAnimationFrame(() => {
      looking = 0;
      const r = body.getBoundingClientRect(), x = event.clientX - r.x - r.width / 2, y = event.clientY - r.y - r.height / 2, far = Math.hypot(x, y) || 1, reach = Math.min(1, far / 160);
      const flip = pose === 'belly' ? -1 : 1; // its head is upside down
      root.style.setProperty('--look-x', `${(x / far * 2 * reach * flip).toFixed(2)}px`);
      root.style.setProperty('--look-y', `${(y / far * 1.6 * reach * flip).toFixed(2)}px`);
    });
  }

  function giveTreat() {
    if (!feed(pet)) { say(t('No treats left. A focus session of 10 minutes or more earns one.')); return; }
    save(); move('sit');
    react('eat', isDog() ? ICONS.bone : ICONS.fish); sound.speak(pet.species);
    say(t('{name} enjoyed that.', { name: name() }));
  }
  function trick() {
    const known = knownTricks(pet), next = known[trickCount++ % known.length];
    move(next === 'roll' ? 'belly' : 'sit');
    if (next === 'wave') show('wave');
    react(next);
    if (next === 'spin') say(t('{name} does a spin!', { name: name() }));
    else if (next === 'wave') say(t('{name} wants a high five. Quick, tap it!', { name: name() }));
    else say(t('{name} rolls over!', { name: name() }));
  }

  // ── Fetch: throw the toy along the edge of the card, and the pet runs after it and brings it back.
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  async function glide(el, from, to, lift, ms, easing) {
    const at = (x, y) => ({ translate: `${x}px ${y}px` });
    el.style.translate = `${to}px 0px`;
    if (reduced()) return;
    await el.animate([at(from, 0), { ...at((from + to) / 2, -lift), offset: .5 }, at(to, 0)], { duration: ms, easing }).finished;
  }
  function startGame() {
    move('sit'); closeMenu();
    const box = root.getBoundingClientRect(), edge = panel.getBoundingClientRect();
    // Distances are measured from the middle of the pet, along the card.
    const middle = box.x + box.width / 2, low = edge.x + 26 - middle, high = edge.right - 26 - middle, side = -low > high ? -1 : 1;
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'pet-toy'; button.innerHTML = toy();
    button.setAttribute('aria-label', t('Throw the toy')); button.title = t('Throw the toy');
    root.append(button);
    const mine = game = { button, low, high, side, x: side * 85, busy: false, idle: 0 };
    button.style.translate = `${mine.x}px 0px`;
    let grab = null;
    button.onpointerdown = event => {
      if (mine.busy || event.button !== 0) return;
      event.preventDefault(); button.setPointerCapture(event.pointerId);
      grab = { from: event.clientX, x: event.clientX, at: event.timeStamp, speed: 0 };
    };
    button.onpointermove = event => {
      if (!grab) return;
      const passed = Math.max(1, event.timeStamp - grab.at);
      grab.speed = grab.speed * .4 + (event.clientX - grab.x) / passed * .6; grab.x = event.clientX; grab.at = event.timeStamp;
      button.style.translate = `${clamp(mine.x + event.clientX - grab.from, low, high)}px ${clamp(event.clientY - box.bottom, -70, 0)}px`;
    };
    button.onpointerup = event => {
      if (!grab) return;
      const carried = event.clientX - grab.from, speed = event.timeStamp - grab.at < 80 ? grab.speed : 0; grab = null;
      if (Math.abs(carried) < 6) return; // a plain click: onclick throws it
      const from = clamp(mine.x + carried, low, high);
      mine.dragged = true; chase(mine, from, clamp(from + speed * 220, low, high));
    };
    button.onpointercancel = () => { grab = null; button.style.translate = `${mine.x}px 0px`; };
    button.onclick = () => {
      if (mine.dragged) { mine.dragged = false; return; }
      const reach = side < 0 ? -low : high;
      chase(mine, mine.x, side * (reach * (.55 + Math.random() * .45)));
    };
    button.onkeydown = event => { if (event.key === 'Enter' || event.key === ' ') event.stopPropagation(); };
    waitForThrow(mine);
    say(t('Throw the toy: drag and let go, or just tap it.'));
    button.focus({ preventScroll: true });
  }
  function waitForThrow(mine) { clearTimeout(mine.idle); mine.idle = setTimeout(() => { if (game === mine) { endGame(); show('sit'); } }, 12000); }
  function face(direction) { root.dataset.face = direction > 0 ? 'right' : 'left'; }
  async function chase(mine, from, to) {
    if (mine.busy || game !== mine) return;
    mine.busy = true; clearTimeout(mine.idle); calm();
    const { button } = mine, run = distance => clamp(Math.abs(distance) * 3.2, 350, 1500), over = () => game !== mine;
    try {
      await glide(button, from, to, 46, clamp(Math.abs(to - from) * 2.2, 260, 900), 'ease-out'); if (over()) return;
      show('run'); face(to);
      const reach = to - Math.sign(to) * 24; // it stops just short, with the toy at its mouth
      await glide(body, 0, reach, 0, run(reach), 'cubic-bezier(.4,0,.5,1)'); if (over()) return;
      face(-to);
      await Promise.all([glide(body, reach, 0, 0, run(reach), 'cubic-bezier(.4,0,.5,1)'), glide(button, to, mine.side * 85, 0, run(reach), 'cubic-bezier(.4,0,.5,1)')]); if (over()) return;
    } catch { return; } // the game was put away mid-run
    mine.x = mine.side * 85; mine.busy = false; delete root.dataset.face; show('sit');
    if (!hadEnough(1, 0)) { react('love', ICONS.heart, 1); say(t('Good catch! Again?')); waitForThrow(mine); }
  }
  function endGame() {
    if (!game) return;
    const { button, idle } = game, focused = button === document.activeElement;
    game = null; clearTimeout(idle); button.remove();
    for (const animation of body.getAnimations()) animation.cancel();
    body.style.translate = ''; delete root.dataset.face;
    if (focused) body.focus({ preventScroll: true });
  }

  // Coming back, the pet shows one small thing it did, or something it found if there was focus since the last time.
  // Never about having been missed.
  const readVisit = () => { try { return JSON.parse(localStorage.getItem(VISIT_KEY)) || {}; } catch { return {}; } };
  const writeVisit = change => { try { localStorage.setItem(VISIT_KEY, JSON.stringify({ ...readVisit(), ...change })); } catch { /* Storage may be unavailable. */ } };
  function arrive() {
    if (focusing) return;
    const visit = readVisit(), now = earned(getHistory());
    writeVisit({ count: now });
    if (isNew) { isNew = false; talk(t('Hello! I live here now. Give me a scratch?')); return; }
    if (now > visit.count) {
      const find = bringFind(pet); save();
      react('gift', ICONS[find]);
      talk({ feather: t('Look, I found a feather!'), shell: t('Look, I found a shell!'), acorn: t('Look, I found an acorn!'), marble: t('Look, I found a marble!'), leaf: t('Look, I found a leaf!'), button: t('Look, I found a button!') }[find]);
      return;
    }
    const lines = [t('I chased a moth. The moth won.'), t('I guarded your chair. Nobody got past me.'), t('I watched the cabin smoke for a bit.'), t('I counted the fireflies. I got to four.'), t('I napped, turned around, and napped again.'), t('I heard a noise. It was me.'), t('I practised looking serious.'), pet.you ? t('I kept your spot warm, {you}.', { you: pet.you }) : t('I kept your spot warm.')];
    const next = (visit.line + 1 + Math.floor(Math.random() * (lines.length - 1))) % lines.length || 0; // never the same one twice running
    writeVisit({ line: next }); talk(lines[next]);
  }
  // A finished session: a treat, now and then a present nobody mentioned, and maybe a closer friendship.
  function celebrate(levelBefore) {
    tiredUntil = 0; thrown = 0; petted = 0;
    closeMenu(); move('sit');
    const [thing] = countWeeks(pet, getHistory());
    if (thing) {
      save(); react('play', ICONS.heart, 3);
      talk({ bell: t('A good week! I have a bell to wear now.'), bow: t('Another good week! I have a bow to wear now.'), crown: t('So many good weeks! I have a crown to wear now.') }[thing]);
      return;
    }
    if (Math.random() < GIFT_CHANCE) {
      pet.got += GIFT_TREATS; save(); draw();
      react('gift', ICONS.gift); talk(t('Wait, I have something for you. {count} extra treats!', { count: number(GIFT_TREATS) }));
      return;
    }
    react('play', ICONS.heart, 3);
    if (level(pet) > levelBefore) talk(level(pet) <= 2 ? t('We’re closer now, and I learned a trick!') : t('We’re closer now!'));
    else talk(pet.you ? t('We did it, {you}! That’s a treat for me.', { you: pet.you }) : t('We did it! That’s a treat for me.'));
  }
  // Now and then it tilts its head, so it feels alive without asking for anything.
  setInterval(() => {
    if (!shown || document.hidden || focusing || game || root.dataset.mood || pose === 'sleep' || reduced() || Math.random() < .5) return;
    root.dataset.idle = ''; setTimeout(() => root.removeAttribute('data-idle'), 1600);
  }, 14000);

  function drawForm() {
    if (countWeeks(pet, getHistory()).length) save();
    const week = weekDays(getHistory(), today()), at = level(pet), together = daysTogether(pet, today());
    const species = { cat: t('Cat'), dog: t('Dog') };
    const coats = { midnight: t('Midnight'), ginger: t('Ginger'), grey: t('Grey'), cream: t('Cream'), cocoa: t('Cocoa') };
    const wear = { none: t('Nothing'), bell: t('Bell'), bow: t('Bow'), crown: t('Crown') };
    const friends = [t('New friends'), t('Friends'), t('Good friends'), t('Best friends'), t('Inseparable')][at];
    const trait = { cuddly: t('Cuddly'), playful: t('Playful'), sleepy: t('Sleepy'), curious: t('Curious') }[pet.trait];
    const spot = pet.found ? { head: t('Loves head scratches'), back: t('Loves back rubs'), tail: t('Loves tail scratches') }[pet.spot] : t('Has a favourite spot. Can you find it?');
    const progress = Math.round(friendship(pet) * 100);
    const feeling = { playful: t('Full of energy today'), normal: t('Taking it easy today'), sleepy: t('A bit sleepy. One focus session perks it up.') }[mood()];
    const finds = Object.entries(pet.finds).map(([id, n]) => `<span>${ICONS[id]}${n > 1 ? `<b>${number(n)}</b>` : ''}</span>`).join('');
    const option = (field, value, inner, extra = '') => `<button type="button" data-field="${field}" data-value="${value}" aria-pressed="${pet[field] === value}" ${extra}>${inner}</button>`;
    form.innerHTML = `<div class="pet-about"><strong>${friends}</strong><span>${trait} · ${together === 1 ? t('Met today') : t('{days} days together', { days: number(together) })}</span><div class="pet-bond" role="progressbar" aria-label="${t('Friendship')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}"><i style="width:${progress}%"></i></div><span>${feeling}</span><span>${spot}</span>${finds ? `<div class="pet-finds" role="group" aria-label="${t('Things it found')}">${finds}</div>` : ''}</div>
      <div class="pet-choice pet-species" role="group" aria-label="${t('Cat or dog')}">${SPECIES.map(id => option('species', id, `<span class="pet-face" data-species="${id}" data-coat="${pet.coat}">${petSvg({ species: id, pose: 'sit', wear: 'none' })}</span>${species[id]}`)).join('')}</div>
      <div class="pet-names"><label>${t('Its name')}<input type="text" data-text="name" maxlength="${PET_NAME_MAX}" autocomplete="off"></label><label>${t('It calls you')}<input type="text" data-text="you" maxlength="${PET_NAME_MAX}" autocomplete="off"></label></div>
      <div class="pet-choice pet-coats" role="group" aria-label="${t('Coat')}">${COATS.map(id => option('coat', id, '', `class="pet-coat" data-coat="${id}" title="${coats[id]}" aria-label="${coats[id]}"`)).join('')}</div>
      <div class="pet-choice pet-wear" role="group" aria-label="${t('Wearing')}">${Object.keys(WEAR).map(id => (unlocked(pet, id) ? option('wear', id, wear[id]) : option('wear', id, `${wear[id]}<small>${t('{done} of {weeks} weeks', { done: number(pet.weeks), weeks: number(WEAR[id]) })}</small>`, 'disabled'))).join('')}</div>
      <label class="pet-gentle"><input type="checkbox" data-check="sound" ${pet.sound ? 'checked' : ''}><span>${t('Sounds')}<small>${t('Soft sounds while you pet it. Never while you focus.')}</small></span></label>
      <label class="pet-gentle"><input type="checkbox" data-check="gentle" ${pet.gentle ? 'checked' : ''}><span>${t('Gentle pet')}<small>${t('Its energy stays the same, however much you focus.')}</small></span></label>
      <p class="pet-note">${t('A week with {goal} focus days unlocks things to wear.', { goal: number(WEEK_GOAL) })}<br>${week >= WEEK_GOAL ? t('{days} focus days this week. Goal met!', { days: number(week) }) : t('Focus days this week: {days} of {goal}', { days: number(week), goal: number(WEEK_GOAL) })}</p>
      <div class="tag-actions"><button type="button" class="pet-done">${t('Done')}</button></div>`;
    for (const input of form.querySelectorAll('[data-text]')) input.value = pet[input.dataset.text];
  }
  function closeMenu() { menu.hidden = true; }
  function closeForm() { if (form.hidden) return; keepNames(); form.hidden = true; }
  function keepNames() {
    let changed = false;
    for (const { dataset, value } of form.querySelectorAll('[data-text]')) {
      const text = value.trim().slice(0, PET_NAME_MAX);
      if (text !== pet[dataset.text]) { pet[dataset.text] = text; changed = true; }
    }
    if (changed) { save(); draw(); }
  }
  function openForm() { closeMenu(); drawForm(); form.hidden = false; form.scrollIntoView({ block: 'nearest' }); form.querySelector('[aria-pressed=true]').focus({ preventScroll: true }); }

  menu.onclick = event => { const action = event.target.closest('[data-pet]')?.dataset.pet; if (action) ({ start: () => { closeMenu(); startFocus(); }, feed: giveTreat, play: startGame, trick, edit: openForm })[action](); };
  form.addEventListener('click', event => {
    if (event.target.closest('.pet-done')) { closeForm(); body.focus({ preventScroll: true }); return; }
    const choice = event.target.closest('[data-field]');
    if (!choice || choice.disabled) return;
    const { field, value } = choice.dataset;
    keepNames(); pet[field] = value; save(); draw(); drawForm();
    form.querySelector(`[data-field="${field}"][data-value="${value}"]`).focus({ preventScroll: true });
  });
  form.addEventListener('change', event => { const field = event.target.dataset.check; if (!field) return; keepNames(); pet[field] = event.target.checked; if (!pet.sound) sound.stop(); save(); drawForm(); form.querySelector(`[data-check=${field}]`).focus({ preventScroll: true }); });
  form.addEventListener('keydown', event => { if (event.key === 'Enter' && event.target.matches('[data-text]')) { event.preventDefault(); closeForm(); body.focus({ preventScroll: true }); } });
  // On the document: a mouse click on a card button leaves nothing focused. Capture, so Escape closes only this.
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || (menu.hidden && form.hidden && !game)) return;
    event.stopPropagation(); closeMenu(); closeForm(); if (game) move('sit'); body.focus({ preventScroll: true });
  }, true);
  document.addEventListener('pointerdown', event => { if (!root.contains(event.target)) closeMenu(); if (!form.contains(event.target)) closeForm(); });
  addEventListener('app-storage-change', () => {
    const raw = appStorage.getItem(KEY);
    if (!raw || raw === JSON.stringify(pet)) return;
    pet = petDefaults(load(), getHistory(), today()); unsaved = false; draw();
  });
  const wasAway = () => leftAt && Date.now() - leftAt >= AWAY_MS;
  const leave = () => { leftAt = Date.now(); writeVisit({ at: leftAt }); };
  // Coming back to the page: fetch what another device did first, so saving here does not collide with it.
  document.addEventListener('visibilitychange', async () => {
    root.toggleAttribute('data-paused', document.hidden);
    if (document.hidden) { sound.stop(); synced = false; if (shown) leave(); return; }
    const away = shown && wasAway(); if (shown) leftAt = 0;
    try { await appStorage.sync(); } finally { synced = true; }
    if (document.hidden || !away || focusing) return;
    if (earned(getHistory()) > seen) return; // update() celebrates that instead
    move(); arrive();
  });
  addEventListener('pagehide', () => { if (shown) writeVisit({ at: Date.now() }); });

  credit(pet, getHistory());
  if (appStorage.getItem(KEY) !== JSON.stringify(pet)) save(); // keep who it is, and how much history it has been credited with
  leftAt = readVisit().at || 1; // the last time this browser showed the pet
  move();
  return {
    // Called on every tick and tab change; only a real change redraws anything.
    update(nowFocusing, nowShown) {
      if (nowShown !== shown) {
        shown = nowShown;
        if (!shown) { leave(); sound.stop(); closeMenu(); closeForm(); hush(); endGame(); }
        else {
          const away = wasAway(); leftAt = 0;
          if (away && nowFocusing === focusing) move();
          if (away && !nowFocusing && earned(getHistory()) === seen) arrive();
        }
      }
      const levelBefore = level(pet);
      if (credit(pet, getHistory())) unsaved = true;
      if (nowFocusing !== focusing) { focusing = nowFocusing; if (focusing) { calm(); sound.stop(); closeMenu(); closeForm(); hush(); tiredUntil = 0; } move(); }
      else draw();
      // Wait until someone is looking: sessions often end while another tab is in front.
      if (!shown || document.hidden || !synced) return;
      if (unsaved) save();
      const now = earned(getHistory());
      if (now > seen && !focusing) { seen = now; celebrate(Math.min(levelBefore, levelSeen)); }
      seen = Math.min(seen, now); levelSeen = level(pet);
    },
    // A focus session was given up. It looks up, wonders, and curls up again. That is all that happens.
    puzzled() {
      if (!shown) return;
      closeMenu(); hush(); move('sit'); react('puzzled', ICONS.puzzled); puzzling = true;
    },
  };
}
