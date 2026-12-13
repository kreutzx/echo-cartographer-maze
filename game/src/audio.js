// All sound is synthesized with WebAudio — no audio files, no network. A soft pad chord
// underpins play; short blips mark steps, pickups, keys, danger and the finish fanfare.
let ctx = null, master = null, musicGain = null, padNodes = [];
export const audioState = { muted: false, sfx: 0.8, music: 0.5 };

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = audioState.muted ? 0 : 1;
  master.connect(ctx.destination);
  musicGain = ctx.createGain();
  musicGain.gain.value = audioState.music * 0.16;
  musicGain.connect(master);
  return ctx;
}
export function setMuted(muted) {
  audioState.muted = muted;
  if (master) master.gain.value = muted ? 0 : 1;
}
export function setVolumes(sfx, music) {
  audioState.sfx = sfx; audioState.music = music;
  if (musicGain) musicGain.gain.value = music * 0.16;
}
function tone(freq, { type = 'sine', dur = 0.15, gain = 0.2, slideTo = null, delay = 0 } = {}) {
  if (!ensureAudio()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain * audioState.sfx, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}
export const sfx = {
  step: () => tone(180 + Math.random() * 40, { type: 'triangle', dur: 0.06, gain: 0.05 }),
  bump: () => tone(90, { type: 'square', dur: 0.09, gain: 0.08 }),
  gem: () => { tone(880, { dur: 0.12, gain: 0.14 }); tone(1318, { dur: 0.18, gain: 0.12, delay: 0.06 }); },
  key: () => [660, 880, 1100].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.16, gain: 0.16, delay: i * 0.07 })),
  door: () => tone(220, { type: 'sawtooth', dur: 0.4, gain: 0.1, slideTo: 440 }),
  hurt: () => tone(320, { type: 'sawtooth', dur: 0.25, gain: 0.18, slideTo: 110 }),
  trap: () => tone(1400, { type: 'square', dur: 0.12, gain: 0.1, slideTo: 300 }),
  echo: () => tone(520, { dur: 0.7, gain: 0.16, slideTo: 1560 }),
  power: () => [523, 659, 784].forEach((f, i) => tone(f, { dur: 0.2, gain: 0.14, delay: i * 0.06 })),
  freeze: () => tone(1568, { dur: 0.5, gain: 0.12, slideTo: 784 }),
  portal: () => { tone(392, { dur: 0.45, gain: 0.16, slideTo: 1568 }); tone(1568, { dur: 0.4, gain: 0.1, slideTo: 523, delay: 0.12 }); },
  lever: () => { tone(160, { type: 'square', dur: 0.14, gain: 0.14, slideTo: 90 }); tone(880, { type: 'triangle', dur: 0.2, gain: 0.12, delay: 0.1 }); tone(1174, { type: 'triangle', dur: 0.26, gain: 0.12, delay: 0.2 }); },
  combo: (n) => tone(660 * Math.pow(1.122, Math.min(n, 8)), { type: 'triangle', dur: 0.16, gain: 0.15 }),
  tick: () => tone(1200, { type: 'square', dur: 0.05, gain: 0.07 }),
  win: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.42, gain: 0.18, delay: i * 0.11 })),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.4, gain: 0.16, delay: i * 0.16 })),
};
// A slow two-chord pad; the root note changes with the realm so each theme sounds different.
const ROOTS = { verdant: 220, ember: 196, frost: 262, void: 174, solar: 294 };
export function startPad(theme) {
  if (!ensureAudio()) return;
  stopPad();
  const root = ROOTS[theme] || 220;
  for (const ratio of [1, 1.5, 2, 2.52]) {
    const osc = ctx.createOscillator(), g = ctx.createGain(), lfo = ctx.createOscillator(), lfoGain = ctx.createGain();
    osc.type = 'sine'; osc.frequency.value = root * ratio;
    g.gain.value = 0.05;
    lfo.frequency.value = 0.07 + ratio * 0.03; lfoGain.gain.value = 0.025;
    lfo.connect(lfoGain).connect(g.gain);
    osc.connect(g).connect(musicGain);
    osc.start(); lfo.start();
    padNodes.push(osc, lfo);
  }
}
export function stopPad() {
  for (const node of padNodes) { try { node.stop(); } catch { /* already stopped */ } }
  padNodes = [];
}
