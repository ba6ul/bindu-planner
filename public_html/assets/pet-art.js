// Drawings of the Focus page pet. Every pose is drawn in the same 150 × 112 box and rests on y = 81, the top edge of
// the timer card, so poses can be swapped without moving anything. The silhouette is drawn twice: once as the paper
// outline and once filled. Colours come from the --fur… variables in pet.css. data-spot
// marks what a hand on the drawing is touching.
const HEADS = {
  cat: {
    shape: '<path d="M-16-2-19-19c0-2 2-3 4-2l11 8c3-1 5-1 8 0l11-8c2-1 4 0 4 2L16-2C18 10 10 16 0 16S-18 10-16-2Z"/>',
    face: '<path class="pet-inner" d="m-15.500-15 1 8 5-3.500ZM15.500-15l-1 8-5-3.500Z"/><path class="pet-mark" d="M-4-9v4M0-10v6M4-9v4"/><path class="pet-nose" d="M-2 8.500h4L0 11Z"/>',
  },
  dog: {
    shape: '<path d="M-14-6C-14-16-7-19 0-19S14-16 14-6C14 0 15 4 12 9 9 15 5 17 0 17S-9 15-12 9C-15 4-14 0-14-6Z"/><path class="pet-ear" d="M-9-17C-18-19-23-12-22-2-21 5-16 6-13 1-12-4-12-10-6-15ZM9-17C18-19 23-12 22-2 21 5 16 6 13 1 12-4 12-10 6-15Z"/>',
    face: '<ellipse class="pet-pale" cy="9" rx="7.500" ry="6"/><path class="pet-tongue" d="M-2.500 11h5v3a2.500 2.500 0 0 1-5 0Z"/><ellipse class="pet-snout" cy="6.500" rx="3" ry="2.200"/>',
  },
};
const EYES = '<g class="pet-look"><g class="pet-eyes-open"><ellipse cx="-8" cy="2.500" rx="3.200" ry="4"/><ellipse cx="8" cy="2.500" rx="3.200" ry="4"/></g></g><path class="pet-eyes-shut" d="M-11 2.500q3 3.500 6 0M5 2.500q3 3.500 6 0"/><path class="pet-eyes-happy" d="M-11 4q3-5 6 0M5 4q3-5 6 0"/>';
const WORN = {
  none: '',
  bell: '<path class="pet-band" d="M-10.500 13Q0 21 10.500 13"/><circle class="pet-gold" cy="18.500" r="3"/>',
  bow: '<path class="pet-bow" d="M9-15 1-20v10ZM9-15l8-5v10Z"/><circle class="pet-bow" cx="9" cy="-15" r="2.400"/>',
  crown: '<path class="pet-gold" d="M-8-15-9.500-26l5.500 4 4-6 4 6 5.500-4L8-15Z"/>',
};
// body: filled shapes · limbs and tail: thick strokes · head: [x, y, turn] · detail: lines on top of the fur
const DRAW = {
  sit: { body: 'M61 81C52 81 48 73 52 63 55 55 60 50 61 40H89C90 50 95 55 98 63 102 73 98 81 89 81Z', tail: 'M92 75c18-3 25 6 22 16-2 7 1 11 7 10', head: [75, 27, 0], detail: 'M68 80v-8M82 80v-8' },
  loaf: { body: 'M46 81C38 81 35 74 38 66 43 53 57 48 75 48S107 53 112 66C115 74 112 81 104 81Z', tail: 'M106 76c12 0 14 9 8 17', head: [75, 42, 0], detail: 'M64 80q4-5 8 0M78 80q4-5 8 0' },
  sleep: { body: 'M36 81C28 65 46 49 76 49S124 65 115 81Z', tail: 'M112 74C104 80 88 79 74 77', front: true, head: [51, 65, -8], detail: 'M88 62q12-3 18 6' },
  sprawl: { body: 'M48 81C46 66 60 57 80 57 98 57 113 61 118 71 120 77 117 81 111 81Z', limbs: 'M61 78v13M72 78v11M108 77h13', tail: 'M116 70c13-2 17 6 14 14-2 5 0 9 4 10', head: [42, 65, -4], detail: 'M96 79q-3-11 8-13' },
  belly: { body: 'M46 81C40 68 54 57 78 57S115 64 113 74C112 79 108 81 103 81Z', pale: 'M62 60C72 55 92 56 102 62 94 69 72 69 62 60Z', limbs: 'M64 62 61 48M76 59l1-13M96 61l6-12M106 65l9-9', tail: 'M110 77c12 2 15 9 11 17', head: [42, 67, 160] },
  stretch: { body: 'M44 81C40 75 46 70 54 69 68 66 78 52 94 46 107 42 117 50 116 62L115 81H104L102 67C90 74 74 81 58 81Z', limbs: 'M54 77H27', tail: 'M111 51c11-3 15-14 8-24', head: [44, 61, 0], detail: 'M103 67q-1-8 4-11' },
  // Only for games and tricks, never a resting pose.
  run: { body: 'M46 70C43 57 55 53 76 53S113 52 115 62C116 70 112 75 104 75H58C50 75 47 74 46 70Z', legs: ['M57 71l-7 8M98 71l-7 8', 'M66 71l7 8M108 71l7 8'], tail: 'M112 60c11-3 15-13 9-23', head: [43, 51, 0] },
  wave: { body: 'M61 81C52 81 48 73 52 63 55 55 60 50 61 40H89C90 50 95 55 98 63 102 73 98 81 89 81Z', limbs: 'M92 61 107 44', tail: 'M58 75c-18-3-25 6-22 16 2 7-1 11-7 10', head: [75, 27, 5], detail: 'M68 80v-8M82 80v-8M105 41l3 3M109 40l1 4' },
  peek: { body: '', limbs: 'M51 79v9M99 79v9', tail: 'M108 80c9-7 8-20-1-25', head: [75, 66, 0], detail: 'M49 91v-3M53 91v-3M97 91v-3M101 91v-3' },
};
export function petSvg({ species, pose, wear }) {
  const { body, limbs, legs, tail, front, head, pale, detail } = DRAW[pose], face = HEADS[species];
  const at = `translate(${head[0]} ${head[1]}) rotate(${head[2]})`;
  const tailPart = `<g class="pet-tail" data-spot="tail"><path d="${tail}"/></g>`;
  const trunk = `<g data-spot="back">${body ? `<path d="${body}"/>` : ''}${limbs ? `<path class="pet-limb" d="${limbs}"/>` : ''}${(legs || []).map(leg => `<path class="pet-limb pet-leg" d="${leg}"/>`).join('')}</g>`;
  const layer = (name, inner) => `<g class="${name}">${inner}</g>`;
  return `<svg viewBox="0 0 150 112" aria-hidden="true"><g class="pet-breath">`
    + layer('pet-line', tailPart + trunk + `<g transform="${at}" data-spot="head"><g class="pet-head">${face.shape}</g></g>`)
    + layer('pet-fill', (front ? '' : tailPart) + trunk)
    + (pale ? `<path class="pet-pale" data-spot="belly" d="${pale}"/>` : '') + (detail ? `<path class="pet-detail" d="${detail}"/>` : '')
    + (front ? layer('pet-line pet-thin', tailPart) + layer('pet-fill', tailPart) : '')
    + `<g transform="${at}" data-spot="head"><g class="pet-head">${layer('pet-fill', face.shape)}${face.face}${EYES}${WORN[wear]}</g></g></g></svg>`;
}
const icon = inner => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">${inner}</svg>`;
export const ICONS = {
  fish: icon('<path fill="#ff8f6b" stroke="#2a2030" stroke-width="1.800" stroke-linejoin="round" d="M2.500 12C6 6.500 12.500 6.500 16 11l5.500-4v10L16 13c-3.500 4.500-10 4.500-13.500-1Z"/><circle cx="7" cy="11" r="1.200" fill="#2a2030"/>'),
  bone: icon('<path fill="#fffaf0" stroke="#2a2030" stroke-width="1.800" stroke-linejoin="round" d="M7 9.500a2.700 2.700 0 1 0-3 2.500 2.700 2.700 0 1 0 3 2.500h10a2.700 2.700 0 1 0 3-2.500 2.700 2.700 0 1 0-3-2.500Z"/>'),
  yarn: icon('<circle cx="12" cy="12" r="8.500" fill="#b8a1ff" stroke="#2a2030" stroke-width="1.800"/><path fill="none" stroke="#2a2030" stroke-width="1.400" stroke-linecap="round" d="M5 9c5-2 10 0 14 5M7 6c6 0 10 4 11 10M4.500 14c4-1 7 1 9 5"/>'),
  ball: icon('<circle cx="12" cy="12" r="8.500" fill="#cfe95a" stroke="#2a2030" stroke-width="1.800"/><path fill="none" stroke="#fff" stroke-width="1.800" d="M5.500 7c4 3 4 7 0 10M18.500 7c-4 3-4 7 0 10"/>'),
  trick: icon('<path fill="#ffd23f" stroke="#2a2030" stroke-width="1.800" stroke-linejoin="round" d="m12 2.500 2.800 6 6.500.800-4.800 4.500 1.300 6.500-5.800-3.300-5.800 3.300 1.300-6.500L2.700 9.300l6.500-.800Z"/>'),
  edit: icon('<path fill="#ffd23f" stroke="#2a2030" stroke-width="1.800" stroke-linejoin="round" d="m4 20 1-5L16 4l4 4L9 19Z"/>'),
  puzzled: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="none" stroke="#fffaf0" stroke-width="7" stroke-linecap="round" d="M8 8.500a4 4 0 1 1 6 3.500c-1.500 1-2 1.600-2 3M12 19.500v.1"/><path fill="none" stroke="#2a2030" stroke-width="3.200" stroke-linecap="round" d="M8 8.500a4 4 0 1 1 6 3.500c-1.500 1-2 1.600-2 3M12 19.500v.1"/></svg>',
  gift: icon('<path fill="#3ccf91" stroke="#2a2030" stroke-width="1.800" stroke-linejoin="round" d="M4 11h16v9.500H4ZM3 7h18v4H3Z"/><path fill="none" stroke="#ff6b5e" stroke-width="2.600" d="M12 7v13"/><path fill="#ff6b5e" stroke="#2a2030" stroke-width="1.400" stroke-linejoin="round" d="M12 7C8 7 6 2.500 9 2.500c2 0 3 2.500 3 4.500 0-2 1-4.500 3-4.500 3 0 1 4.500-3 4.500Z"/>'),
  feather: icon('<path fill="#8ec9f0" stroke="#2a2030" stroke-width="1.600" stroke-linejoin="round" d="M7 17C5 10 11 3 20 3c0 9-5 15-13 14Z"/><path fill="none" stroke="#2a2030" stroke-width="1.600" stroke-linecap="round" d="M4 21 15 8"/>'),
  shell: icon('<path fill="#ffb08a" stroke="#2a2030" stroke-width="1.600" stroke-linejoin="round" d="M9 20 3 12a9 9 0 0 1 18 0l-6 8Z"/><path fill="none" stroke="#2a2030" stroke-width="1.300" d="M12 19V4M10.500 19 7 6M13.500 19 17 6"/>'),
  acorn: icon('<path fill="#c98a4b" stroke="#2a2030" stroke-width="1.600" stroke-linejoin="round" d="M5.500 10h13c0 6-3 9-6.500 11.500C8.500 19 5.500 16 5.500 10Z"/><path fill="#7a5040" stroke="#2a2030" stroke-width="1.600" stroke-linejoin="round" d="M4 10c0-4 4-5.500 8-5.500S20 6 20 10Z"/><path stroke="#2a2030" stroke-width="2" stroke-linecap="round" d="M12 4.500V2"/>'),
  marble: icon('<circle cx="12" cy="12" r="8.500" fill="#4cc9e0" stroke="#2a2030" stroke-width="1.600"/><path fill="#fffaf0" d="M7 14c3-7 7-1 10-6-1 8-6 9-10 6Z"/>'),
  leaf: icon('<path fill="#ff8f4a" stroke="#2a2030" stroke-width="1.600" stroke-linejoin="round" d="M6 18C2 9 10 4 20 4c1 10-5 17-14 14Z"/><path fill="none" stroke="#2a2030" stroke-width="1.500" stroke-linecap="round" d="M3.500 21 14 10M9 15V10M10 14h5"/>'),
  button: icon('<circle cx="12" cy="12" r="8.500" fill="#ffd23f" stroke="#2a2030" stroke-width="1.600"/><circle cx="12" cy="12" r="5.500" fill="none" stroke="#a87f08" stroke-width="1.300"/><path stroke="#2a2030" stroke-width="2.200" stroke-linecap="round" d="M10 10v.1M14 10v.1M10 14v.1M14 14v.1"/>'),
  heart: icon('<path fill="#ff6b5e" stroke="#fffaf0" stroke-width="1.600" d="M12 20C5 15 3 11.500 3 8.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 9 1.500C21 11.500 19 15 12 20Z"/>'),
};
