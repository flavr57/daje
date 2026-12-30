// Local persistence. IndexedDB for learning history, localStorage for light preferences.
import { newProfile, newRec, newDay, SKILLS, LEVELS, MODES } from './learn.js';
import { cleanItem } from './content.js';

export const APP_VERSION = '1.0.0';
export const BACKUP_VERSION = 1;
export const DEFAULT_PREFS = {
  difficulty: 'auto', level: 'A2', modeLevels: {}, modes: Object.fromEntries(MODES.map(m => [m, 1])),
  goal: 250, streakOn: true, protect: true, rate: 0.95, autoplay: true, sfx: true, haptics: true, motion: true,
  theme: 'auto', lang: 'assist', autoNext: true, mic: false
};
const STORES = ['items', 'custom', 'days', 'kv'], PKEY = 'daje.prefs';
const num = (v, d = 0, lo = -Infinity, hi = Infinity) => Number.isFinite(+v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, +v)) : d;
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};

let db = null, fallback = false;
const open = () => new Promise((res, rej) => {
  const q = indexedDB.open('daje', 1);
  q.onupgradeneeded = () => { for (const s of STORES) if (!q.result.objectStoreNames.contains(s)) q.result.createObjectStore(s); };
  q.onsuccess = () => { q.result.onversionchange = () => { q.result.close(); db = null; }; q.result.onclose = () => { db = null; }; res(q.result); };
  q.onerror = () => rej(q.error); q.onblocked = () => rej(new Error('blocked'));
});
const memKey = (s, k) => `daje.${s}.${k}`;

/** ops: [store, key, value | undefined to delete]. All or nothing. */
export async function write(ops, retry = true) {
  if (!fallback) try {
    db ||= await open();
    return await new Promise((res, rej) => {
      const tx = db.transaction(STORES, 'readwrite');
      for (const [s, k, v] of ops) { const o = tx.objectStore(s); k === '*' ? o.clear() : v === undefined ? o.delete(k) : o.put(v, k); }
      tx.oncomplete = () => res(true); tx.onerror = tx.onabort = () => rej(tx.error || new Error('aborted'));
    });
  } catch (e) {
    db = null;                          // iOS can drop the connection after a long time in the background
    if (retry) return write(ops, false);
    throw e;
  }
  for (const [s, k, v] of ops) {
    if (k === '*') Object.keys(localStorage).filter(x => x.startsWith(memKey(s, ''))).forEach(x => localStorage.removeItem(x));
    else v === undefined ? localStorage.removeItem(memKey(s, k)) : localStorage.setItem(memKey(s, k), JSON.stringify(v));
  }
  return true;
}
async function readAll(s) {
  if (fallback) return new Map(Object.keys(localStorage).filter(k => k.startsWith(memKey(s, ''))).map(k => [k.slice(memKey(s, '').length), JSON.parse(localStorage.getItem(k))]));
  return new Promise((res, rej) => {
    const o = db.transaction(s).objectStore(s), m = new Map(), q = o.openCursor();
    q.onsuccess = () => { const c = q.result; if (c) { m.set(c.key, c.value); c.continue(); } else res(m); };
    q.onerror = () => rej(q.error);
  });
}

/* ── Shape repair: old versions and hand-edited backups must never crash the app ── */
export function fixProfile(p) {
  p = obj(p); const n = newProfile(num(p.created, Date.now())), o = { ...n, ...p, v: 1 };
  for (const k of ['xp', 'combo', 'longest', 'streakSeen', 'lastBackup', 'backupAt', 'langHint']) o[k] = num(p[k], n[k], 0);
  for (const k of ['totals', 'bests']) { o[k] = { ...n[k] }; for (const j in n[k]) o[k][j] = num(obj(p[k])[j], 0, 0); }
  o.skills = {}; for (const s of SKILLS) { const x = obj(obj(p.skills)[s]); o.skills[s] = { e: num(x.e, n.skills[s].e, 0.7, 6.3), n: num(x.n, 0, 0), c: num(x.c, 0, 0), w: num(x.w, 0, 0), recent: Array.isArray(x.recent) ? x.recent.map(v => num(v)).slice(-20) : [] }; }
  const cw = (src, keys) => Object.fromEntries(Object.entries(obj(src)).map(([k, v]) => [k, Object.fromEntries(keys.map(j => [j, num(obj(v)[j], 0, 0)]))]));
  o.topics = cw(p.topics, ['c', 'w']); o.modes = cw(p.modes, ['n', 'c', 'w']);
  o.achievements = Object.fromEntries(Object.entries(obj(p.achievements)).map(([k, v]) => [k, num(v, 1)]));
  for (const k of ['recent', 'lastModes', 'comboPaid']) o[k] = Array.isArray(p[k]) ? p[k].map(String) : [];
  o.retry = (Array.isArray(p.retry) ? p.retry : []).map(obj).filter(e => e.id && MODES.includes(e.mode)).slice(-20).map(e => ({ id: String(e.id), mode: e.mode, k: String(e.k || ''), kind: String(e.kind || ''), variant: String(e.variant || ''), wait: num(e.wait, 0, 0, 20), sid: num(e.sid, 0, 0) }));
  o.placement = p.placement ? num(p.placement, 1) : null;
  return o;
}
export function fixRec(r, id) {
  r = obj(r); const n = newRec(id), o = { ...n };
  for (const k in n) if (typeof n[k] === 'number') o[k] = num(r[k], n[k], 0); else if (typeof n[k] === 'boolean') o[k] = !!r[k]; else if (typeof n[k] === 'string') o[k] = String(r[k] ?? n[k]);
  o.id = id; o.by = Object.fromEntries(Object.entries(obj(r.by)).map(([k, v]) => [k, { c: num(obj(v).c, 0, 0), w: num(obj(v).w, 0, 0) }]));
  return o;
}
const fixDay = (d, k) => { const n = newDay(k), o = { ...n }; for (const j in n) if (j !== 'd') o[j] = num(obj(d)[j], 0, 0); return o; };
export function fixPrefs(p) {
  p = obj(p); const d = DEFAULT_PREFS, o = { ...d };
  for (const k in d) if (typeof d[k] === 'boolean' && typeof p[k] === 'boolean') o[k] = p[k];
  const one = (k, a) => { if (a.includes(p[k])) o[k] = p[k]; };
  one('difficulty', ['auto', 'manual', 'challenge']); one('level', LEVELS); one('theme', ['auto', 'light', 'dark']); one('lang', ['assist', 'optional', 'full']);
  o.goal = num(p.goal, d.goal, 20, 5000); o.rate = num(p.rate, d.rate, 0.5, 1.3);
  o.modes = {}; o.modeLevels = {}; for (const m of MODES) { o.modes[m] = num(obj(p.modes)[m], 1, 0, 3); if (LEVELS.includes(obj(p.modeLevels)[m])) o.modeLevels[m] = p.modeLevels[m]; }
  return o;
}

