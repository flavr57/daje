// Spaced repetition, independent skill estimates and rewards. Pure functions over plain state.
export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export const lvl = l => LEVELS.indexOf(l) + 1;
export const SKILLS = ['vocab', 'recall', 'reading', 'listening', 'grammar', 'verbs', 'construction', 'speaking', 'idioms'];
export const MODES = ['abbina', 'completa', 'verbi', 'ascolta', 'costruisci', 'parla', 'ricorda'];
const START = { vocab: 3, recall: 2.2, reading: 3, listening: 2.5, grammar: 2, verbs: 2, construction: 2, speaking: 2, idioms: 2.2 };
const DAY = 864e5;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const addDays = (key, n) => { const [y, m, d] = key.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n, 12).getTime()); };

export const newProfile = (now = Date.now()) => ({
  v: 1, created: now, xp: 0, combo: 0, comboPaid: [], longest: 0,
  skills: Object.fromEntries(SKILLS.map(s => [s, { e: START[s], n: 0, c: 0, w: 0, recent: [] }])),
  topics: {}, modes: {},
  totals: { challenges: 0, correct: 0, wrong: 0, ms: 0, perfect: 0, hard: 0, recC: 0, recW: 0, prodC: 0, prodW: 0, built: 0, recalled: 0 },
  bests: { combo: 0, dayXp: 0, dayDone: 0, boardMs: 0 },
  achievements: {}, recent: [], lastModes: [], retry: [], streakSeen: 0,
  lastBackup: 0, backupAt: 0, placement: null, langHint: 0
});
export const newDay = d => ({ d, xp: 0, done: 0, correct: 0, wrong: 0, ms: 0, goal: 0, recC: 0, recW: 0, prodC: 0, prodW: 0 });
export const newRec = id => ({ id, n: 0, c: 0, w: 0, last: 0, due: 0, int: 0, ease: 2.1, rec: 0, prod: 0, by: {}, help: 0, lapses: 0, hard: false, m: false, mAt: 0, xpDay: '', xpN: 0, gDay: '', gRec: 0, gProd: 0 });

/* ── Spaced repetition ─────────────────────────────── */
export const mastery = r => r ? Math.round(clamp(r.rec, 0, 5) / 5 * 40 + clamp(r.prod, 0, 4) / 4 * 60) : 0;
export const isDue = (r, now = Date.now()) => !!r && r.n > 0 && r.due <= now;

/** score 0–1; kind 'rec' (recognised), 'build' (assembled from tiles) or 'prod' (produced from memory). */
export function review(r, { score, kind, mode, assisted = false }, now = Date.now()) {
  const wasDue = r.n === 0 || r.due <= now, today = dayKey(now), ok = score >= 0.6;
  if (r.gDay !== today) { r.gDay = today; r.gRec = 0; r.gProd = 0; }
  const by = r.by[mode] ||= { c: 0, w: 0 };
  r.n++; r.last = now; if (assisted) r.help++;
  if (ok) {
    r.c++; by.c++;
    // Daily caps stop one long session from faking long-term memory.
    const grow = (k, g, cap, amt) => { const add = Math.min(amt, cap - r[g]); if (add > 0) { r[k] = Math.min(5, r[k] + add); r[g] += add; } };
    const amt = score * (assisted ? 0.4 : 1) * (kind === 'build' ? 0.5 : 1);
    if (kind !== 'rec') { grow('prod', 'gProd', 1.5, amt); grow('rec', 'gRec', 2, amt * 0.7); }
    else grow('rec', 'gRec', 2, amt);
    if (wasDue) {
      let next = r.int < 0.4 ? 0.4 : r.int < 1 ? 1 : r.int < 2.5 ? 3 : r.int * r.ease;
      if (assisted) next = Math.max(0.4, r.int);
      if (r.prod < 1) next = Math.min(next, 4);   // recognised but never produced: keep it close
      r.int = Math.min(next, 180);
      r.ease = Math.min(2.6, r.ease + 0.03);
      r.due = now + r.int * DAY;
    }
  } else {
    r.w++; by.w++;
    if (r.int >= 1) r.lapses++;
    if (kind !== 'rec') r.prod = Math.max(0, r.prod - 1); else { r.rec = Math.max(0, r.rec - 1); r.prod = Math.max(0, r.prod - 0.4); }
    r.ease = Math.max(1.3, r.ease - 0.15);
    r.int = 0; r.due = now + 3 * 6e4;             // back in a few minutes
    if (r.w >= 2 || r.lapses) r.hard = true;
  }
  r.m = mastery(r) >= 80 && r.prod >= 3 && r.int >= 6;
  const first = r.m && !r.mAt;
  if (first) r.mAt = now;
  return { ok, wasDue, firstMastery: first };
}

