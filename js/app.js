// Boot, shared state, navigation, saving and app updates.
import { h, bi, ui, toast } from './ui.js';
import { icon } from './art.js';
import { audio, onVoice, prime } from './audio.js';
import { loadContent } from './content.js';
import { load, write, savePrefs } from './store.js';
import { dayKey, newDay, skillLabel } from './learn.js';
import { norm } from './text.js';
import * as S from './screens.js';
import { startPlay, isPlaying, pausePlay, wakePlay, stopPlay } from './play.js';

const TABS = [['gioca', 'play', 'Gioca', 'Play', S.home], ['ripassa', 'review', 'Ripassa', 'Review', S.review], ['progressi', 'chart', 'Progressi', 'Progress', S.progress], ['impostazioni', 'gear', 'Impostazioni', 'Settings', S.settings]];
const el = document.getElementById('app'), view = h('main', { id: 'view', tabindex: '-1' }), nav = h('nav', { class: 'tabs', 'aria-label': 'Menu' });
let tab = 'gioca', chain = Promise.resolve(), warned = false;

const app = {
  st: null, cfg: null, topics: {}, categories: [], lexicon: new Set(), base: [],
  today() { const k = dayKey(); let d = this.st.days.get(k); if (!d) { d = newDay(k); this.st.days.set(k, d); } return d; },
  voice: () => audio.status === 'missing' ? false : audio.status === 'ok' ? true : null,
  label(s) { return skillLabel(this.st.profile.skills[s].e); },
  index() {
    this.st.byId = new Map([...this.base, ...this.st.custom.values()].map(i => [i.id, i]));
    this.lexicon = new Set([...this.st.byId.values()].flatMap(i => norm(`${i.type === 'prompt' ? '' : i.it} ${i.ex || ''}`).split(/[ ']/)).filter(w => w.length > 3));
  },
  /** Every save writes profile, session and today together with the changed records, in one transaction. */
  save(ops) {
    const t = this.today(), all = structuredClone([...ops, ['kv', 'profile', this.st.profile], ['kv', 'session', this.st.session || undefined], ['days', t.d, t]]);
    chain = chain.then(() => write(all)).catch(e => { console.error('Save failed', e); if (!warned) { warned = true; toast('Progress could not be saved. Export a backup in Settings and free some storage.', { ms: 8000 }); } });
    return chain;
  },
  prefs() { savePrefs(this.st.prefs); apply(); },
  play(opts) { prime(); startPlay(this, opts); },
  go(t) { tab = t; history.replaceState(null, '', '#' + t); this.render(); view.scrollTop = 0; scrollTo(0, 0); view.focus({ preventScroll: true }); },
  render() {
    const y = view.scrollTop, t = TABS.find(x => x[0] === tab) || TABS[0]; view.className = 'v-' + t[0]; view.replaceChildren(t[4](this)); view.scrollTop = y;
    nav.replaceChildren(...TABS.map(([id, ic, a, b]) => h('button', { type: 'button', 'aria-current': id === tab ? 'page' : null, onclick: () => this.go(id) }, icon(ic), bi(a, b))));
  },
  async reload() { await chain; const st = await load(); this.st = st; this.index(); apply(); this.render(); }
};
function apply() {
  const p = app.st.prefs, r = document.documentElement; ui.lang = p.lang; ui.motion = p.motion; audio.prefs = { rate: p.rate, sfx: p.sfx, haptics: p.haptics };
  r.dataset.theme = p.theme; r.dataset.lang = p.lang; r.classList.toggle('still', !p.motion);
  const dark = p.theme === 'dark' || (p.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name=theme-color]').content = dark ? '#0b1a29' : '#f5efe2';
}
const get = async p => { const r = await fetch(p); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.json(); };

async function boot() {
  try {
    const [content, st] = await Promise.all([loadContent(get), load()]);
    Object.assign(app, { cfg: content.cfg, topics: content.topics, categories: content.categories, base: content.items, st });
    if (content.problems.length) console.warn('Content problems', content.problems);
  } catch (e) {
    console.error(e); el.replaceChildren(h('div', { class: 'blank' }, h('h2', null, 'Un attimo…'), h('p', { class: 'help' }, 'DAJÉ! could not load. Connect once to finish installing, then try again. Your progress is safe.'), h('button', { type: 'button', class: 'btn primary', onclick: () => location.reload() }, 'Riprova · Try again'))); return;
  }
  app.index(); apply(); el.replaceChildren(view, nav);
  const want = location.hash.slice(1); if (TABS.some(t => t[0] === want)) tab = want;
  app.render(); onVoice(() => { if (!isPlaying() && !document.querySelector('dialog[open]')) app.render(); });
  // Returning within ten minutes of leaving mid-game drops you straight back in.
  const s = app.st.session; if (s?.ex && s.at && Date.now() - s.at < 6e5) startPlay(app, { resume: true });
  const now = new URLSearchParams(location.search).get('play'); if (now && !isPlaying()) app.play(s?.ex ? { resume: true } : { mode: 'misto' });
}
document.addEventListener('visibilitychange', () => { if (!app.st) return; if (document.hidden) pausePlay(); else { wakePlay(); if (!isPlaying() && !document.querySelector('dialog[open]')) app.render(); } });
addEventListener('pagehide', () => app.st && pausePlay());
document.addEventListener('pointerdown', prime, { once: true });
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => app.st && apply());

/* ── Safe updates: the new version waits until you accept, and never touches saved progress ── */
if ('serviceWorker' in navigator && (location.protocol === 'https:' || /^(localhost|127\.|\[::1\])/.test(location.hostname))) {
  let refreshing = false, accepted = false; const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if ((had || accepted) && !refreshing) { refreshing = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    // Never cover a game in progress: the offer waits until the player leaves it.
    const offer = w => isPlaying() ? addEventListener('daje:left', () => offer(w), { once: true }) : toast('Nuova versione pronta · Update ready', { action: 'Aggiorna', ms: 0, onaction: async () => { accepted = true; if (app.st) { pausePlay(); await chain; } w.postMessage('skip'); } });
    if (reg.waiting && had) offer(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); }); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(e => console.warn('Offline mode unavailable', e));
}
if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') window.daje = { app, stopPlay };
boot();
