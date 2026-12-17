// Alerts when a focus or break interval ends: a short synthesized chime plus a desktop
// notification. No audio file is needed, so it works offline and adds nothing to download.

let ctx = null;

// Browsers only let audio start after a user gesture, so call this from the Start click.
// Also asks once for notification permission (which needs a gesture too).
export function primeTimerAlert() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) { ctx ||= new Ctx(); if (ctx.state === 'suspended') ctx.resume().catch(() => {}); }
  } catch { /* Audio unavailable; the notification still works. */ }
  try {
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  } catch { /* Some browsers throw instead of rejecting. */ }
}

// Three soft rising notes (C5, E5, G5).
export function playChime() {
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const start = ctx.currentTime + 0.05;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain(), at = start + i * 0.28;
      osc.type = 'sine'; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.25, at + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at); osc.stop(at + 0.95);
    });
  } catch { /* Ignore audio failures. */ }
}

export function notifyTimerEnd(title, body) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    new Notification(title, { body, tag: 'bindu-timer-end', icon: 'habittify/static/favicon.svg' });
  } catch { /* Some mobile browsers only allow notifications from a service worker. */ }
}