/* ── Skill estimates (1 = A1 … 6 = C2) ─────────────── */
export function updateSkill(s, level, score, { weight = 1, challenge = false } = {}) {
  const L = lvl(level), p = 1 / (1 + Math.exp(-((s.e - L) * 1.5 + 1.3)));
  let k = (s.n < 12 ? 0.34 : 0.17) * weight, delta = k * (score - p);
  if (challenge && delta < 0 && L > s.e + 0.4) delta = 0;     // exploring upward never costs you
  // Repeated misses on material at or below your level pull difficulty down faster.
  if (delta < 0 && L <= s.e + 0.4 && s.recent.slice(-3).filter(x => x < 0.6).length >= 2) delta *= 1.6;
  s.e = clamp(s.e + delta, 0.7, 6.3); s.n++;
  if (score >= 0.6) s.c++; else s.w++;
  s.recent.push(score); if (s.recent.length > 20) s.recent.shift();
}
export const skillLabel = e => {
  const x = clamp(e, 1, 6), lo = Math.floor(x), f = x - lo;
  return f > 0.35 && f < 0.65 && lo < 6 ? `${LEVELS[lo - 1]}–${LEVELS[lo]}` : LEVELS[Math.round(x) - 1];
};
export function skillsFor(mode, item) {
  const idiom = item.type === 'expression' ? ['idioms'] : [];
  switch (mode) {
    case 'abbina': return ['vocab', ...idiom];
    case 'completa': return item.type === 'grammar' ? ['grammar', 'reading'] : ['reading', ...idiom];
    case 'verbi': return ['verbs'];
    case 'ascolta': return ['listening'];
    case 'costruisci': return ['construction'];
    case 'parla': return ['speaking'];
    default: return ['recall', ...idiom];
  }
}
export const mainSkill = { abbina: 'vocab', completa: 'grammar', verbi: 'verbs', ascolta: 'listening', costruisci: 'construction', parla: 'speaking', ricorda: 'recall' };

/* ── Streaks ───────────────────────────────────────── */
export function streak(days, today, { protect = true, need = 3, every = 7 } = {}) {
  const on = k => (days.get(k)?.done || 0) >= need;
  let k = today, n = 0, saved = [], sinceSave = Infinity;
  const todayDone = on(k);
  if (!todayDone) k = addDays(k, -1);
  for (;;) {
    if (on(k)) { n++; sinceSave++; k = addDays(k, -1); continue; }
    if (protect && sinceSave >= every && on(addDays(k, -1))) { saved.push(k); sinceSave = 0; k = addDays(k, -1); continue; }
    break;
  }
  return { n, todayDone, saved: n ? saved : [] };
}

/* ── Rewards ───────────────────────────────────────── */
export function rankOf(xp, cfg) {
  let i = 0; while (i + 1 < cfg.ranks.length && xp >= cfg.ranks[i + 1].xp) i++;
  const next = cfg.ranks[i + 1], base = cfg.ranks[i].xp;
  return { i, name: cfg.ranks[i].name, next: next?.name, toNext: next ? next.xp - xp : 0, p: next ? (xp - base) / (next.xp - base) : 1 };
}
export function metrics(st) {
  const p = st.profile; let mastered = 0, masteredExpressions = 0;
  for (const r of st.items.values()) if (r.mAt) { mastered++; if (st.byId?.get(r.id)?.type === 'expression') masteredExpressions++; }
  return { streak: p.longest, mastered, masteredExpressions, perfect: p.totals.perfect, bestCombo: p.bests.combo, verbs: p.modes.verbi?.c || 0,
    built: p.totals.built, listened: p.modes.ascolta?.c || 0, recalled: p.totals.recalled, hard: p.totals.hard, challenges: p.totals.challenges, hours: p.totals.ms / 36e5 };
}

