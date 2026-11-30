// Ember Tide — procedural sound, no audio files: a few oscillator blips for chops,
// pickups, wisp deaths and the fire. Silent until the first click (browser policy).

let ctx = null;
let muted = false;

export function setMuted(m) { muted = m; }

function ac() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function sfx(name) {
  if (muted) return;
  const a = ac();
  if (!a) return;
  const now = a.currentTime;
  const o = a.createOscillator(), g = a.createGain();
  o.connect(g); g.connect(a.destination);
  if (name === 'chop') { o.type = 'triangle'; o.frequency.setValueAtTime(180, now); o.frequency.exponentialRampToValueAtTime(90, now + 0.08); }
  else if (name === 'pickup') { o.type = 'sine'; o.frequency.setValueAtTime(660, now); o.frequency.exponentialRampToValueAtTime(990, now + 0.09); }
  else if (name === 'wisp') { o.type = 'sawtooth'; o.frequency.setValueAtTime(520, now); o.frequency.exponentialRampToValueAtTime(120, now + 0.25); }
  else if (name === 'craft') { o.type = 'square'; o.frequency.setValueAtTime(330, now); o.frequency.setValueAtTime(440, now + 0.07); }
  else if (name === 'hurt') { o.type = 'sawtooth'; o.frequency.setValueAtTime(140, now); o.frequency.exponentialRampToValueAtTime(70, now + 0.15); }
  else { o.type = 'sine'; o.frequency.setValueAtTime(440, now); }
  g.gain.setValueAtTime(0.12, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
  o.start(now); o.stop(now + 0.2);
}