export async function load() {
  try { db = await open(); await readAll('kv'); } catch { fallback = true; }
  const [items, custom, days, kv] = await Promise.all(STORES.map(readAll));
  let prefs = {}; try { prefs = JSON.parse(localStorage.getItem(PKEY) || 'null') || kv.get('prefs') || {}; } catch { prefs = kv.get('prefs') || {}; }
  navigator.storage?.persist?.().catch(() => {});
  return {
    profile: fixProfile(kv.get('profile')), session: kv.get('session') || null, snapshot: kv.get('snapshot') || null,
    items: new Map([...items].map(([k, v]) => [k, fixRec(v, k)])), days: new Map([...days].map(([k, v]) => [k, fixDay(v, k)])),
    custom: new Map([...custom].flatMap(([k, v]) => { const { item } = cleanItem(v, { custom: true }); return item ? [[k, { ...item, id: k }]] : []; })),
    prefs: fixPrefs(prefs), fallback
  };
}
export function savePrefs(p) { try { localStorage.setItem(PKEY, JSON.stringify(p)); } catch {} return write([['kv', 'prefs', p]]).catch(() => {}); }

/* ── Backups ───────────────────────────────────────── */
export const makeBackup = st => ({
  format: 'daje-backup', version: BACKUP_VERSION, app: APP_VERSION, created: new Date().toISOString(),
  data: { profile: st.profile, prefs: st.prefs, items: [...st.items.values()], days: [...st.days.values()], custom: [...st.custom.values()] }
});
export function readBackup(text) {
  let b; try { b = typeof text === 'string' ? JSON.parse(text.trim()) : text; } catch { return { error: 'This file is not readable JSON. Nothing was changed.' }; }
  if (b?.format !== 'daje-backup') return { error: b?.format === 'daje-pack' ? 'This is a vocabulary pack. Import it from the vocabulary section.' : 'This is not a DAJÉ! backup. Nothing was changed.' };
  if (!(Number(b.version) >= 1)) return { error: 'This backup has no valid version number.' };
  if (Number(b.version) > BACKUP_VERSION) return { error: 'This backup was made by a newer version of the app. Update the app here first, then restore.' };
  const d = b.data; if (!d || typeof d !== 'object' || !Array.isArray(d.items) || !Array.isArray(d.days)) return { error: 'This backup is incomplete. Nothing was changed.' };
  const out = {
    created: b.created, profile: fixProfile(d.profile), prefs: fixPrefs(d.prefs),
    items: new Map(d.items.filter(x => typeof x?.id === 'string').map(x => [x.id, fixRec(x, x.id)])),
    days: new Map(d.days.filter(x => /^\d{4}-\d\d-\d\d$/.test(x?.d)).map(x => [x.d, fixDay(x, x.d)])), custom: new Map()
  };
  for (const c of Array.isArray(d.custom) ? d.custom : []) { const { item } = cleanItem(c, { custom: true }); if (item) { const id = typeof c.id === 'string' && c.id.startsWith('u-') ? c.id : item.id; out.custom.set(id, { ...item, id }); } }
  return { data: out };
}
/** Replace everything in one transaction. Keeps a snapshot of the current state so it can be undone. */
export async function replaceAll(st, data, { snapshot = true } = {}) {
  const snap = snapshot ? makeBackup(st) : null;
  await write([['items', '*'], ['days', '*'], ['custom', '*'],
    ...[...data.items].map(([k, v]) => ['items', k, v]), ...[...data.days].map(([k, v]) => ['days', k, v]), ...[...data.custom].map(([k, v]) => ['custom', k, v]),
    ['kv', 'profile', data.profile], ['kv', 'session', undefined], ['kv', 'snapshot', snap || undefined]]);
  await savePrefs(data.prefs);
}
