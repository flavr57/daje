// Italian system voices, synthesised interface sounds, haptics and optional speech recognition.
import { strip } from './text.js';
export const audio = { voice: null, status: 'unknown', prefs: { rate: 0.95, sfx: true, haptics: true } };   // status: unknown | ok | missing
const synth = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null;
const listeners = new Set(); export const onVoice = f => listeners.add(f);
const setStatus = s => { if (audio.status !== s) { audio.status = s; listeners.forEach(f => f(s)); } };

function choose() {
  if (!synth) return setStatus('missing');
  const all = synth.getVoices(); if (!all.length) return;
  const it = all.filter(v => /^it([-_]|$)/i.test(v.lang));
  if (!it.length) return setStatus('missing');
  const score = v => (v.localService ? 4 : 0) + (/premium|enhanced|migliorat/i.test(v.name + v.voiceURI) ? 3 : 0) + (/alice|federica|emma|luca|elsa|isabella/i.test(v.name) ? 1 : 0) - (/eddy|flo|grandma|grandpa|nonn|reed|rocko|sandy|shelley/i.test(v.name) ? 3 : 0);
  audio.voice = it.sort((a, b) => score(b) - score(a))[0]; setStatus('ok');
}
if (synth) { choose(); synth.addEventListener?.('voiceschanged', choose); [300, 1000, 2500].forEach(t => setTimeout(choose, t)); } else audio.status = 'missing';

let primed = false, current = null;
/** iOS only allows speech after a touch, so the first tap unlocks it. */
export function prime() {
  if (!primed && synth) { primed = true; try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); } catch {} }
  ctx();
}
/** Resolves true if speech started, false if the device stayed silent. */
export function speak(text, { slow = false } = {}) {
  if (!synth || audio.status === 'missing') return Promise.resolve(false);
  return new Promise(res => {
    try {
      synth.cancel();
      const u = current = new SpeechSynthesisUtterance(strip(text).replace(/…/g, '').replace(/ – /g, '. ').replace(/ \/ /g, '. '));
      u.lang = 'it-IT'; if (audio.voice) u.voice = audio.voice;
      u.rate = slow ? Math.max(0.5, audio.prefs.rate * 0.62) : audio.prefs.rate;
      let done = false; const end = v => { if (!done) { done = true; res(v); } };
      u.onstart = () => end(true); u.onend = () => end(true); u.onerror = e => { if (e.error === 'language-unavailable' || e.error === 'voice-unavailable') setStatus('missing'); end(e.error === 'interrupted' || e.error === 'canceled'); };
      setTimeout(() => synth.speak(u), 30); setTimeout(() => end(false), 2600);
    } catch { res(false); }
  });
}
export const hush = () => { try { synth?.cancel(); } catch {} };

/* ── Interface sounds: small tuned plucks, no files ── */
let ac = null;
function ctx() { if (!audio.prefs.sfx) return null; try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); } catch { ac = null; } return ac; }
function pluck(f, at = 0, len = 0.22, vol = 0.12, type = 'triangle') {
  const a = ctx(); if (!a) return; const t = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + len + 0.02);
}
const SCALE = [392, 440, 494, 587, 659, 784, 880, 988, 1175];
export const sfx = {
  tap: () => pluck(520, 0, 0.06, 0.04, 'sine'),
  good: (combo = 1) => { const f = SCALE[Math.min(combo, SCALE.length) - 1] || 392; pluck(f); pluck(f * 1.5, 0.06, 0.28, 0.08); },
  bad: () => { pluck(196, 0, 0.2, 0.08, 'sine'); pluck(174, 0.09, 0.26, 0.07, 'sine'); },
  board: () => [523, 659, 784, 1047].forEach((f, i) => pluck(f, i * 0.07, 0.35, 0.1)),
  big: () => { [392, 523, 659, 784, 1047, 1319].forEach((f, i) => pluck(f, i * 0.09, 0.6, 0.1)); [262, 330, 392].forEach(f => pluck(f, 0.54, 1, 0.06)); }
};

/* ── Haptics: Vibration API, or the system switch tick on recent iPhones ── */
let sw = null;
export function buzz(kind = 'light') {
  if (!audio.prefs.haptics) return;
  try {
    if (navigator.vibrate) { navigator.vibrate({ light: 8, good: 14, bad: [18, 50, 18], big: [15, 40, 15, 40, 40] }[kind] || 8); return; }
    if (!sw) { sw = document.createElement('label'); sw.setAttribute('aria-hidden', 'true'); sw.style.cssText = 'position:fixed;left:-99px;opacity:0;pointer-events:none'; const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1; sw.append(i); document.body.append(sw); }
    sw.click(); if (kind === 'bad' || kind === 'big') setTimeout(() => sw.click(), 110);
  } catch {}
}

/* ── Speech recognition (off by default: browsers may send audio to Apple or Google) ── */
const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
export const canListen = !!SR;
export function listen() {
  let r; const p = new Promise((res, rej) => {
    try {
      r = new SR(); r.lang = 'it-IT'; r.interimResults = false; r.maxAlternatives = 3; let got = null;
      r.onresult = e => { got = [...e.results[0]].map(a => a.transcript); };
      r.onerror = e => rej(new Error(e.error)); r.onend = () => got ? res(got) : rej(new Error('no-speech')); r.start();
    } catch (e) { rej(e); }
  });
  return { result: p, stop: () => { try { r.stop(); } catch {} } };
}
