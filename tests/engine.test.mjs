// Run with: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { check, expand, tokens, norm, answersFor, cloze, strip } from '../js/text.js';
import * as L from '../js/learn.js';
import { loadContent, parseImport, markDuplicates, cleanItem, AI_PROMPT } from '../js/content.js';
import { nextExercise, clozeOptions, conflicts, fits, bucket } from '../js/schedule.js';

const get = async p => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));
const C = await loadContent(get);
const PREFS = { difficulty: 'auto', level: 'A2', modeLevels: {}, modes: {}, goal: 250, protect: true, streakOn: true };
const T0 = new Date(2027, 0, 10, 9).getTime(), DAY = 864e5;
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const state = (prefs = {}) => ({ profile: L.newProfile(T0), items: new Map(), days: new Map(), byId: new Map(C.items.map(i => [i.id, i])), prefs: { ...PREFS, ...prefs } });
const item = id => C.items.find(i => i.id === id);

test('content is valid, unique and at least 300 items', () => {
  assert.deepEqual(C.problems, []);
  assert.ok(C.items.length >= 300);
  const cats = new Set(C.categories.map(c => c.id));
  for (const i of C.items) { assert.ok(cats.has(i.cat), i.id); if (i.topic) assert.ok(C.topics[i.topic], i.topic); }
  assert.equal(new Set(C.items.filter(i => i.type !== 'prompt').map(i => i.type + norm(i.it))).size, C.items.filter(i => i.type !== 'prompt').length);
});
test('every item is reachable in some mode and every cloze has 4 distinct options', () => {
  const rnd = seeded(7);
  for (const i of C.items) {
    assert.ok(L.MODES.some(m => fits(i, m)), i.id);
    if (!fits(i, 'completa') && !fits(i, 'verbi')) continue;
    const o = clozeOptions(i, C.items, rnd), a = cloze(i).answer;
    assert.equal(o.length, 4, i.id + ' ' + o); assert.equal(new Set(o.map(norm)).size, 4, i.id + ' ' + o);
    assert.equal(o.filter(x => x === a).length, 1, i.id);
    for (const x of o) if (x !== a) assert.ok(!(i.answers || []).map(norm).includes(norm(x)), i.id);
  }
});
test('every item accepts its own answer and each listed alternative', () => {
  for (const i of C.items) for (const a of answersFor(i)) assert.ok(check(a, answersFor(i)).ok, a);
});
test('tiles rebuild every sentence', () => {
  for (const i of C.items.filter(i => i.type === 'sentence')) assert.equal(check(tokens(i.it).join(' '), [i.it]).grade, 'exact', i.it);
});
test('extra tiles never form a second accepted answer by swapping one word', () => {
  for (const i of C.items.filter(i => i.tiles)) for (const x of i.tiles) { const t = tokens(i.it); assert.ok(!t.includes(x), i.it + ' / ' + x);
    for (let k = 0; k < t.length; k++) { const s = [...t]; s[k] = x; assert.ok(!check(s.join(' '), answersFor(i)).ok, s.join(' ')); } }
});
test('answer checking', () => {
  const s = answersFor(item('s-mi-sono-svegliato-tardi-stamattina'));
  assert.ok(check('Stamattina mi sono svegliata tardi!', s).ok);
  assert.ok(!check('Stamattina ho svegliato tardi', s).ok);
  assert.equal(check('perche', ['perché']).grade, 'accent');
  assert.equal(check("perche'", ['perché']).grade, 'accent');
  assert.equal(check('Io vado al mare', ['Vado al mare']).grade, 'exact');
  assert.equal(check('spiaggia', ['la spiaggia'], { articles: true }).ok, true);
  assert.equal(check('il spiaggia', ['la spiaggia'], { articles: true }).grade, 'article');
  assert.equal(check('la spiagia', ['la spiaggia'], { articles: true, typos: true }).grade, 'typo');
  assert.equal(check('andato', ['andata'], { typos: true }).ok, false, 'endings matter');
  assert.equal(check('l’onda', ["l'onda"]).grade, 'exact');
  assert.equal(check('', ['x']).ok, false);
  assert.deepEqual(expand('[a|b] (c )d'), ['a d', 'a c d', 'b d', 'b c d']);
});
test('spaced repetition: wrong returns soon, right spreads out', () => {
  const r = L.newRec('x'); let t = T0;
  L.review(r, { score: 1, kind: 'rec', mode: 'abbina' }, t); const a = r.due - t;
  t = r.due + 1; L.review(r, { score: 1, kind: 'prod', mode: 'ricorda' }, t); const b = r.due - t;
  t = r.due + 1; L.review(r, { score: 1, kind: 'prod', mode: 'ricorda' }, t); const c = r.due - t;
  assert.ok(a < b && b < c);
  L.review(r, { score: 0, kind: 'prod', mode: 'ricorda' }, t + 1); assert.ok(r.due - t < 36e5);
});
test('recognition alone never reaches mastery; recall over time does', () => {
  const a = L.newRec('a'), b = L.newRec('b'); let t = T0;
  for (let i = 0; i < 40; i++) { L.review(a, { score: 1, kind: 'rec', mode: 'abbina' }, t); L.review(b, { score: 1, kind: 'prod', mode: 'ricorda' }, t); t += 4 * DAY; }
  assert.equal(a.m, false); assert.equal(b.m, true);
  const c = L.newRec('c'); for (let i = 0; i < 40; i++) L.review(c, { score: 1, kind: 'prod', mode: 'ricorda' }, T0 + i * 1000);
  assert.equal(c.m, false, 'one sitting is not mastery');
});
test('difficulty moves independently per skill, and challenge mode does not punish', () => {
  const st = state(), v = item('v-siamo-molto-stanchi-oggi'), b0 = st.profile.skills.vocab.e, e0 = st.profile.skills.verbs.e;
  for (let i = 0; i < 10; i++) L.updateSkill(st.profile.skills.verbs, 'A2', 1);
  assert.ok(st.profile.skills.verbs.e > e0 + 0.2); assert.equal(st.profile.skills.vocab.e, b0);
  const up = st.profile.skills.verbs.e; for (let i = 0; i < 8; i++) L.updateSkill(st.profile.skills.verbs, 'A2', 0); assert.ok(st.profile.skills.verbs.e < up - 0.6);
  const e = st.profile.skills.recall.e; L.updateSkill(st.profile.skills.recall, 'C1', 0, { challenge: true }); assert.equal(st.profile.skills.recall.e, e);
  assert.ok(v);
});
test('simulated learners settle at their own level', () => {
  for (const real of [1.5, 3, 4.5]) {
    const s = { e: 2, n: 0, c: 0, w: 0, recent: [] }, rnd = seeded(real * 1000 | 0 + 3); let sum = 0;
    for (let i = 0; i < 400; i++) { const l = Math.min(6, Math.max(1, Math.round(s.e + (rnd() - 0.5) * 1.2))); L.updateSkill(s, L.LEVELS[l - 1], rnd() < 1 / (1 + Math.exp(-((real - l) * 1.5 + 1.3))) ? 1 : 0); if (i >= 200) sum += s.e; }
    assert.ok(Math.abs(sum / 200 - real) < 0.6, `${real} → ${sum / 200}`);
  }
});
const right = { score: 1, kind: 'prod', assisted: false };
test('XP by level, combos, no farming', () => {
  const st = state(), pool = C.items.filter(i => i.level === 'B1' && i.type === 'word').slice(0, 21); let combo = {};
  pool.forEach((i, k) => { const ev = L.applyAnswer(st, i, { ...right, mode: 'ricorda' }, C.cfg, st.prefs, T0 + k); assert.equal(ev.base, 25); ev.bonus.forEach(b => { if (b.k === 'combo') combo[b.n] = b.xp; }); });
  assert.deepEqual(combo, { 5: 15, 10: 50, 20: 100 });
  const xs = [2, 3, 4, 5].map(k => L.applyAnswer(st, pool[0], { ...right, mode: 'ricorda' }, C.cfg, st.prefs, T0 + 1000 * k).base);
  assert.deepEqual(xs, [13, 6, 0, 0]);
  const xp = st.profile.xp; L.applyAnswer(st, pool[1], { mode: 'ricorda', score: 0, kind: 'prod' }, C.cfg, st.prefs, T0 + 9999);
  assert.equal(st.profile.xp, xp); assert.equal(st.profile.combo, 0);
});
test('bonuses: sentence, difficult recall, goal once a day', () => {
  const st = state(), s = item('s-come-stai-oggi');
  assert.ok(L.applyAnswer(st, s, { ...right, mode: 'costruisci' }, C.cfg, st.prefs, T0).bonus.some(b => b.k === 'sentence' && b.xp === 25));
  const w = item('w-la-marea');
  L.applyAnswer(st, w, { mode: 'ricorda', score: 0, kind: 'prod' }, C.cfg, st.prefs, T0); L.applyAnswer(st, w, { mode: 'ricorda', score: 0, kind: 'prod' }, C.cfg, st.prefs, T0);
  assert.ok(L.applyAnswer(st, w, { ...right, mode: 'ricorda' }, C.cfg, st.prefs, T0).bonus.some(b => b.k === 'difficult'));
  assert.ok(!L.applyAnswer(st, w, { ...right, mode: 'ricorda' }, C.cfg, st.prefs, T0).bonus.some(b => b.k === 'difficult'));
  st.prefs.goal = 20;
  assert.ok(L.finishChallenge(st, { mode: 'ricorda', ms: 5000 }, C.cfg, st.prefs, T0).events.some(e => e.k === 'goal'));
  assert.ok(!L.finishChallenge(st, { mode: 'ricorda', ms: 5000 }, C.cfg, st.prefs, T0).events.some(e => e.k === 'goal'));
});
test('streaks, protection day and milestones', () => {
  const days = new Map(), on = k => days.set(k, { done: 3 }), today = '2027-03-10';
  for (const n of [1, 2, 4, 5]) on(L.addDays(today, -n));
  assert.equal(L.streak(days, today, { protect: true }).n, 4); assert.equal(L.streak(days, today, { protect: false }).n, 2);
  days.set(today, { done: 2 }); assert.equal(L.streak(days, today, {}).todayDone, false);
  for (const n of [7, 8]) on(L.addDays(today, -n));
  assert.equal(L.streak(days, today, { protect: true }).n, 4, 'one protected day a week');
  const st = state(); let got = [];
  for (let d = 0; d < 3; d++) for (let k = 0; k < 3; k++) got.push(...L.finishChallenge(st, { mode: 'verbi', ms: 1000 }, C.cfg, st.prefs, T0 + d * DAY).events);
  assert.deepEqual(got.filter(e => e.k === 'streak').map(e => e.n), [3]);
});
test('scheduler: valid in every setup, no quick repeats, all modes appear', () => {
  for (const difficulty of ['auto', 'manual', 'challenge']) for (const level of L.LEVELS) {
    if (difficulty !== 'manual' && level !== 'A2') continue;
    const st = state({ difficulty, level }), rnd = seeded(11), modes = {}, hist = []; let now = T0;
    for (let k = 0; k < 150; k++) {
      const ex = nextExercise(st, { mode: 'misto', rnd, now, voice: true }); assert.ok(ex, difficulty + level);
      assert.deepEqual(JSON.parse(JSON.stringify(ex)), JSON.parse(JSON.stringify(ex)));
      modes[ex.mode] = (modes[ex.mode] || 0) + 1; const ids = ex.ids || [ex.id];
      if (ex.k === 'match') { assert.ok(ids.length >= 3 && ids.length <= 6); ids.forEach((a, i) => ids.slice(i + 1).forEach(b => assert.ok(!conflicts(st.byId.get(a), st.byId.get(b)), a + b))); }
      if (difficulty === 'auto') ids.forEach(id => assert.ok(!hist.slice(-2).includes(id), 'repeat ' + id)); hist.push(...ids);
      if (difficulty === 'manual' && ex.id && level !== 'C1' && level !== 'C2') assert.equal(st.byId.get(ex.id).level, level);
      for (const id of ids) L.applyAnswer(st, st.byId.get(id), { mode: ex.mode, score: rnd() < 0.8 ? 1 : 0, kind: 'prod' }, C.cfg, st.prefs, now);
      L.finishChallenge(st, { mode: ex.mode, ms: 9000 }, C.cfg, st.prefs, now); now += 15000;
    }
    assert.equal(Object.keys(modes).length, 7, JSON.stringify(modes));
  }
});
test('activity mix is close to 60/25/15 when all buckets have material', () => {
  const st = state(), rnd = seeded(5), n = { due: 0, new: 0, mastered: 0, early: 0 };
  C.items.forEach((i, k) => { if (k % 3 === 0) return; const r = L.newRec(i.id); r.n = 5; r.rec = 5; r.prod = 4; if (k % 3 === 1) r.due = T0 - 1; else { r.due = T0 + 9 * DAY; r.m = true; r.mAt = 1; r.int = 9; } st.items.set(i.id, r); });
  st.profile.totals.challenges = 5;
  for (let k = 0; k < 1500; k++) { const ex = nextExercise(st, { mode: 'ricorda', rnd, now: T0 }); n[bucket(st.items.get(ex.id), T0)]++; }
  assert.ok(Math.abs(n.due / 1500 - 0.6) < 0.05 && Math.abs(n.new / 1500 - 0.25) < 0.05 && Math.abs(n.mastered / 1500 - 0.15) < 0.05, JSON.stringify(n));
});
test('listening is skipped without an Italian voice; review and filters work', () => {
  const st = state(), rnd = seeded(3); st.profile.totals.challenges = 1;
  for (let k = 0; k < 80; k++) assert.notEqual(nextExercise(st, { mode: 'misto', rnd, voice: false, now: T0 }).mode, 'ascolta');
  const r = L.newRec('w-la-marea'); r.n = 1; r.due = T0 - 1; st.items.set(r.id, r);
  for (let k = 0; k < 20; k++) { const ex = nextExercise(st, { mode: 'ripassa', filter: 'due', rnd, now: T0, voice: true }); assert.ok((ex.ids || [ex.id]).includes('w-la-marea')); }
  for (let k = 0; k < 16; k++) assert.ok(nextExercise(st, { mode: 'placement', step: k, rnd, now: T0, voice: true }).options);
});
test('import: JSON in chat text, CSV, duplicates, bad input', () => {
  const j = parseImport('Ecco!\n' + AI_PROMPT.slice(AI_PROMPT.indexOf('{\n  "format"'), AI_PROMPT.indexOf('\n\nRules:')) + '\nCiao');
  assert.equal(j.items.length, 4); assert.ok(j.items.every(i => i.custom));
  const d = markDuplicates(j.items, new Map(C.items.map(i => [i.id, i]))); assert.ok(d.find(x => x.item.it === 'la marea').dup); 
  const c = parseImport('it,en,level\n"il tavolo, grande","the big table",A2\nla sedia,chair,A1'); assert.equal(c.items[0].it, 'il tavolo, grande'); assert.equal(c.items[1].level, 'A1');
  assert.equal(parseImport('il gabbiano;seagull').items[0].en, 'seagull');
  assert.ok(parseImport('{"items":[{"it":"x"').error); assert.ok(parseImport('').error); assert.ok(parseImport('{"format":"daje-pack","version":9,"items":[]}').error);
  assert.equal(parseImport('[{“it”: “il faro”, “en”: “lighthouse”},]').items.length, 1);
  assert.ok(cleanItem({ it: '<img onerror=1>', en: 'x' }, { custom: true }).item);
  assert.equal(markDuplicates(parseImport('la sedia,chair\nsedia,chair').items, new Map())[1].dup !== null, true);
});
test('missed items return as the same exercise until answered unaided', () => {
  const st = state(), p = st.profile, v = item('v-mia-zia-e-venuta-a-trovarci-domenica') || C.items.find(i => i.type === 'verb'), rnd = seeded(5), sid = 9;
  const ask = (o = {}) => nextExercise(st, { mode: 'misto', rnd, now: T0, sid, ...o }), miss = { id: v.id, mode: 'verbi', k: 'choice' };
  assert.equal(L.noteRetry(p, miss, { ok: true }), null); assert.equal(L.noteRetry(p, miss, { ok: false }, 3, sid), 'queued'); L.tickRetries(p);
  for (let i = 0; i < 3; i++) { assert.ok(!ask().retry, 'too soon'); L.tickRetries(p); }
  const e = ask(); assert.ok(e.retry && e.id === v.id && e.mode === 'verbi' && e.k === 'choice');
  assert.ok(!ask({ mode: 'ricorda' }).retry, 'a single game keeps to its own kind'); assert.ok(!ask({ filter: 'cat:mare', sid: 1 }).retry);
  L.noteRetry(p, e, { ok: true, assisted: true }); assert.equal(p.retry.length, 1); L.noteRetry(p, e, { ok: false }); assert.equal(p.retry.length, 1);
  L.wakeRetries(p); assert.ok(ask().retry); assert.equal(L.noteRetry(p, e, { ok: true }), 'cleared'); assert.equal(p.retry.length, 0);
  const w = [item('w-l-ombrello'), item('w-il-treno')]; w.forEach(i => L.noteRetry(p, { id: i.id, mode: 'abbina', k: 'match', variant: 'en' }, { ok: false })); L.wakeRetries(p);
  const b = ask(); assert.ok(b.retry && w.every(i => b.ids.includes(i.id)) && b.ids.length >= 4);
  p.retry = [{ id: 'gone', mode: 'verbi', wait: 0 }]; assert.ok(!ask().retry, 'deleted items are ignored');
});
