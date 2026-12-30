// The four main screens and the vocabulary manager.
import { h, bi, say, help, btn, toast, sheet, confirmSheet, copyText, ui } from './ui.js';
import { icon, modeTile, tile, mosaicPlan, wordmark } from './art.js';
import { audio, speak, sfx, buzz, canListen } from './audio.js';
import { strip, norm } from './text.js';
import { LEVELS, MODES, SKILLS, skillLabel, mastery, dayKey, addDays, streak, rankOf, metrics } from './learn.js';
import { recommend, owed, weakTopics, FILTERS } from './schedule.js';
import { parseImport, markDuplicates, cleanItem, AI_PROMPT } from './content.js';
import { makeBackup, readBackup, replaceAll, APP_VERSION } from './store.js';
import { MODE_NAME, ruleSheet } from './play.js';

const n1 = x => x.toLocaleString('it-IT', { maximumFractionDigits: 1 });
const mins = ms => ms < 36e5 ? `${Math.round(ms / 6e4)} min` : `${Math.floor(ms / 36e5)} h ${Math.round(ms % 36e5 / 6e4)} min`;
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const row = (title, control, sub) => h('div', { class: 'row' }, h('div', { class: 'row-t' }, title, sub && help(sub, 'sm')), control);
const head = (it, en, right) => h('header', { class: 'page-head' }, h('h1', null, bi(it, en)), right);
const section = (it, en, ...kids) => h('section', { class: 'sec' }, h('h2', null, bi(it, en)), ...kids);
const getStreak = app => streak(app.st.days, dayKey(), { protect: app.st.prefs.protect, need: app.cfg.challengesPerActiveDay, every: app.cfg.protectionEveryDays });
const COLS = 8, ROWS = 4;

/* ── GIOCA ─────────────────────────────────────────── */
export function home(app) {
  const { st, cfg } = app, day = app.today(), goal = st.prefs.goal, frac = Math.min(1, day.xp / goal), sk = getStreak(app), rank = rankOf(st.profile.xp, cfg);
  const plan = mosaicPlan(dayKey(), COLS * ROWS), lit = new Set(plan.order.slice(0, day.xp ? Math.max(1, Math.floor(frac * COLS * ROWS)) : 0));
  const mosaic = h('div', { class: 'mosaic', role: 'img', 'aria-label': `Mosaico di oggi: ${Math.round(frac * 100)}%` }, plan.cells.map((c, i) => { const t = tile(c.kind, c.pal, c.rot); if (!lit.has(i)) t.classList.add('off'); return t; }));
  const again = owed(st, { voice: app.voice() }).length;
  const resume = !!st.session?.ex, rec = recommend(st, app.voice());
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(), mon = (d.getDay() + 6) % 7, k = addDays(dayKey(), i - mon), done = (st.days.get(k)?.done || 0) >= cfg.challengesPerActiveDay; return h('li', { class: (done ? 'on ' : sk.saved.includes(k) ? 'saved ' : '') + (k === dayKey() ? 'now' : ''), 'aria-label': `${k}: ${done ? 'fatto' : '–'}` }, h('i'), 'LMMGVSD'[i]); });
  const done = Object.values(st.profile.modes).length;
  const backup = st.profile.totals.challenges - st.profile.backupAt >= 150 && Date.now() - st.profile.lastBackup > 7 * 864e5;
  const avg = SKILLS.reduce((a, s) => a + st.profile.skills[s].e, 0) / SKILLS.length;
  const more = st.prefs.lang === 'assist' && avg >= 3.1 && st.profile.langHint < 1 && st.profile.totals.challenges > 120;
  return h('div', { class: 'home' },
    h('header', { class: 'home-head' }, h('h1', null, wordmark()), h('button', { type: 'button', class: 'rank', onclick: () => app.go('progressi') }, h('b', null, rank.name), h('small', null, `${st.profile.xp.toLocaleString('it-IT')} XP`))),
    h('section', { class: 'hero' }, mosaic, h('div', { class: 'hero-row' }, h('div', { class: 'today' }, h('b', null, day.xp.toLocaleString('it-IT')), h('span', null, ` / ${goal.toLocaleString('it-IT')} XP`)), h('div', { class: 'tagline' }, bi(day.goal ? 'Mosaico completo. Bellissimo!' : 'Il mosaico di oggi', day.goal ? 'Today’s mosaic is complete' : 'Your daily goal, tile by tile'))),
      h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': goal, 'aria-valuenow': Math.min(day.xp, goal), 'aria-label': 'Obiettivo di oggi' }, h('i', { style: { transform: `scaleX(${frac})` } }))),
    h('button', { type: 'button', class: 'giochiamo', onclick: () => resume ? app.play({ resume: true }) : app.play({ mode: 'misto' }) }, h('span', { lang: 'it' }, 'GIOCHIAMO!'), ui.lang === 'assist' && h('small', null, resume ? 'Pick up where you left off' : 'Play now')),
    again > 0 && h('button', { type: 'button', class: 'tip', onclick: () => app.play({ mode: 'misto' }) }, modeTile('ripassa'), bi(`Da riprovare: ${again}`, again === 1 ? 'One answer to get right' : `${again} answers to get right`), icon('next')),
    !again && resume && st.session.mode !== 'misto' && btn(say('Nuova partita mista', 'New mixed game'), () => app.play({ mode: 'misto' }), { cls: 'text center' }),
    st.prefs.streakOn && h('div', { class: 'week' }, h('div', { class: 'streak' }, icon('sun'), h('b', null, String(sk.n)), bi(sk.n === 1 ? 'giorno' : 'giorni', sk.n === 1 ? 'day' : 'days in a row')), h('ol', null, week)),
    rec.mode && h('button', { type: 'button', class: 'tip', onclick: () => app.play({ mode: rec.mode, filter: rec.filter }) }, modeTile(rec.mode), h('span', { class: 'bi' }, h('span', null, `Consigliato: ${rec.it || MODE_NAME[rec.mode][0]}`), ui.lang === 'assist' && h('small', null, rec.en || 'Your best chance to improve right now')), icon('next')),
    backup && h('button', { type: 'button', class: 'tip', onclick: () => backupSheet(app) }, tile('steps', 3), bi('Salva una copia dei progressi', 'Time for a backup'), icon('next')),
    more && h('div', { class: 'tip still' }, tile('leaf', 2), bi('Più italiano?', 'Try the menus with English only on tap'), btn('Proviamo', () => { st.prefs.lang = 'optional'; st.profile.langHint = 1; app.prefs(); app.save([]); app.render(); }, { cls: 'ghost sm' }), h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'No', onclick: () => { st.profile.langHint = 1; app.save([]); app.render(); } }, icon('close'))),
    h('nav', { class: 'modes', 'aria-label': 'Giochi' }, [...MODES, 'ripassa'].map(m => h('button', { type: 'button', class: 'mode', onclick: () => m === 'ascolta' && app.voice() === false ? noVoice(app) : app.play({ mode: m }) }, modeTile(m), bi(...MODE_NAME[m])))),
    !st.profile.placement && done < 40 && h('button', { type: 'button', class: 'tip quiet', onclick: () => placementSheet(app) }, modeTile('placement'), bi('Trova il tuo punto di partenza', 'Optional 3-minute placement'), icon('next')));
}
function noVoice(app) {
  const s = sheet(bi('Nessuna voce italiana', 'No Italian voice found'), [help('ASCOLTA uses the Italian voice built into your device, and this browser doesn’t offer one.'), help('On iPhone: Settings → Accessibility → Spoken Content → Voices → Italian. On a Mac: System Settings → Accessibility → Spoken Content → System Voice. Then reopen DAJÉ!'), btn(say('Gioca Ricorda', 'Play Recall instead'), () => { s.close(); app.play({ mode: 'ricorda' }); }, { cls: 'primary big' })]);
}
function placementSheet(app) {
  const s = sheet(bi('Punto di partenza', 'Placement'), [help('16 quick questions across reading, grammar, verbs and listening. The questions get harder or easier as you answer. You can leave at any time, and you can always change the difficulty yourself.'), btn(say('Cominciamo', 'Start'), () => { s.close(); app.play({ mode: 'placement' }); }, { cls: 'primary big' })]);
}