/**
 * Apply one graded answer. Mutates state and returns what happened, for the UI.
 * res: {id, mode, score, kind, assisted, self, placement}
 */
export function applyAnswer(st, item, res, cfg, prefs, now = Date.now()) {
  const p = st.profile, today = dayKey(now), ev = { xp: 0, base: 0, bonus: [], ok: res.score >= 0.6 };
  const day = st.days.get(today) || newDay(today); st.days.set(today, day);
  const r = st.items.get(item.id) || newRec(item.id); st.items.set(item.id, r);
  const seenToday = r.last && dayKey(r.last) === today, wasMastered = r.m, wasHard = r.hard;
  for (const s of skillsFor(res.mode, item))
    updateSkill(p.skills[s], item.level, res.score, { weight: (seenToday ? 0.35 : 1) * (res.self ? 0.6 : 1) * (res.placement ? 1.8 : 1), challenge: prefs.difficulty === 'challenge' });
  if (item.topic || item.verb) { const t = p.topics[item.topic || 'verbi'] ||= { c: 0, w: 0 }; t[ev.ok ? 'c' : 'w']++; if (t.c + t.w > 40) { t.c *= 0.7; t.w *= 0.7; } }
  const rv = review(r, res, now);
  const key = (res.kind === 'prod' ? 'prod' : 'rec') + (ev.ok ? 'C' : 'W');
  p.totals[key]++; day[key]++;
  const md = p.modes[res.mode] ||= { n: 0, c: 0, w: 0 }; md[ev.ok ? 'c' : 'w']++;
  p.totals[ev.ok ? 'correct' : 'wrong']++; day[ev.ok ? 'correct' : 'wrong']++;

  if (ev.ok) {
    if (r.xpDay !== today) { r.xpDay = today; r.xpN = 0; }
    const rep = cfg.sameDayRepeat[Math.min(r.xpN, cfg.sameDayRepeat.length - 1)]; r.xpN++;
    ev.base = Math.round(cfg.xpByLevel[item.level] * (cfg.modeMultiplier[res.mode] ?? 1) * rep * (res.self ? res.score : 1)
      * (res.assisted ? cfg.assistedMultiplier : 1) * (wasMastered && !rv.wasDue ? cfg.masteredNotDueMultiplier : 1));
    p.combo++; if (p.combo > p.bests.combo) p.bests.combo = p.combo;
    if (ev.base > 0) {
      for (const [n, xp] of Object.entries(cfg.bonus.combo)) if (p.combo >= +n && !p.comboPaid.includes(n)) { p.comboPaid.push(n); ev.bonus.push({ k: 'combo', n: +n, xp }); }
      if (res.mode === 'costruisci' && !res.assisted) ev.bonus.push({ k: 'sentence', xp: cfg.bonus.sentenceUnassisted });
      if (res.kind === 'prod' && !res.assisted && !res.self && wasHard) { r.hard = false; ev.bonus.push({ k: 'difficult', xp: cfg.bonus.difficultRecall }); }
    }
    if (rv.firstMastery) ev.bonus.push({ k: 'mastered', xp: cfg.bonus.mastered });
    if (lvl(item.level) >= 4) p.totals.hard++;
    if (res.mode === 'costruisci') p.totals.built++;
    if (res.mode === 'ricorda' && !res.assisted) p.totals.recalled++;
  } else if (!res.self) { p.combo = 0; p.comboPaid = []; }   // honest self-assessment never breaks a combo
  grant(st, ev.base + ev.bonus.reduce((a, b) => a + b.xp, 0), day, ev);
  p.recent.push(item.id); if (p.recent.length > 24) p.recent.shift();
  return ev;
}
function grant(st, xp, day, ev) { ev.xp += xp; st.profile.xp += xp; day.xp += xp; if (day.xp > st.profile.bests.dayXp) st.profile.bests.dayXp = day.xp; }

