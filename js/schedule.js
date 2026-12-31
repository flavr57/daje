// Chooses what to practise next and builds serialisable exercises. No DOM.
import { MODES, LEVELS, lvl, mainSkill, skillsFor, isDue, newRec } from './learn.js';
import { cloze, tokens, norm, strip, distance } from './text.js';

const shuffle = (a, rnd) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const weighted = (list, w, rnd) => { let t = 0; const ws = list.map(x => { const v = Math.max(0, w(x)); t += v; return v; }); if (!t) return list[Math.floor(rnd() * list.length)]; let r = rnd() * t; for (let i = 0; i < list.length; i++) if ((r -= ws[i]) <= 0) return list[i]; return list.at(-1); };
const caps = (s, on) => on ? s[0].toUpperCase() + s.slice(1) : s;
const words = s => strip(s).split(/\s+/).length;
const memo = new WeakMap();
export const clozeOf = i => { if (!memo.has(i)) memo.set(i, cloze(i)); return memo.get(i); };

export function fits(item, mode) {
  if (item.modes && !item.modes.includes(mode)) return false;
  const t = item.type, voc = t === 'word' || t === 'expression';
  switch (mode) {
    case 'abbina': return voc;
    case 'completa': return t === 'grammar' || (voc && !!clozeOf(item));
    case 'verbi': return t === 'verb';
    case 'ascolta': return voc || t === 'sentence' || t === 'verb' || t === 'grammar';
    case 'costruisci': return t === 'sentence' && tokens(item.it).length >= 3;
    case 'parla': return t === 'sentence' || t === 'prompt' || t === 'expression';
    case 'ricorda': return voc || (t === 'sentence' && words(item.it) <= 6);
  }
  return false;
}
export function bucket(r, now) { return !r || !r.n ? 'new' : isDue(r, now) ? 'due' : r.m ? 'mastered' : 'early'; }

/** Target level for a mode: per-mode manual level, manual level, or the learner's own estimate. */
export function target(st, mode, item) {
  const { prefs, profile } = st;
  if (prefs.difficulty === 'manual') return { t: lvl(prefs.modeLevels?.[mode] || prefs.level), exact: true };
  const s = item ? skillsFor(mode, item)[0] : mainSkill[mode];
  return { t: Math.min(6, profile.skills[s].e + (prefs.difficulty === 'challenge' ? 1 : 0)), exact: false };
}

export const weakTopics = st => Object.entries(st.profile.topics).filter(([, t]) => t.c + t.w >= 3 && t.w / (t.c + t.w) > 0.35).sort((a, b) => b[1].w / (b[1].c + b[1].w) - a[1].w / (a[1].c + a[1].w)).map(x => x[0]);

export const FILTERS = {
  due: (i, r, st, now) => isDue(r, now),
  errors: (i, r) => !!r && !r.m && (r.hard || r.w > r.c * 0.5) && r.w > 0,
  personal: i => !!i.custom,
  expressions: (i, r) => i.type === 'expression' && !!r?.n,
  grammar: (i, r, st) => { const w = weakTopics(st); return !!i.topic && w.includes(i.topic) || (i.type === 'verb' && w.includes('verbi')); },
  mastered: (i, r) => !!r?.mAt
};

function pickMode(st, rnd, ctx) {
  const { profile: p, prefs } = st;
  if (ctx.first) return 'abbina';
  const avail = MODES.filter(m => (prefs.modes[m] ?? 1) > 0 && !(m === 'ascolta' && ctx.voice === false) && ctx.pool.some(i => fits(i, m)));
  const usable = avail.length ? avail : MODES.filter(m => ctx.pool.some(i => fits(i, m)) && !(m === 'ascolta' && ctx.voice === false));
  const avg = MODES.reduce((a, m) => a + p.skills[mainSkill[m]].e, 0) / MODES.length, last = p.lastModes;
  return weighted(usable, m => (prefs.modes[m] ?? 1) * (last.at(-1) === m ? 0.06 : last.at(-2) === m ? 0.5 : 1) * Math.min(2, Math.max(0.6, 1 + (avg - p.skills[mainSkill[m]].e) * 0.6)), rnd);
}