/* ── RIPASSA ───────────────────────────────────────── */
export function review(app) {
  const { st } = app, now = Date.now(), count = f => { let n = 0; for (const i of st.byId.values()) if (FILTERS[f](i, st.items.get(i.id), st, now)) n++; return n; };
  const due = count('due'), upcoming = [1, 2, 3, 7].map(d => { let n = 0; for (const [id, r] of st.items) if (st.byId.has(id) && r.n && r.due > now && r.due <= now + d * 864e5) n++; return [d, n]; });
  const card = (f, art, it, en, blank) => { const n = count(f); return h('button', { type: 'button', class: 'stackcard', disabled: !n, onclick: () => app.play({ mode: 'ripassa', filter: f }) }, art, bi(it, n ? en : blank), h('b', null, String(n))); };
  const wk = weakTopics(st), studied = [...st.items.values()].some(r => r.n);
  return h('div', null, head('Ripassa', 'Review'),
    h('section', { class: 'due' }, h('div', { class: 'big-n' }, String(due)), h('div', null, bi(due === 1 ? 'da ripassare adesso' : 'da ripassare adesso', due ? 'ready for review' : studied ? 'Nothing is due. You can still practise.' : 'Play a little first, then come back')), btn(say('Ripassiamo', 'Review now'), () => app.play({ mode: 'ripassa', filter: 'due' }), { cls: 'primary big', disabled: !studied })),
    h('div', { class: 'cards' },
      card('errors', tile('split', 1), 'I tuoi errori', 'What you’ve missed', 'No mistakes waiting'), card('grammar', tile('steps', 0), 'Punti deboli', 'Grammar to strengthen', 'No weak areas found yet'),
      card('personal', tile('leaf', 2), 'Il tuo vocabolario', 'Your own words', 'Add words below'), card('expressions', tile('sun', 5), 'Espressioni', 'Expressions you’ve met', 'None met yet'), card('mastered', tile('petals', 0), 'Già imparate', 'Mastered, keep them fresh', 'Nothing mastered yet')),
    h('div', { class: 'row-btns' }, btn(say('Aggiungi parole', 'Add or import'), () => vocabSheet(app), { cls: 'ghost', ico: 'plus' })),
    wk.length > 0 && section('Regole da rivedere', 'Rules worth another look', h('div', { class: 'cards' }, wk.slice(0, 4).filter(t => app.topics[t]).map(t => h('button', { type: 'button', class: 'stackcard', onclick: () => { const s = ruleSheet(app.topics[t]); s.el.querySelector('.sheet-body').append(btn(say('Pratica', 'Practise this'), () => { s.close(); t === 'verbi' ? app.play({ mode: 'verbi' }) : app.play({ mode: 'ripassa', filter: 'topic:' + t }); }, { cls: 'primary big' })); } }, icon('bulb'), bi(app.topics[t].it, app.topics[t].short), icon('next'))))),
    studied && section('In arrivo', 'Coming up', h('dl', { class: 'facts' }, upcoming.map(([d, n]) => h('div', null, h('dt', null, bi(d === 1 ? 'Entro domani' : `Entro ${d} giorni`, d === 1 ? 'within a day' : `within ${d} days`)), h('dd', null, String(n)))))),
    section('Tutte le regole', 'Grammar guide', h('div', { class: 'pills' }, Object.values(app.topics).map(t => h('button', { type: 'button', class: 'pill', lang: 'it', onclick: () => ruleSheet(t) }, t.it)))));
}