/** Close a challenge (a board counts once). Returns celebratory events. */
export function finishChallenge(st, { mode, ms, perfect = false, eligible = true, xpBefore }, cfg, prefs, now = Date.now()) {
  const p = st.profile, today = dayKey(now), day = st.days.get(today) || newDay(today); st.days.set(today, day);
  const ev = { xp: 0, bonus: [], events: [] };
  p.totals.challenges++; day.done++; const t = clamp(ms, 0, 9e4); p.totals.ms += t; day.ms += t;
  (p.modes[mode] ||= { n: 0, c: 0, w: 0 }).n++;
  p.lastModes.push(mode); if (p.lastModes.length > 6) p.lastModes.shift();
  if (day.done > p.bests.dayDone) p.bests.dayDone = day.done;
  if (perfect) {
    p.totals.perfect++;
    if (!p.bests.boardMs || ms < p.bests.boardMs) p.bests.boardMs = ms;
    if (eligible) { ev.bonus.push({ k: 'perfect', xp: cfg.bonus.perfectBoard }); grant(st, cfg.bonus.perfectBoard, day, ev); }
  }
  if (!day.goal && day.xp >= prefs.goal) {
    day.goal = 1; ev.bonus.push({ k: 'goal', xp: cfg.bonus.dailyGoal }); grant(st, cfg.bonus.dailyGoal, day, ev); ev.events.push({ k: 'goal' });
  }
  const s = streak(st.days, today, { protect: prefs.protect, need: cfg.challengesPerActiveDay, every: cfg.protectionEveryDays });
  if (s.n > p.longest) p.longest = s.n;
  if (s.n < p.streakSeen) p.streakSeen = 0;
  const hit = cfg.streakMilestones.filter(m => m <= s.n && m > p.streakSeen).pop();
  if (hit) { p.streakSeen = hit; if (prefs.streakOn) ev.events.push({ k: 'streak', n: hit }); }
  const a = rankOf(xpBefore ?? p.xp, cfg), b = rankOf(p.xp, cfg);
  if (b.i > a.i) ev.events.push({ k: 'rank', name: b.name });
  const m = metrics(st);
  for (const x of cfg.achievements) if (!p.achievements[x.id] && m[x.metric] >= x.at) { p.achievements[x.id] = now; if (!(x.metric === 'streak' && (hit || !prefs.streakOn))) ev.events.push({ k: 'badge', a: x }); }
  return ev;
}

/** "I already know this": schedule a distant check instead of removing it. */
/* ── Second chances: a missed item returns, as the same kind of exercise, until it is answered unaided ── */
const RETRY_MAX = 20;
export function noteRetry(p, { id, mode, k, kind, variant }, { ok, assisted = false }, after = 3, sid = 0) {
  const at = p.retry.findIndex(x => x.id === id && x.mode === mode);
  if (ok && !assisted) { if (at >= 0) p.retry.splice(at, 1); return at >= 0 ? 'cleared' : null; }
  if (ok && at < 0) return null;                       // right with help, and not owed: nothing to repeat
  const e = at >= 0 ? p.retry.splice(at, 1)[0] : { id, mode, k: k || '', kind: kind || '', variant: variant || '' };
  e.wait = after + 1; e.sid = sid;                     // +1: the challenge being closed now counts one down
  p.retry.push(e); if (p.retry.length > RETRY_MAX) p.retry.shift(); return 'queued';
}
export const tickRetries = p => p.retry.forEach(e => { if (e.wait > 0) e.wait--; });
export const wakeRetries = p => p.retry.forEach(e => { e.wait = 0; });
export const dropRetry = (p, id) => { p.retry = p.retry.filter(e => e.id !== id); };

export function markKnown(st, id, now = Date.now()) {
  const r = st.items.get(id) || newRec(id); st.items.set(id, r); dropRetry(st.profile, id);
  Object.assign(r, { n: r.n + 1, last: now, rec: Math.max(r.rec, 4), prod: Math.max(r.prod, 2), int: 14, due: now + 14 * DAY, hard: false }); return r;
}