export function pickItem(st, mode, ctx, taken = []) {
  const { rnd, now } = ctx, skip = new Set(taken.map(i => i.id));
  let pool = ctx.pool.filter(i => fits(i, mode) && !skip.has(i.id) && (!ctx.also || ctx.also(i)));
  if (!pool.length) return null;
  const tgt = i => target(st, mode, i), manual = st.prefs.difficulty === 'manual' && !ctx.filter;
  if (manual) {   // exact level first, then the nearest one that has material
    const t = tgt().t, near = Math.min(...pool.map(i => Math.abs(lvl(i.level) - t)));
    pool = pool.filter(i => Math.abs(lvl(i.level) - t) === near);
  }
  for (const n of [14, 6, 2]) { const rec = new Set(st.profile.recent.slice(-n)), f = pool.filter(i => !rec.has(i.id)); if (f.length >= Math.min(4, pool.length)) { pool = f; break; } }
  const B = { due: [], new: [], early: [], mastered: [] };
  for (const i of pool) B[bucket(st.items.get(i.id), now)].push(i);
  const r = rnd(), first = ctx.filter ? 'due' : r < 0.6 ? 'due' : r < 0.85 ? 'new' : 'mastered';
  const near = B.new.filter(i => Math.abs(lvl(i.level) - tgt(i).t) < 1.1);
  const order = [first, 'due', near.length || manual ? 'new' : 'early', 'early', 'new', 'mastered'];
  const from = order.find(k => B[k].length), prod = mode === 'ricorda' || mode === 'parla' || mode === 'costruisci';
  const weak = new Set(weakTopics(st));
  return weighted(B[from], i => {
    const { t } = tgt(i), d = lvl(i.level) - t, q = st.items.get(i.id);
    let w = manual ? 1 : Math.exp(-(d * d) / (2 * (from === 'new' ? 0.36 : 1.2)));
    if (i.custom) w *= from === 'new' ? 3 : 1.6;
    if (i.topic && weak.has(i.topic)) w *= 1.7;
    if (q) { w *= 1 + q.w * 0.3; if (from === 'due') w *= 1 + Math.min(5, (now - q.due) / 864e5) * 0.3; if (prod && q.prod < q.rec) w *= 1.5; }
    return w + 1e-6;
  }, rnd);
}

/* ── Distractors ───────────────────────────────────── */
const meanings = i => [i.en, ...(i.enAlt || [])].flatMap(e => e.split(' / ')).map(e => norm(e).replace(/^(?:the|a|an|to) /, ''));
export const conflicts = (a, b) => a.id === b.id || norm(a.it) === norm(b.it) || meanings(a).some(m => meanings(b).includes(m)) || (a.accept || []).some(x => norm(x) === norm(b.it)) || (b.accept || []).some(x => norm(x) === norm(a.it));
function others(item, all, test, rnd) {
  return shuffle(all.filter(i => i.type === item.type && !conflicts(i, item) && test(i)), rnd)
    .sort((a, b) => ((b.pos === item.pos) - (a.pos === item.pos)) * 4 + ((b.cat === item.cat) - (a.cat === item.cat)) + (Math.abs(lvl(a.level) - lvl(item.level)) - Math.abs(lvl(b.level) - lvl(item.level))));
}
const uniq = (list, avoid, n) => { const seen = new Set(avoid.map(norm)), out = []; for (const x of list) { const k = norm(x); if (k && !seen.has(k)) { seen.add(k); out.push(x); } if (out.length === n) break; } return out; };