/* ── PROGRESSI ─────────────────────────────────────── */
const SKILL_NAME = { vocab: ['Riconoscere parole', 'Vocabulary recognition'], recall: ['Ricordare parole', 'Active recall'], reading: ['Lettura', 'Reading'], listening: ['Ascolto', 'Listening'], grammar: ['Grammatica', 'Grammar'], verbs: ['Verbi', 'Verb conjugation'], construction: ['Costruire frasi', 'Sentence construction'], speaking: ['Parlare', 'Speaking (self-rated)'], idioms: ['Espressioni', 'Idiomatic expressions'] };
export function progress(app) {
  const { st, cfg } = app, p = st.profile, T = p.totals, day = app.today(), sk = getStreak(app), rank = rankOf(p.xp, cfg), M = metrics(st), t0 = dayKey();
  let words = 0, seen = 0; for (const [id, r] of st.items) { const i = st.byId.get(id); if (!i || !r.n) continue; seen++; if (r.mAt && i.type === 'word') words++; }
  const pct = (c, w) => c + w ? Math.round(c / (c + w) * 100) : null, rec = pct(T.recC, T.recW), prod = pct(T.prodC, T.prodW);
  const tested = SKILLS.filter(s => p.skills[s].n >= 5).sort((a, b) => p.skills[b].e - p.skills[a].e);
  const last = n => Array.from({ length: n }, (_, i) => { const k = addDays(t0, i - n + 1); return { k, d: st.days.get(k) }; });
  const w7 = last(7), max = Math.max(st.prefs.goal, ...w7.map(x => x.d?.xp || 0));
  const stat = (v, it, en) => h('div', { class: 'stat' }, h('b', null, v), bi(it, en));
  const compare = (v, n, it, en, cls) => h('div', { class: 'cmp ' + cls }, h('div', { class: 'cmp-h' }, bi(it, en), h('b', null, v == null ? '–' : v + '%')), h('div', { class: 'bar' }, h('i', { style: { transform: `scaleX(${(v || 0) / 100})` } })), h('small', null, `${n} ${say('risposte', 'answers')}`));
  const recent = (() => { let a = 0, b = 0, c = 0, d = 0; last(28).forEach(({ d: x }, i) => { if (!x) return; if (i < 14) { a += x.prodC; b += x.prodW; } else { c += x.prodC; d += x.prodW; } }); return a + b >= 15 && c + d >= 15 ? Math.round(c / (c + d) * 100) - Math.round(a / (a + b) * 100) : null; })();
  const group = (list, key) => list.map(g => { const its = [...st.byId.values()].filter(i => key(i) === g.id); let s = 0, m = 0; for (const i of its) { const r = st.items.get(i.id); if (r?.n) { s++; if (r.mAt) m++; } } return { ...g, n: its.length, s, m }; }).filter(g => g.n);
  const cov = g => h('div', { class: 'cov' }, h('div', { class: 'cov-t' }, bi(g.it, g.en), h('small', null, `${g.s}/${g.n}`)), h('div', { class: 'bar two' }, h('i', { style: { transform: `scaleX(${g.s / g.n})` } }), h('i', { class: 'm', style: { transform: `scaleX(${g.m / g.n})` } })));
  const cats = group([...app.categories, ...[...new Set([...st.custom.values()].map(i => i.cat))].filter(c => !app.categories.some(x => x.id === c)).map(c => ({ id: c, it: c, en: 'personal' }))], i => i.cat).sort((a, b) => b.s / b.n - a.s / a.n);
  return h('div', null, head('Progressi', 'Progress'),
    h('section', { class: 'rankcard' }, tile('petals', rank.i % 3, 0), h('div', null, h('b', null, rank.name), h('div', { class: 'bar' }, h('i', { style: { transform: `scaleX(${rank.p})` } })), h('small', null, rank.next ? `${rank.toNext.toLocaleString('it-IT')} XP → ${rank.next}` : 'Il massimo!'), ui.lang === 'assist' && h('small', { class: 'dim' }, 'Player rank. It rewards playing and is separate from your Italian level.'))),
    h('div', { class: 'stats' }, stat(mins(day.ms), 'oggi', 'today'), stat(mins(T.ms), 'in totale', 'all time'), stat(String(words), 'parole imparate', 'words mastered'), stat(String(M.masteredExpressions), 'espressioni imparate', 'expressions mastered'), stat(String(seen), 'incontrate', 'items met'), stat(pct(T.correct, T.wrong) == null ? '–' : pct(T.correct, T.wrong) + '%', 'precisione', 'accuracy'), st.prefs.streakOn && stat(String(sk.n), 'giorni di fila', 'day streak'), st.prefs.streakOn && stat(String(p.longest), 'serie più lunga', 'longest streak')),
    section('Riconoscere o produrre', 'Recognizing vs. producing', compare(rec, T.recC + T.recW, 'Riconosci', 'With options, tiles or audio', 'rec'), compare(prod, T.prodC + T.prodW, 'Produci', 'From memory: typed or spoken', 'prod'),
      help(prod == null ? 'Producing is what conversation needs. RICORDA and PARLA fill this bar.' : recent == null ? 'Producing from memory is the best sign that you can use Italian in conversation. Spoken answers are self-rated.' : recent > 2 ? `Your recall is up ${recent} points compared with the previous two weeks. That is real conversational progress.` : recent < -2 ? `Your recall is down ${-recent} points compared with the previous two weeks. This is normal when harder material comes in.` : 'Your recall is steady compared with the previous two weeks.')),
    section('Livello per abilità', 'Estimated level by skill', h('div', { class: 'skills' }, SKILLS.map(s => { const x = p.skills[s]; return h('div', { class: 'skill' + (x.n < 5 ? ' est' : '') }, bi(...SKILL_NAME[s]), h('div', { class: 'scale', role: 'img', 'aria-label': `${SKILL_NAME[s][1]}: ${skillLabel(x.e)}` }, LEVELS.map((_, i) => h('i', null, h('u', { style: { transform: `scaleX(${Math.min(1, Math.max(0, x.e + .5 - (i + 1)))})` } })))), h('b', null, skillLabel(x.e))); })),
      help(tested.length >= 3 ? `Strongest: ${SKILL_NAME[tested[0]][1].toLowerCase()}. Needs the most reinforcement: ${SKILL_NAME[tested.at(-1)][1].toLowerCase()}.` : 'Faded bars are starting guesses. They firm up after a few answers in each skill.'), help('These estimates choose your material. They are not a CEFR certificate or a fluency test.', 'sm')),
    section('Questa settimana', 'Last 7 days', h('div', { class: 'week-bars', role: 'img', 'aria-label': w7.map(x => `${x.k}: ${x.d?.xp || 0} XP`).join(', ') }, w7.map(x => h('div', { class: x.k === t0 ? 'now' : '' }, h('small', null, x.d?.xp ? String(x.d.xp) : ''), h('div', { class: 'col' + (x.d?.goal ? ' hit' : '') }, h('i', { style: { height: Math.max(x.d?.xp ? 4 : 0, (x.d?.xp || 0) / max * 100) + '%' } })), h('span', null, 'DLMMGVS'[new Date(x.k + 'T12:00').getDay()]))))),
    section('Ultimi 35 giorni', 'Last 5 weeks', h('div', { class: 'month', role: 'img', 'aria-label': `${last(35).filter(x => x.d?.done).length} giorni attivi` }, last(35).map(x => h('i', { class: 'l' + (!x.d?.done ? 0 : x.d.goal ? 3 : x.d.done >= cfg.challengesPerActiveDay ? 2 : 1), title: `${x.k}: ${x.d?.xp || 0} XP` }))), h('div', { class: 'key' }, [['l1', 'qualche sfida', 'a little'], ['l2', 'giorno attivo', 'active day'], ['l3', 'obiettivo', 'goal reached']].map(([c, a, b]) => h('span', null, h('i', { class: c }), say(a, b))))),
    section('Contenuti per livello', 'Content by level', group(LEVELS.map(l => ({ id: l, it: l, en: { A1: 'Principiante', A2: 'Elementare', B1: 'Intermedio', B2: 'Intermedio avanzato', C1: 'Avanzato', C2: 'Padronanza' }[l] })), i => i.level).map(cov), help('Light: met. Dark: mastered. B2 is an introduction, and C1 and C2 are only a small taste for now. No level here is a complete course.', 'sm')),
    section('Per argomento', 'By topic', h('details', { class: 'more' }, h('summary', null, say('Mostra tutti gli argomenti', 'Show all topics')), cats.map(cov))),
    section('Record', 'Personal bests', h('dl', { class: 'facts' }, [['Combo più lunga', 'longest combo', String(p.bests.combo)], ['XP in un giorno', 'XP in one day', p.bests.dayXp.toLocaleString('it-IT')], ['Sfide in un giorno', 'challenges in one day', String(p.bests.dayDone)], ['Tavola perfetta più veloce', 'fastest perfect board', p.bests.boardMs ? n1(p.bests.boardMs / 1000) + ' s' : '–']].map(([a, b, v]) => h('div', null, h('dt', null, bi(a, b)), h('dd', null, v))))),
    section('Traguardi', 'Achievements', h('div', { class: 'badges' }, cfg.achievements.filter(a => a.metric !== 'streak' || st.prefs.streakOn).map(a => { const got = !!p.achievements[a.id], v = Math.min(1, M[a.metric] / a.at); return h('button', { type: 'button', class: 'badge' + (got ? ' got' : ''), 'aria-label': `${a.it}: ${a.en}${got ? ', ottenuto' : ''}`, onclick: () => toast(`${a.it} · ${a.en}${got ? ' ✓' : ` (${n1(Math.min(a.at, M[a.metric]))}/${a.at})`}`) }, h('span', { class: 'medal', style: { '--p': v * 360 + 'deg' } }, icon(a.icon), h('em', null, a.at >= 1000 ? a.at / 1000 + 'k' : String(a.at))), h('small', { lang: 'it' }, a.it)); }))));
}

