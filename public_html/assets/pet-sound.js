// The sounds of petting: a purr (or a dog's happy panting) that lasts as long as the hand does, and a small mew or bark.
// Sources and licences are in sfx/README.md.
const PETTING = .5, VOICE = .4; // quiet: it may play over the focus soundtrack
const HOLD_MS = 1800, FADE = .25;
// Each loop file repeats .3 s of itself at both ends, so any stretch of exactly this length loops without a click,
// whatever silence the MP3 format adds in front.
const LOOPS = { purr: 5.6036, 'purr-happy': 8.2626, pant: 4.7 }, LOOP_START = .15;
const VOICES = { cat: ['mew-1', 'mew-2'], dog: ['bark-1', 'bark-2'] };

export function petSound(isOn) {
  let ctx = null, playing = null, wanted = '', stopTimer = 0, spoke = 0;
  const files = new Map();
  function load(name) {
    if (!files.has(name)) files.set(name, fetch(new URL(`./sfx/${name}.mp3`, import.meta.url)).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(data => ctx.decodeAudioData(data)).catch(() => { files.delete(name); return null; }));
    return files.get(name);
  }
  // Browsers only let sound start after a click, tap or key press, and petting is one.
  function ready() {
    if (!isOn()) return false;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      ctx ||= new Ctx();
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      return true;
    } catch { return false; }
  }
  function source(buffer, volume) {
    const node = ctx.createBufferSource(), gain = ctx.createGain();
    node.buffer = buffer; gain.gain.value = volume;
    node.connect(gain).connect(ctx.destination);
    return { node, gain };
  }
  function fade() {
    if (!playing) return;
    const { node, gain } = playing; playing = null;
    gain.gain.setTargetAtTime(0, ctx.currentTime, FADE); node.stop(ctx.currentTime + FADE * 5);
  }
  function stop() { clearTimeout(stopTimer); wanted = ''; fade(); }
  return {
    stop,
    // Called for every stroke; it fades out by itself when the strokes end.
    async stroke(species, happy) {
      if (!ready()) return;
      const name = species === 'dog' ? 'pant' : happy ? 'purr-happy' : 'purr';
      clearTimeout(stopTimer); stopTimer = setTimeout(stop, HOLD_MS);
      if (wanted) return; // one purr lasts the whole time
      wanted = name;
      const buffer = await load(name);
      if (!buffer || wanted !== name || playing) { if (!buffer) wanted = ''; return; }
      const { node, gain } = playing = source(buffer, 0);
      node.loop = true; node.loopStart = LOOP_START; node.loopEnd = LOOP_START + LOOPS[name];
      gain.gain.setTargetAtTime(PETTING, ctx.currentTime, FADE);
      node.start(0, LOOP_START + Math.random() * LOOPS[name]);
    },
    async speak(species) {
      if (Date.now() - spoke < 2500 || !ready()) return;
      const at = spoke = Date.now(), names = VOICES[species], buffer = await load(names[Math.floor(Math.random() * names.length)]);
      if (buffer && Date.now() - at < 1000 && isOn()) source(buffer, VOICE).node.start();
    },
  };
}
