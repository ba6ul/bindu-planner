import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as P from '../public_html/assets/pet-state.js';
import { petSvg, ICONS } from '../public_html/assets/pet-art.js';
import { sessionRecord } from '../public_html/assets/focus-tags.js';

const { petDefaults, credit, treats, feed, POSES, SPECIES, WEAR, TRAITS, SPOTS, LEVELS, FIRST_TREATS } = P;
const session = (day, minutes = 25, more = {}) => ({ day, minutes, ...more });
const TODAY = '2026-12-23';

test('missing or damaged pet data becomes a usable cat', () => {
  const fresh = { species: 'cat', coat: 'midnight', name: '', you: '', wear: 'none', got: 0, seenCount: 0, minutes: 0, seenMinutes: 0, eaten: 0, weeks: 0, owned: [], since: TODAY, trait: 'cuddly', spot: 'head', found: false, finds: {}, gentle: false, sound: true };
  for (const raw of [null, 'x', [], { species: 'dragon', coat: 4, wear: 'cape', name: 7, eaten: -2, got: -1, base: 'a', best: 1.5, trait: 'toString', spot: 'nose', since: 'x', bond: -1, found: 1, finds: { gold: 3, shell: -1 }, gentle: 'yes' }]) {
    assert.deepEqual(petDefaults(raw, [], TODAY, () => 0), fresh);
  }
});

test('older saved pets keep who they are, their treats, and every trick they learned', () => {
  const history = [session('2026-12-01'), session('2026-12-02'), session(TODAY)];
  const old = { species: 'dog', coat: 'ginger', name: 'Moti', you: 'B', wear: 'bow', base: 2, eaten: 2, best: 9, since: '2026-12-22', trait: 'curious', spot: 'tail', found: true, bond: 40 };
  const pet = petDefaults(old, history, TODAY);
  for (const key of ['species', 'coat', 'name', 'you', 'wear', 'eaten', 'since', 'trait', 'spot', 'found']) assert.equal(pet[key], old[key], key);
  assert.deepEqual(pet.owned, ['bell', 'bow'], 'streak unlocks carry over');
  assert.equal(P.unlocked(pet, 'bow'), true); assert.equal(P.unlocked(pet, 'crown'), false);
  assert.equal(treats(pet), FIRST_TREATS + 1 - 2);
  assert.equal(P.level(pet), 2); assert.deepEqual(P.knownTricks(pet), ['spin', 'wave', 'roll']);
  assert.equal(credit(pet, history), false, 'nothing is credited twice');
  assert.equal(JSON.stringify(petDefaults(JSON.parse(JSON.stringify(pet)), history, '2027-01-01')), JSON.stringify(pet), 'saving and loading changes nothing');
});

test('finished sessions earn a treat; stopped, short and earlier ones do not', () => {
  const history = [session('2026-12-01')], pet = petDefaults(null, history, TODAY);
  assert.equal(treats(pet), FIRST_TREATS);
  history.push(session(TODAY), session(TODAY, 9), sessionRecord({ lengths: { focus: 25 } }, TODAY, 5, 20, true));
  assert.equal(credit(pet, history), true);
  assert.equal(treats(pet), FIRST_TREATS + 1);
  assert.equal(pet.minutes, 54, 'every focused minute counts for friendship');
});

test('deleting history takes nothing back, and new sessions still count afterwards', () => {
  const history = [], pet = petDefaults(null, history, TODAY);
  history.push(session(TODAY), session(TODAY)); credit(pet, history);
  const before = [treats(pet), P.friendship(pet)];
  history.pop(); assert.equal(credit(pet, history), false);
  assert.deepEqual([treats(pet), P.friendship(pet)], before);
  history.push(session(TODAY)); credit(pet, history);
  assert.equal(treats(pet), before[0] + 1);
});

test('feeding uses a treat and stops at none', () => {
  const pet = petDefaults(null, [], TODAY);
  for (let i = 0; i < FIRST_TREATS; i++) assert.equal(feed(pet), true);
  const before = { ...pet };
  assert.equal(feed(pet), false); assert.deepEqual(pet, before);
});

test('friendship starts a fifth full, only rises, and tops out', () => {
  const pet = petDefaults(null, [], TODAY);
  assert.equal(P.friendship(pet), .2);
  let last = 0;
  for (const minutes of [0, 25, 500, 3000, 99999]) { pet.minutes = minutes; assert.ok(P.friendship(pet) >= last && P.friendship(pet) <= 1); last = P.friendship(pet); }
  assert.equal(last, 1); assert.equal(P.level(pet), LEVELS.length - 1);
});