/* ── IMPOSTAZIONI ──────────────────────────────────── */
const seg = (opts, val, on, label) => h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label }, opts.map(([v, t]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === val), onclick: () => on(v) }, t)));
const toggle = (val, on, label) => h('button', { type: 'button', class: 'toggle', role: 'switch', 'aria-checked': String(!!val), 'aria-label': label, onclick: e => { const v = e.currentTarget.getAttribute('aria-checked') !== 'true'; e.currentTarget.setAttribute('aria-checked', String(v)); on(v); } }, h('i'));
export function settings(app) {
  const { st, cfg } = app, P = st.prefs, set = (k, v, draw = true) => { P[k] = v; app.prefs(); if (draw) app.render(); };
  const sw = (k, it, en, sub) => row(bi(it, en), toggle(P[k], v => { set(k, v, false); if (k === 'sfx' && v) sfx.good(3); if (k === 'haptics' && v) buzz('good'); if (k === 'streakOn') app.render(); }, it), sub);
  const lvSel = (val, on, label, none) => h('select', { 'aria-label': label, onchange: e => on(e.target.value) }, none && h('option', { value: '', selected: !val }, none), LEVELS.map(l => h('option', { value: l, selected: l === val }, l)));
  const DIFF = { auto: 'Each skill adapts on its own, using accuracy over time, repeated mistakes and unaided recall. Speed is not used.', manual: 'You choose the level. Items come from exactly that level when it has material, otherwise from the nearest one.', challenge: 'About one level above your estimate. Misses on harder material don’t lower your estimates.' };
  return h('div', null, head('Impostazioni', 'Settings'),
    section('Difficoltà', 'Difficulty', seg([['auto', 'Automatico'], ['manual', 'Manuale'], ['challenge', 'Sfida']], P.difficulty, v => set('difficulty', v), 'Difficoltà'), help(DIFF[P.difficulty]),
      P.difficulty === 'manual' && [row(bi('Livello', 'Level for everything'), lvSel(P.level, v => set('level', v), 'Livello')), h('details', { class: 'more', open: Object.keys(P.modeLevels).length > 0 }, h('summary', null, say('Livello per gioco', 'Level by game')), MODES.map(m => row(bi(...MODE_NAME[m]), lvSel(P.modeLevels[m], v => { const x = { ...P.modeLevels }; v ? x[m] = v : delete x[m]; set('modeLevels', x, false); }, MODE_NAME[m][0], `Come sopra`))))],
      row(bi('Test iniziale', 'Placement'), btn(st.profile.placement ? 'Rifai' : 'Inizia', () => placementSheet(app), { cls: 'ghost sm' }))),
    section('Giochi in Misto', 'Games in mixed play', help('How often each game appears when you tap GIOCHIAMO!', 'sm'), MODES.map(m => row(bi(...MODE_NAME[m]), seg([[0, 'Mai'], [1, 'Normale'], [2.5, 'Spesso']], P.modes[m], v => { if (v === 0 && MODES.filter(x => P.modes[x] > 0).length <= 1 && P.modes[m] > 0) return toast(say('Lascia almeno un gioco', 'Keep at least one game')); set('modes', { ...P.modes, [m]: v }); }, MODE_NAME[m][0])))),
    section('Obiettivo e serie', 'Goal and streak', row(bi('XP al giorno', 'Daily XP goal'), h('input', { type: 'number', inputmode: 'numeric', min: 20, max: 5000, step: 10, value: String(P.goal), 'aria-label': 'XP al giorno', onchange: e => { const v = Math.min(5000, Math.max(20, Math.round(+e.target.value) || cfg.dailyGoal)); set('goal', v); } })), h('div', { class: 'pills' }, cfg.goalChoices.map(g => h('button', { type: 'button', class: 'pill' + (P.goal === g ? ' on' : ''), onclick: () => set('goal', g) }, String(g)))),
      sw('streakOn', 'Mostra la serie', 'Show daily streak'), P.streakOn && sw('protect', 'Giorno di protezione', 'Streak protection', 'One missed day a week won’t break your streak. It is automatic and free.')),
    section('Voce e audio', 'Voice and sound', h('div', { class: 'row col-row' }, bi('Velocità della voce', 'Speaking speed'), h('div', { class: 'range' }, h('input', { type: 'range', min: .6, max: 1.2, step: .05, value: String(P.rate), 'aria-label': 'Velocità', onchange: e => { audio.prefs.rate = +e.target.value; set('rate', +e.target.value, false); speak('Ciao! Parlo così, va bene?'); } }), h('small', null, audio.voice ? audio.voice.name : app.voice() === false ? 'No Italian voice on this device' : 'System voice'))),
      sw('autoplay', 'Leggi ad alta voce', 'Read answers aloud'), sw('sfx', 'Suoni', 'Sound effects'), sw('haptics', 'Vibrazione', 'Haptics, where supported'), canListen && sw('mic', 'Riconoscimento vocale', 'Speech recognition in PARLA', 'Off by default. Your browser may send your voice to Apple or Google to transcribe it, and it needs a connection.')),
    section('Aspetto', 'Appearance', seg([['auto', 'Auto'], ['light', 'Chiaro'], ['dark', 'Scuro']], P.theme, v => set('theme', v), 'Tema'), sw('motion', 'Animazioni', 'Decorative animations'), sw('autoNext', 'Avanti da solo', 'Move on after a correct answer')),
    section('Lingua dell’app', 'App language', seg([['assist', 'Assistita'], ['optional', 'Al tocco'], ['full', 'Immersione']], P.lang, v => set('lang', v), 'Lingua'), help({ assist: 'Italian with English underneath.', optional: 'Italian only. Tap a label to see the English.', full: 'All Italian. Longer explanations stay in English, folded away until you open them.' }[P.lang])),
    section('Il tuo vocabolario', 'Your vocabulary', row(bi(plural(st.custom.size, 'elemento personale', 'elementi personali'), 'personal items'), btn(say('Gestisci', 'Manage'), () => vocabSheet(app), { cls: 'ghost sm' }))),
    section('Backup', 'Your data', help('Everything lives on this device only. Clearing Safari or app data can erase it, and devices do not sync by themselves. On iPhone, the Home Screen app and Safari also keep separate progress. Export a copy now and then, or to move between your computer and iPhone.'), h('div', { class: 'row-btns' }, btn(say('Esporta o ripristina', 'Export or restore'), () => backupSheet(app), { cls: 'ghost', ico: 'down' })), st.fallback && help('Your browser is blocking its main storage (private browsing?), so progress may not survive. Use a normal window.', 'warn')),
    h('footer', { class: 'about' }, wordmark(), h('p', { lang: 'it' }, 'Un po’ di italiano, ogni giorno.'), h('small', null, `v${APP_VERSION} · ${st.byId.size} items · no ads, accounts or tracking`)));
}