export function clozeOptions(item, all, rnd) {
  const c = clozeOf(item), up = /^\p{Lu}/u.test(c.answer) && !c.before.trim();
  const pool = item.distractors?.length ? item.distractors : [];
  const extra = pool.length < 3 ? others(item, all, i => !!clozeOf(i), rnd).slice(0, 9).map(i => clozeOf(i).answer) : [];
  const fix = s => up ? caps(s, true) : /^\p{Lu}/u.test(s) && !item.distractors ? s[0].toLowerCase() + s.slice(1) : s;
  return shuffle([c.answer, ...uniq([...pool, ...shuffle(extra, rnd)].map(fix), [c.answer, ...(item.answers || [])], 3)], rnd);
}
const meaningOptions = (item, all, rnd) => shuffle([item.en, ...uniq(shuffle(others(item, all, () => true, rnd).slice(0, 8), rnd).map(i => i.en), [item.en], 3)], rnd);
function soundAlikes(item, all, rnd) {
  const me = norm(item.it), mine = new Set(me.split(' '));
  const score = i => { const o = norm(i.it); return item.type === 'word' ? -distance(me, o) : o.split(' ').filter(w => mine.has(w)).length * 2 - Math.abs(words(o) - words(me)) * 0.5; };
  const best = all.filter(i => i.type === item.type && norm(i.it) !== me).map(i => [score(i) + rnd() * 1.5, i.it]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
  return shuffle([item.it, ...uniq(best, [item.it], 2)].map(strip), rnd);
}

/* ── Exercise builders ─────────────────────────────── */
function board(st, ctx, mode) {
  const { rnd } = ctx, p = st.profile, { t } = target(st, 'abbina'), acc = p.skills.vocab.recent.slice(-10);
  let n = 4 + (t >= 2.6) + (t >= 3.9); if (acc.length >= 6 && acc.filter(x => x >= 0.6).length / acc.length < 0.65) n--;
  if (ctx.first) n = 4; n = Math.min(n, ctx.short ? 4 : 5);
  let variant = 'en';
  if (t >= 3.8 && rnd() < 0.5) variant = 'syn'; else if (t <= 3.2 && !ctx.filter && rnd() < 0.28 || ctx.variant === 'visual') variant = 'visual';
  if (ctx.variant) variant = ctx.variant;
  const need = variant === 'syn' ? i => !!i.syn : variant === 'visual' ? i => !!i.visual : null;
  const gather = also => {
    const got = [...(ctx.must || [])]; let guard = 0;
    while (got.length < n && guard++ < 40) { const i = pickItem(st, 'abbina', { ...ctx, also: x => (!also || also(x)) && !got.some(g => conflicts(g, x)) }, got); if (!i) break; got.push(i); }
    return got;
  };
  let got = gather(need);
  if (got.length < 3 && need) { variant = 'en'; got = gather(null); }
  if (got.length < 3 && ctx.filter) {   // top up a short review list from everything else
    const full = { ...ctx, pool: ctx.all, filter: null }; let guard = 0;
    while (got.length < 3 && guard++ < 20) { const i = pickItem(st, 'abbina', { ...full, also: x => !got.some(g => conflicts(g, x)) }, got); if (!i) break; got.push(i); }
  }
  if (got.length < 3) return null;
  const ids = got.map(i => i.id);
  return { k: 'match', mode, variant, ids, left: shuffle(ids, rnd), right: shuffle(ids, rnd), done: [], missed: [], ms: 0 };
}

const makers = {
  completa(item, st, ctx) {
    const r = st.items.get(item.id) || newRec(''), typed = ctx.k ? ctx.k === 'type' : !ctx.placement && r.rec >= 2 && ctx.rnd() < 0.55;
    return { k: typed ? 'type' : 'choice', id: item.id, options: typed ? null : clozeOptions(item, ctx.all, ctx.rnd) };
  },
  verbi(item, st, ctx) { return makers.completa(item, st, ctx); },
  ascolta(item, st, ctx) {
    const { rnd } = ctx, r = st.items.get(item.id) || newRec(''), n = tokens(item.it).length, t = target(st, 'ascolta').t, kinds = [];
    if (item.type === 'grammar' || item.type === 'verb') kinds.push('gap');
    else {
      kinds.push('meaning', 'identify');
      if (clozeOf(item)) kinds.push('gap');
      if (item.type === 'sentence' && n >= 3 && t >= 1.7) kinds.push('rebuild', 'rebuild');
      if (n <= 7 && (r.rec >= 1 || t >= 2.8)) kinds.push('dictation');
    }
    const kind = ctx.kind && kinds.includes(ctx.kind) ? ctx.kind : ctx.placement ? 'meaning' : kinds[Math.floor(rnd() * kinds.length)];
    const ex = { k: 'listen', kind, id: item.id };
    if (kind === 'meaning') ex.options = meaningOptions(item, ctx.all, rnd);
    if (kind === 'identify') ex.options = soundAlikes(item, ctx.all, rnd);
    if (kind === 'gap') ex.options = clozeOptions(item, ctx.all, rnd);
    if (kind === 'rebuild') { ex.tiles = shuffle(tokens(item.it), rnd); ex.picked = []; }
    return ex;
  },
  costruisci(item, st, ctx) {
    const { rnd } = ctx, base = tokens(item.it), t = target(st, 'costruisci').t, lure = [];
    if (t >= 1.8 || lvl(item.level) >= 2) lure.push(...(item.tiles || []));
    if (t >= 2.7 || lvl(item.level) >= 4) { const o = ctx.all.filter(i => i.type === 'sentence' && i.id !== item.id && Math.abs(lvl(i.level) - lvl(item.level)) <= 1); if (o.length) { const w = tokens(o[Math.floor(rnd() * o.length)].it).filter(x => x.length > 2 && !base.includes(x) && !lure.includes(x)); if (w.length) lure.push(w[Math.floor(rnd() * w.length)]); } }
    return { k: 'build', id: item.id, tiles: shuffle([...base, ...lure], rnd), picked: [] };
  },
  parla: item => ({ k: 'speak', id: item.id }),
  ricorda: item => ({ k: 'recall', id: item.id })
};

/** Missed items this game may bring back: any in mixed play, the same mode otherwise, and only this session's when a list is filtered. */
export const owed = (st, { mode = 'misto', filter = null, voice, sid } = {}) => (st.profile.retry || []).filter(e => st.byId.has(e.id)
  && (mode === 'misto' || mode === 'ripassa' || e.mode === mode) && (!filter || e.sid === sid) && !(voice === false && e.mode === 'ascolta'));
function retryExercise(st, opts, ctx, now) {
  const list = owed(st, opts), e = list.find(x => !x.wait); if (!e) return null;
  const c = { ...ctx, pool: ctx.all, filter: null, first: false, k: e.k, kind: e.kind, variant: null };
  if (e.mode === 'abbina') {   // several missed pairs share one board
    const same = []; for (const x of list) if (x.mode === 'abbina' && x.variant === e.variant && same.length < 4 && !same.some(i => conflicts(i, st.byId.get(x.id)))) same.push(st.byId.get(x.id));
    const b = board(st, { ...c, must: same, variant: e.variant || 'en' }, 'abbina'); return b && { ...b, retry: true, t: now };
  }
  return { ...makers[e.mode](st.byId.get(e.id), st, c), mode: e.mode, retry: true, t: now };
}

/**
 * opts: { mode: 'misto'|'ripassa'|one of MODES|'placement', filter, voice, rnd, now, step }
 * Returns a plain JSON-safe exercise, or null when nothing fits.
 */
export function nextExercise(st, opts = {}) {
  const rnd = opts.rnd || Math.random, now = opts.now || Date.now(), all = [...st.byId.values()].filter(i => i.level);
  let pool = all, filter = opts.filter || null;
  if (opts.mode === 'ripassa' && !filter) filter = 'due';
  if (filter) {
    const f = filter.startsWith?.('cat:') ? i => i.cat === filter.slice(4) : filter.startsWith?.('topic:') ? i => i.topic === filter.slice(6) : i => FILTERS[filter](i, st.items.get(i.id), st, now);
    pool = all.filter(f);
    if (!pool.length && opts.mode === 'ripassa') pool = all.filter(i => st.items.get(i.id)?.n);
    if (!pool.length) { pool = all; filter = null; }
  }
  const ctx = { rnd, now, all, pool, filter, voice: opts.voice, short: opts.short, kind: opts.kind, variant: opts.variant, placement: opts.mode === 'placement', first: opts.mode === 'misto' && !filter && st.profile.totals.challenges === 0 };
  if (ctx.placement) {
    const cycle = ['completa', 'verbi', 'completa', opts.voice === false ? 'verbi' : 'ascolta'], mode = cycle[(opts.step || 0) % cycle.length], want = (opts.step || 0) % 4 === 0 ? i => i.type !== 'grammar' : (opts.step || 0) % 4 === 2 ? i => i.type === 'grammar' : null;
    const item = pickItem({ ...st, prefs: { ...st.prefs, difficulty: 'auto' }, items: new Map() }, mode, { ...ctx, also: want });
    return item && { ...makers[mode](item, st, ctx), mode, tag: 'placement', t: now };
  }
  if (!ctx.placement) { const again = retryExercise(st, opts, ctx, now); if (again) return again; }
  const single = MODES.includes(opts.mode);
  for (let tries = 0; tries < 6; tries++) {
    const mode = single ? opts.mode : pickMode(st, rnd, ctx);
    if (!mode) return null;
    if (mode === 'abbina') { const b = board(st, ctx, mode); if (b) return { ...b, t: now }; if (single) return null; ctx.pool = ctx.pool.filter(i => i.type !== 'word'); if (!ctx.pool.length) ctx.pool = pool; continue; }
    const item = pickItem(st, mode, ctx);
    if (item) return { ...makers[mode](item, st, ctx), mode, tag: bucket(st.items.get(item.id), now), t: now };
    if (single) return null;
  }
  return null;
}

/** The single most useful suggestion for the home screen. */
export function recommend(st, voice, now = Date.now()) {
  let due = 0; for (const [id, r] of st.items) if (st.byId.has(id) && isDue(r, now)) due++;
  const fresh = [...st.byId.values()].filter(i => i.custom && !st.items.get(i.id)?.n).length;
  if (fresh >= 3) return { mode: 'ripassa', filter: 'personal', it: 'Il tuo vocabolario', en: `${fresh} personal items waiting`, due };
  if (due >= 8) return { mode: 'ripassa', filter: 'due', it: 'Ripassa', en: `${due} items due for review`, due };
  const p = st.profile, tried = MODES.filter(m => (m !== 'ascolta' || voice !== false) && (st.prefs.modes[m] ?? 1) > 0);
  if (p.totals.challenges < 8 || !tried.length) return { due };
  const weakest = tried.reduce((a, m) => p.skills[mainSkill[m]].e < p.skills[mainSkill[a]].e ? m : a);
  return { mode: weakest, due };
}
export { LEVELS };