test('energy follows finished sessions of the last three days, and Gentle pet switches it off', () => {
  const pet = petDefaults(null, [], TODAY), of = (...days) => P.energy(pet, days.map(day => session(day)), TODAY);
  assert.equal(of(), 'normal', 'never focused yet');
  assert.equal(of('2026-12-20'), 'sleepy');
  assert.equal(of('2026-12-20', TODAY), 'normal', 'one session restores it');
  assert.equal(of('2026-12-21'), 'normal');
  assert.equal(of('2026-12-22', TODAY), 'playful');
  assert.equal(P.energy(pet, [session('2026-12-01'), session(TODAY, 20, { stopped: true })], TODAY), 'sleepy');
  pet.gentle = true; assert.equal(of('2026-12-01'), 'normal'); assert.equal(of('2026-12-22', TODAY), 'normal');
});

test('the week starts on Sunday and only counts days once', () => {
  const history = ['2026-12-19', '2026-12-20', '2026-12-20', '2026-12-23', '2026-12-24'].map(day => session(day));
  assert.equal(P.weekDays(history, TODAY), 2);
  assert.equal(P.weekDays(history, '2026-12-27'), 0);
});

test('weeks that met the goal unlock things to wear, in any order, and stay counted', () => {
  // Sunday to Wednesday is one week; the same number of days across a Saturday is not.
  const week = start => [0, 1, 2, 3].map(n => session(new Date(Date.parse(start) + n * 86400000).toISOString().slice(0, 10)));
  assert.equal(P.goalWeeks(week('2026-12-20')), 1);
  assert.equal(P.goalWeeks(week('2026-12-17')), 0);
  assert.equal(P.goalWeeks([session(TODAY), session(TODAY), session(TODAY), session(TODAY)]), 0);
  const history = [], pet = petDefaults(null, history, TODAY);
  assert.equal(P.unlocked(pet, 'none'), true); assert.equal(P.unlocked(pet, 'bell'), false);
  history.push(...week('2026-10-04')); assert.deepEqual(P.countWeeks(pet, history), ['bell']);
  history.push(...week('2026-11-01')); assert.deepEqual(P.countWeeks(pet, history), []);
  history.push(...week('2026-12-20')); assert.deepEqual(P.countWeeks(pet, history), ['bow'], 'gaps between weeks cost nothing');
  history.length = 0; assert.deepEqual(P.countWeeks(pet, history), []);
  assert.equal(pet.weeks, 3); assert.equal(P.unlocked(pet, 'bow'), true);
});

test('a long streak no longer unlocks anything new', () => {
  const pet = petDefaults({ species: 'cat', owned: [] }, ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'].map(day => session(day)), TODAY);
  assert.equal(P.unlocked(pet, 'bell'), false);
});

test('it brings back every kind of find before repeating one', () => {
  const pet = petDefaults(null, [], TODAY), ids = P.FINDS.map(() => P.bringFind(pet));
  assert.deepEqual([...ids].sort(), [...P.FINDS].sort());
  assert.deepEqual(petDefaults(pet, [], TODAY).finds, pet.finds);
  for (const id of P.FINDS) assert.ok(ICONS[id], id);
});

test('the pose always changes, and it sleeps while you focus', () => {
  for (const last of POSES) for (const hour of [3, 12, 23]) for (const energy of ['sleepy', 'normal', 'playful']) for (const trait of Object.keys(TRAITS)) for (const roll of [0, .5, .999999]) {
    const pose = P.pickPose({ last, hour, energy, trait, random: () => roll });
    assert.ok(POSES.includes(pose)); assert.notEqual(pose, last);
    assert.equal(P.pickPose({ last, hour, energy, trait, focusing: true }), 'sleep');
  }
});

test('every pose can be drawn for every species and thing to wear', () => {
  for (const species of SPECIES) for (const pose of [...POSES, 'run', 'wave']) for (const wear of Object.keys(WEAR)) {
    assert.doesNotMatch(petSvg({ species, pose, wear }), /undefined|NaN/);
  }
});

test('both servers accept the pet document', () => {
  for (const file of ['state.php', 'laravel/app/Http/Controllers/StateController.php', 'public_html/assets/storage.js']) {
    assert.match(fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), /'edi_pet_v1'/, file);
  }
});

test('sounds are on until turned off, and every sound the pet uses is shipped', () => {
  assert.equal(petDefaults({ sound: false }, [], TODAY).sound, false);
  assert.equal(petDefaults({ sound: 'x' }, [], TODAY).sound, true);
  for (const name of ['purr', 'purr-happy', 'pant', 'mew-1', 'mew-2', 'bark-1', 'bark-2']) assert.ok(fs.statSync(new URL(`../public_html/assets/sfx/${name}.mp3`, import.meta.url)).size > 1000, name);
});