/* ── Backup and restore ────────────────────────────── */
async function saveFile(name, text, type = 'application/json') {
  const file = new File([text], name, { type });
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent))) try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return true; } } catch (e) { if (e.name === 'AbortError') return false; }
  const a = h('a', { href: URL.createObjectURL(file), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4e4); return true;
}
export function backupSheet(app) {
  const { st } = app, made = () => { st.profile.lastBackup = Date.now(); st.profile.backupAt = st.profile.totals.challenges; app.save([]); };
  const ta = h('textarea', { rows: 4, placeholder: '{ "format": "daje-backup", … }', 'aria-label': 'Backup JSON' }), msg = h('div', { role: 'alert' });
  const file = h('input', { type: 'file', accept: '.json,application/json,text/plain', hidden: true, onchange: async e => { const f = e.target.files[0]; if (f) tryRestore(await f.text()); e.target.value = ''; } });
  async function tryRestore(text) {
    const r = readBackup(text); if (r.error) return msg.replaceChildren(help(r.error, 'warn')); msg.replaceChildren();
    const when = r.data.created ? new Date(r.data.created).toLocaleString() : 'unknown date';
    if (!await confirmSheet(bi('Ripristinare?', 'Restore this backup?'), `From ${when}: ${r.data.profile.xp.toLocaleString()} XP, ${r.data.items.size} items studied, ${r.data.custom.size} personal items. It replaces what is on this device (${st.profile.xp.toLocaleString()} XP, ${st.items.size} items). You can undo this once.`, say('Ripristina', 'Restore'))) return;
    try { await replaceAll(st, r.data); await app.reload(); s.close(); toast(say('Progressi ripristinati', 'Progress restored')); } catch (e) { msg.replaceChildren(help('The restore failed and nothing was changed. ' + e.message, 'warn')); }
  }
  const s = sheet(bi('Backup', 'Export and restore'), [
    h('h3', null, bi('Esporta', 'Export')), help(st.profile.lastBackup ? `Last export: ${new Date(st.profile.lastBackup).toLocaleDateString()}.` : 'You haven’t exported a copy yet.', 'sm'),
    h('div', { class: 'row-btns' }, btn(say('Salva file', 'Save file'), async () => { if (await saveFile(`daje-backup-${dayKey()}.json`, JSON.stringify(makeBackup(st)))) { made(); toast(say('Copia creata', 'Backup created')); } }, { cls: 'primary', ico: 'down' }), btn(say('Copia testo', 'Copy as text'), async () => { if (await copyText(JSON.stringify(makeBackup(st)))) { made(); toast(say('Copiato', 'Copied')); } else toast('Copy was blocked. Use Save file.'); }, { cls: 'ghost', ico: 'copy' })),
    help('To move to another device: save the file, send it with AirDrop, Mail or iCloud Drive, then restore it there.', 'sm'),
    h('h3', null, bi('Ripristina', 'Restore')), h('div', { class: 'row-btns' }, btn(say('Scegli file', 'Choose file'), () => file.click(), { cls: 'ghost', ico: 'up' })), file, ta, btn(say('Ripristina dal testo', 'Restore from text'), () => ta.value.trim() ? tryRestore(ta.value) : ta.focus(), { cls: 'ghost' }), msg,
    st.snapshot && btn(say('Annulla l’ultimo ripristino', 'Undo last restore or reset'), async () => { const r = readBackup(st.snapshot); if (r.error) return toast(r.error); if (!await confirmSheet(bi('Tornare indietro?', 'Go back?'), `This brings back your previous progress: ${r.data.profile.xp.toLocaleString()} XP.`, say('Torna indietro', 'Go back'))) return; await replaceAll(st, r.data); await app.reload(); s.close(); toast(say('Fatto', 'Done')); }, { cls: 'ghost', ico: 'undo' }),
    h('h3', null, bi('Ricomincia', 'Start over')), btn(say('Azzera i progressi', 'Reset progress'), async () => { if (!await confirmSheet(bi('Azzerare tutto?', 'Reset all progress?'), 'XP, history and achievements go back to zero. Your personal vocabulary and settings stay. You can undo this once from this same screen.', say('Azzera', 'Reset'), { danger: true })) return; const empty = readBackup({ format: 'daje-backup', version: 1, data: { items: [], days: [], profile: {}, prefs: st.prefs, custom: [...st.custom.values()] } }).data; await replaceAll(st, empty); await app.reload(); s.close(); }, { cls: 'text danger-t' })]);
}

/* ── Personal vocabulary ───────────────────────────── */
export function vocabSheet(app, start = 'import') {
  const { st } = app, body = h('div'), tabs = h('div'); let tab = st.custom.size && start !== 'import' ? 'list' : start;
  const draw = () => { tabs.replaceChildren(seg([['import', 'Importa'], ['add', 'Aggiungi'], ['list', `Elenco (${st.custom.size})`]], tab, v => { tab = v; draw(); }, 'Vocabolario')); body.replaceChildren(...[TAB[tab]()].flat(3).filter(Boolean)); };
  const catList = () => h('datalist', { id: 'cats' }, [...app.categories.map(c => c.id), ...new Set([...st.custom.values()].map(i => i.cat))].filter((x, i, a) => a.indexOf(x) === i).map(c => h('option', { value: c })));
  async function store(items) { for (const i of items) st.custom.set(i.id, i); await app.save(items.map(i => ['custom', i.id, i])); app.index(); }
  function form(item, onsave, oncancel) {
    const F = [['it', 'Italiano', 'Italian', 'la marea'], ['en', 'Inglese', 'English', 'tide'], ['ex', 'Esempio', 'Example sentence (optional)', 'Con l’alta {marea} le onde cambiano.'], ['exEn', 'Traduzione dell’esempio', 'Example in English (optional)', ''], ['accept', 'Altre risposte giuste', 'Other correct answers, separated by ;', ''], ['note', 'Nota', 'Note (optional)', '']], inp = {}, err = h('div', { role: 'alert' });
    const lv = h('select', null, LEVELS.map(l => h('option', { value: l, selected: l === (item?.level || 'B1') }, l)));
    const ty = h('select', null, [['', 'Auto'], ['word', 'Parola'], ['expression', 'Espressione'], ['sentence', 'Frase'], ['grammar', 'Grammatica {…}'], ['verb', 'Verbo {…}']].map(([v, t]) => h('option', { value: v, selected: v === (item?.type || '') }, t)));
    const cat = h('input', { type: 'text', list: 'cats', value: item?.cat || '', placeholder: 'mare', autocapitalize: 'off' });
    return h('form', { class: 'form', onsubmit: async e => {
      e.preventDefault(); const raw = { ...item }; for (const [k] of F) raw[k] = inp[k].value; raw.level = lv.value; raw.cat = cat.value; raw.enAlt = item?.enAlt; if (ty.value) raw.type = ty.value; else delete raw.type;
      if ((ty.value === 'grammar' || ty.value === 'verb') && !/\{[^}]+\}/.test(raw.it)) return err.replaceChildren(help('Put {braces} around the answer in the Italian sentence, e.g. Ieri {sono} andato.', 'warn'));
      const c = cleanItem(raw, { custom: true }); if (c.error) return err.replaceChildren(help(c.error, 'warn'));
      if (item) c.item.id = item.id; const others = new Map([...st.byId].filter(([id]) => id !== item?.id)), [d] = markDuplicates([c.item], others);
      if (d.dup) return err.replaceChildren(help(`“${strip(st.byId.get(d.dup).it)}” is already in ${st.byId.get(d.dup).custom ? 'your vocabulary' : 'the app'}.`, 'warn'));
      await onsave(c.item); } },
      F.map(([k, a, b, ph]) => { inp[k] = h('input', { type: 'text', value: Array.isArray(item?.[k]) ? item[k].join('; ') : item?.[k] || '', placeholder: ph, autocapitalize: 'off', required: k === 'it' || k === 'en' }); return h('label', null, bi(a, b), inp[k]); }),
      h('div', { class: 'two' }, h('label', null, bi('Livello', 'Level'), lv), h('label', null, bi('Tipo', 'Type'), ty)),
      h('label', null, bi('Categoria', 'Category: pick one or invent your own'), cat), catList(), err,
      h('div', { class: 'row-btns' }, oncancel && btn(say('Annulla', 'Cancel'), oncancel, { cls: 'ghost' }), h('button', { type: 'submit', class: 'btn primary' }, say('Salva', 'Save'))));
  }
  const TAB = {
    import() {
      const ta = h('textarea', { rows: 6, placeholder: 'Incolla qui il pacchetto · Paste the pack here', 'aria-label': 'Pacchetto', autocapitalize: 'off', spellcheck: 'false' }), out = h('div', { 'aria-live': 'polite' });
      const file = h('input', { type: 'file', accept: '.json,.csv,.txt,.tsv,application/json,text/csv,text/plain', hidden: true, onchange: async e => { const f = e.target.files[0]; if (!f) return; if (f.size > 5e6) return out.replaceChildren(help('That file is larger than 5 MB.', 'warn')); ta.value = await f.text(); preview(); e.target.value = ''; } });
      function preview() {
        const r = parseImport(ta.value); if (r.error) return out.replaceChildren(help(r.error, 'warn'), r.problems?.length && h('ul', { class: 'probs' }, r.problems.slice(0, 8).map(p => h('li', null, p))) || '');
        const list = markDuplicates(r.items, st.byId).map(x => ({ ...x, use: !x.dup })), fresh = () => list.filter(x => x.use && !x.dup), dups = list.filter(x => x.dup), known = [...new Set(dups.map(d => d.dup))].filter(id => st.byId.has(id));
        const go = btn('', async () => {
          const add = fresh().map(x => x.item), again = known.map(id => { const q = st.items.get(id); if (q?.n) { q.due = Date.now(); return ['items', id, q]; } }).filter(Boolean);
          await store(add); if (again.length) await app.save(again);
          s.close(); app.render(); toast(`${plural(add.length, 'elemento aggiunto', 'elementi aggiunti')}`, { action: add.length ? 'Gioca subito' : null, onaction: () => app.play({ mode: 'ripassa', filter: 'personal' }), ms: 6000 });
        }, { cls: 'primary big' });
        const label = () => { const n = fresh().length; go.replaceChildren(n ? say(`Aggiungi ${n}`, `Add ${n}`) : say('Niente di nuovo', 'Nothing new')); go.disabled = !n && !known.some(id => st.items.get(id)?.n); if (!n && !go.disabled) go.replaceChildren(say('Ripassali', 'Bring back for review')); };
        const rows = list.map(x => { const li = h('li', { class: x.dup ? 'dup' : '' }); const paint = () => li.replaceChildren(
          x.dup ? h('span', { class: 'chip soft' }, 'già presente') : h('input', { type: 'checkbox', checked: x.use, 'aria-label': 'Includi ' + strip(x.item.it), onchange: e => { x.use = e.target.checked; label(); } }),
          h('div', null, h('b', { lang: 'it' }, strip(x.item.it)), h('span', null, x.item.en), h('small', null, [x.item.level, x.item.cat, { word: 'parola', expression: 'espressione', sentence: 'frase', grammar: 'grammatica', verb: 'verbo', prompt: 'situazione' }[x.item.type]].join(' · '))),
          !x.dup && h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Modifica ' + strip(x.item.it), onclick: () => li.replaceChildren(form(x.item, i => { x.item = { ...i, id: i.id }; paint(); }, paint)) }, icon('edit'))); paint(); return li; });
        label(); out.replaceChildren(h('h3', null, r.name), help(`${fresh().length} new${dups.length ? `, ${dups.length} already in the app (${known.length ? 'they come back for review if you have met them' : 'skipped'})` : ''}${r.problems.length ? `, ${r.problems.length} unusable` : ''}.`, 'sm'), r.problems.length ? h('ul', { class: 'probs' }, r.problems.slice(0, 8).map(p => h('li', null, p))) : '', h('ul', { class: 'preview' }, rows), go);
        out.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }
      const pr = h('textarea', { rows: 6, readonly: true, class: 'mono', 'aria-label': 'AI prompt' }); pr.value = AI_PROMPT;
      return [h('ol', { class: 'steps' }, h('li', null, 'Practise Italian with any AI assistant.'), h('li', null, 'Copy this request and send it in the same chat.', h('div', { class: 'row-btns' }, btn(say('Copia il prompt', 'Copy AI prompt'), async () => toast(await copyText(AI_PROMPT) ? say('Prompt copiato', 'Prompt copied') : 'Copy was blocked. Open “Read the prompt” and copy it by hand.'), { cls: 'primary', ico: 'copy' })), h('details', { class: 'more' }, h('summary', null, 'Read the prompt'), pr)), h('li', null, 'Paste its reply here. CSV works too: ', h('code', null, 'it,en,level'), '.')), ta, h('div', { class: 'row-btns' }, btn(say('File', 'JSON or CSV'), () => file.click(), { cls: 'ghost', ico: 'up' }), btn(say('Anteprima', 'Preview'), preview, { cls: 'primary' })), file, out];
    },
    add: () => form(null, async i => { await store([i]); toast(say('Aggiunto', 'Added')); draw(); }),
    list() {
      if (!st.custom.size) return [h('div', { class: 'blank sm' }, tile('leaf', 2), help('Nothing here yet. Import a pack or add your first word.'))];
      const ul = h('ul', { class: 'preview' }), q = h('input', { type: 'search', placeholder: 'Cerca · Search', 'aria-label': 'Cerca', oninput: () => fill() });
      const fill = () => { const k = norm(q.value), all = [...st.custom.values()].filter(i => !k || norm(i.it + ' ' + i.en + ' ' + i.cat).includes(k)).sort((a, b) => a.it.localeCompare(b.it, 'it')); ul.replaceChildren(...all.slice(0, 300).map(i => { const r = st.items.get(i.id), li = h('li'); const paint = () => li.replaceChildren(h('div', null, h('b', { lang: 'it' }, strip(i.it)), h('span', null, i.en), h('small', null, `${i.level} · ${i.cat} · ${mastery(r)}%`)), h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Modifica ' + strip(i.it), onclick: () => li.replaceChildren(form(i, async x => { await store([x]); draw(); }, paint)) }, icon('edit')), h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Elimina ' + strip(i.it), onclick: async () => { const old = st.items.get(i.id); st.custom.delete(i.id); st.items.delete(i.id); await app.save([['custom', i.id], ['items', i.id]]); app.index(); draw(); toast(say('Eliminato', 'Deleted'), { action: 'Annulla', ms: 5000, onaction: async () => { if (old) { st.items.set(i.id, old); await app.save([['items', i.id, old]]); } await store([i]); if (s.el.isConnected) draw(); else app.render(); } }); } }, icon('trash'))); paint(); return li; })); };
      fill(); return [q, ul, h('div', { class: 'row-btns' }, btn(say('Esporta', 'Export pack'), () => saveFile(`daje-vocabolario-${dayKey()}.json`, JSON.stringify({ format: 'daje-pack', version: 1, name: 'Il mio vocabolario', items: [...st.custom.values()].map(({ id, custom, skill, ...i }) => i) }, null, 1)), { cls: 'ghost', ico: 'down' }), btn(say('Gioca con questi', 'Practise these'), () => { s.close(); app.play({ mode: 'ripassa', filter: 'personal' }); }, { cls: 'primary' }))];
    }
  };
  const s = sheet(bi('Il tuo vocabolario', 'Your vocabulary'), [tabs, body], { onclose: () => app.render() }); draw();
}
