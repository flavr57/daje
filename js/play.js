// The game table: renders one exercise at a time, grades it, saves it, moves on.
import { h, bi, say, help, btn, toast, burst, countUp, reduced, sheet, ui } from './ui.js';
import { icon, modeTile, hasIcon, tile } from './art.js';
import { audio, speak, hush, sfx, buzz, canListen, listen } from './audio.js';
import { check, answersFor, strip, norm, tokens } from './text.js';
import { applyAnswer, finishChallenge, markKnown, noteRetry, tickRetries, wakeRetries } from './learn.js';
import { nextExercise, clozeOf } from './schedule.js';

export const MODE_NAME = {
  misto: ['Misto', 'Mixed play'], abbina: ['Abbina', 'Match'], completa: ['Completa', 'Complete'], verbi: ['Verbi', 'Verbs'], ascolta: ['Ascolta', 'Listen'],
  costruisci: ['Costruisci', 'Build'], parla: ['Parla', 'Speak'], ricorda: ['Ricorda', 'Recall'], ripassa: ['Ripassa', 'Review'], placement: ['Test iniziale', 'Placement']
};
const PLACEMENT_STEPS = 16;
let app, root, stage, foot, ex, item, busy = false, timer = 0, t0 = 0, tally, cleanup = [], keys = null;

export const isPlaying = () => !!root;
export function startPlay(a, opts) {
  app = a; tally = { xp: 0, n: 0 };
  if (root) root.remove();
  const s = app.st.session;
  if (opts.resume && s?.ex) { /* carry on exactly where it stopped */ }
  else app.st.session = { mode: opts.mode || 'misto', filter: opts.filter || null, ex: null, step: 0, at: Date.now(), sid: Date.now() };
  wakeRetries(app.st.profile);   // anything still unfixed comes first
  root = h('section', { class: 'play', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'DAJÉ!' });
  stage = h('main', { class: 'stage' }); foot = h('footer', { class: 'foot' });
  root.append(header(), stage, foot); document.body.append(root); document.getElementById('app').inert = true;
  document.addEventListener('keydown', onKey); fit(); for (const t of ['resize', 'scroll']) visualViewport?.addEventListener(t, fit); root.addEventListener('focusin', fit); root.addEventListener('focusout', () => setTimeout(fit, 60));
  if (app.st.session.ex && valid(app.st.session.ex)) show(app.st.session.ex); else next();
}
const valid = e => (e.ids || [e.id]).every(id => app.st.byId.has(id));
/** Stay inside what is really visible: iOS slides the page up under the keyboard, and little room is left above it. */
function fit() {
  const v = window.visualViewport; if (!root || !v) return;
  root.style.setProperty('--vvh', Math.round(v.height) + 'px'); root.style.top = Math.round(v.offsetTop) + 'px';
  root.classList.toggle('typing', v.height < 460 && !!document.activeElement?.matches?.('.play .type-in'));
  if (root.classList.contains('typing')) stage.scrollTop = 0; else if (!v.offsetTop && scrollY) scrollTo(0, 0); snug();
}

export function stopPlay({ silent = false } = {}) {
  if (!root) return;
  bank(); clearTimeout(timer); hush(); runCleanup();
  app.st.session && (app.st.session.at = 0); app.save([]);
  document.removeEventListener('keydown', onKey); for (const t of ['resize', 'scroll']) visualViewport?.removeEventListener(t, fit);
  root.remove(); root = null; keys = null; document.getElementById('app').inert = false; app.render();
  if (!silent && tally.n) toast(`${tally.xp ? `+${tally.xp} XP · ` : ''}${tally.n} ${tally.n === 1 ? 'sfida' : 'sfide'}`);
  dispatchEvent(new Event('daje:left'));
}
/** Called when the page is hidden: keep partial progress and time. */
export function pausePlay() { if (root && ex) { bank(); app.st.session.at = Date.now(); app.save([]); } }
export function wakePlay() { t0 = Date.now(); }
const bank = () => { if (ex && t0) { ex.ms = (ex.ms || 0) + Math.min(9e4, Date.now() - t0); t0 = Date.now(); } };
const runCleanup = () => { cleanup.forEach(f => f()); cleanup = []; };

/* ── Header ────────────────────────────────────────── */
let xpEl, barEl, comboEl;
function header() {
  const today = app.today();
  xpEl = h('b', null, String(today.xp)); barEl = h('i'); comboEl = h('div', { class: 'combo', 'aria-live': 'polite' });
  const hd = h('header', { class: 'play-top' },
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': say('Esci', 'Leave, progress is saved'), onclick: () => stopPlay() }, icon('close')),
    h('div', { class: 'goal', role: 'progressbar', 'aria-label': 'XP oggi', 'aria-valuemin': 0, 'aria-valuemax': app.st.prefs.goal }, barEl), h('div', { class: 'xp' }, xpEl, ' XP'), comboEl);
  setTimeout(() => refreshTop(today.xp), 0); return hd;
}
function refreshTop(from) {
  const d = app.today(), goal = app.st.prefs.goal, c = app.st.profile.combo; countUp(xpEl, from ?? d.xp, d.xp);
  barEl.style.transform = `scaleX(${Math.min(1, d.xp / goal)})`; barEl.parentNode.setAttribute('aria-valuenow', Math.min(d.xp, goal)); barEl.parentNode.classList.toggle('full', d.xp >= goal);
  comboEl.textContent = c > 1 ? '×' + c : ''; comboEl.classList.toggle('hot', c >= 5);
}

/* ── Flow ──────────────────────────────────────────── */
function next() {
  if (!root) return; clearTimeout(timer); const s = app.st.session;
  if (s.mode === 'placement' && s.step >= PLACEMENT_STEPS) return endPlacement();
  const e = nextExercise(app.st, { mode: s.mode, filter: s.filter, voice: app.voice(), step: s.step, sid: s.sid, short: innerHeight < 700 });
  s.ex = e; s.at = Date.now();
  if (!e) return empty();
  app.save([]); show(e);
}
function empty() {
  ex = null; stage.replaceChildren(h('div', { class: 'blank' }, modeTile('ripassa'), h('h2', null, bi('Niente da fare qui', 'Nothing to practise here yet')))); foot.replaceChildren(btn(say('Gioca misto', 'Play mixed'), () => { app.st.session = { mode: 'misto', filter: null, step: 0 }; next(); }, { cls: 'primary big' }));
}
function show(e) {
  runCleanup(); hush(); ex = e; item = e.id ? app.st.byId.get(e.id) : null; busy = false; keys = null; t0 = Date.now(); foot.className = 'foot';
  const s = app.st.session, lv = item ? item.level : null, name = MODE_NAME[e.mode];
  const tag = s.mode === 'placement' ? `${s.step + 1}/${PLACEMENT_STEPS}` : e.retry ? say('Riprova', 'Try again') : e.tag === 'new' ? ui.lang === 'assist' ? 'Nuovo · New' : 'Nuovo' : item?.custom ? 'Personale' : e.tag === 'due' ? 'Ripasso' : null;
  const meta = h('div', { class: 'meta' }, h('span', { class: 'mode-tag' }, modeTile(e.mode), name[0]), lv && h('span', { class: 'chip' }, lv), tag && h('span', { class: 'chip soft' }, tag));
  const body = h('div', { class: 'ex ex-' + e.k + (e.kind ? ' k-' + e.kind : '') }); stage.replaceChildren(meta, body); stage.scrollTop = 0; foot.replaceChildren();
  VIEW[e.k](body); snug(); if (!reduced()) body.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
}
/** A long sentence on a small phone: tighten this one exercise, a step at a time, until it all fits. */
function snug() {
  stage.classList.remove('snug1', 'snug2', 'snug3');
  if (stage.classList.contains('answered')) return;
  stage.classList.add('measuring');   // otherwise a transition reports the old size
  for (const c of ['snug1', 'snug2', 'snug3']) if (stage.scrollHeight > stage.clientHeight + 1) stage.classList.add(c);
  stage.classList.remove('measuring');
}
const extras = (...first) => {
  const s = app.st.session;
  return h('div', { class: 'extras' }, ...first, s.mode !== 'placement' && btn(bi('Lo so già', 'I know this'), known, { cls: 'text' }), btn(bi('Salta', 'Skip'), () => { if (busy) return; if (s.mode === 'placement') { grade({ score: 0, kind: 'rec' }); return; } if (ex.retry) noteRetry(app.st.profile, ex, { ok: false }, app.cfg.retryAfter, s.sid); next(); }, { cls: 'text' }));
};
function known() { if (busy) return; const r = markKnown(app.st, item.id); app.st.session.ex = null; app.save([['items', item.id, r]]); toast(say('Ne riparliamo tra due settimane', 'Back in two weeks')); next(); }

/* ── Grading ───────────────────────────────────────── */
function answer(it, res) {
  const st = app.st, before = st.profile.xp, plc = st.session.mode === 'placement';
  const ev = applyAnswer(st, it, { ...res, mode: ex.mode, placement: plc }, app.cfg, st.prefs); ev.before = before;
  if (!plc) ev.retry = noteRetry(st.profile, { ...ex, id: it.id }, { ok: ev.ok, assisted: res.assisted }, app.cfg.retryAfter, st.session.sid); return ev;
}
function close(xpBefore, extra = {}) {
  bank(); const ms = ex.ms || 0; const ev = finishChallenge(app.st, { mode: ex.mode, ms, xpBefore, ...extra }, app.cfg, app.st.prefs);
  tickRetries(app.st.profile); app.st.session.ex = null; app.st.session.step++; app.st.session.at = Date.now(); return ev;
}
const recOps = ids => ids.map(id => ['items', id, app.st.items.get(id)]);

function grade({ score, kind, assisted = false, self = false, detail, title, quiet = false }) {
  if (busy) return; busy = true; keys = null;
  const from = app.today().xp, ev = answer(item, { score, kind, assisted: assisted || !!ex.help, self }), fin = close(ev.before);
  app.save(recOps([item.id])); tally.n++; tally.xp += ev.xp + fin.xp; refreshTop(from);
  const ok = ev.ok; if (!self) { ok ? sfx.good(app.st.profile.combo) : sfx.bad(); buzz(ok ? 'good' : 'bad'); }
  root.classList.toggle('was-ok', ok); feedback({ ok, ev, fin, detail, title, self, quiet }); celebrate(fin.events);
}
const praise = () => { const c = app.st.profile.combo, P = app.cfg.praise; return P[c >= 15 ? 5 : c >= 10 ? 4 : c >= 8 ? 3 : c >= 5 ? 2 : c >= 3 ? 1 : 0] || P[0]; };
const BONUS = { combo: b => [`${b.n} di fila`, `${b.n} in a row`], sentence: () => ['Frase senza aiuto', 'No help'], difficult: () => ['Parola difficile', 'Difficult one recalled'], mastered: () => ['Imparata!', 'Mastered'], perfect: () => ['Tavola perfetta', 'Perfect board'], goal: () => ['Obiettivo raggiunto', 'Daily goal'] };
const xpLine = (ev, fin) => { const list = [...ev.bonus, ...fin.bonus]; return h('div', { class: 'xp-line' }, ev.base > 0 && h('span', { class: 'plus' }, `+${ev.base} XP`), list.map(b => h('span', { class: 'plus bonus' }, `+${b.xp} ${say(...BONUS[b.k](b))}`))); };

function feedback({ ok, ev, fin, detail, title, self, quiet }) {
  const c = clozeOf(item), full = c && (item.type === 'grammar' || item.type === 'verb' || ex.mode === 'completa') ? c.full : strip(item.it);
  const topic = app.topics[item.topic || (item.type === 'verb' ? 'verbi' : '')];
  const nx = btn(h('span', null, say('Continua', 'Next')), next, { cls: `primary big go ${ok ? 'ok' : ''}` });
  const p = h('div', { class: 'panel ' + (ok ? 'ok' : 'no'), role: 'status' },
    h('div', { class: 'panel-top' }, h('strong', null, ev.retry === 'cleared' ? 'Adesso sì!' : title || (ok ? praise() : 'Quasi!')), xpLine(ev, fin)),
    !quiet && h('div', { class: 'answer' }, audio.status !== 'missing' && h('button', { type: 'button', class: 'icon-btn', 'aria-label': say('Ascolta', 'Listen'), onclick: () => { hold(); speak(full); } }, icon('speaker')), h('div', null, h('p', { class: 'it', lang: 'it' }, full), h('p', { class: 'en' }, c && full === c.full ? c.en : item.type === 'prompt' ? '' : item.en))),
    detail && h('p', { class: 'detail' }, detail),
    ev.retry === 'queued' && h('p', { class: 'again' }, icon('review'), say('Te la richiedo tra poco', ok ? 'Next time without help' : 'You’ll get another try soon')),
    !quiet && item.note && help(item.note, 'note'),
    !quiet && (item.tense || item.register || item.region) && h('div', { class: 'tags' }, item.verb && h('span', { class: 'chip soft' }, item.verb), item.tense && h('span', { class: 'chip soft' }, item.tense), item.register && h('span', { class: 'chip soft' }, { informal: 'informale', slang: 'gergo' }[item.register] || item.register), item.region && h('span', { class: 'chip soft' }, item.region)),
    !quiet && topic && btn(say('Capire la regola', 'See the rule'), () => { hold(); ruleSheet(topic); }, { cls: 'text', ico: 'bulb' }));
  let held = false; function hold() { held = true; clearTimeout(timer); nx.classList.remove('auto'); }
  p.addEventListener('pointerdown', hold); stage.classList.add('answered'); foot.classList.add('up'); foot.replaceChildren(p, nx);
  requestAnimationFrame(() => stage.scrollTo?.({ top: stage.scrollHeight }));
  nx.focus({ preventScroll: true });
  if (app.st.prefs.autoplay && !quiet && ex.k !== 'listen' && audio.status !== 'missing' && !self) speak(full);
  if (ok && !detail && ev.retry !== 'queued' && app.st.prefs.autoNext && !fin.events.length) { const ms = item.note && !quiet ? 2600 : 1300; nx.style.setProperty('--ms', ms + 'ms'); nx.classList.add('auto'); timer = setTimeout(() => { if (!held) next(); }, ms); }
  cleanup.push(() => { stage.classList.remove('answered'); root?.classList.remove('was-ok'); });
}
export function ruleSheet(t) {
  return sheet(t.it, h('div', { class: 'rule' }, h('p', { class: 'lead' }, t.short), h('ul', null, t.points.map(x => h('li', null, x))), h('div', { class: 'examples' }, t.examples.map(x => h('p', { class: 'it' }, x)))));
}

/* ── Celebrations: brief, never blocking ───────────── */
export function celebrate(events) {
  if (!events?.length) return; const [e, ...rest] = events;
  const [art, a, b] = e.k === 'goal' ? [tile('sun', 1), 'Obiettivo di oggi raggiunto!', 'Daily goal reached. Keep playing if you like.'] : e.k === 'streak' ? [icon('sun'), `${e.n} giorni di fila!`, `${e.n} days in a row`]
    : e.k === 'rank' ? [tile('petals', 0), `Sei ${e.name}!`, 'New player rank'] : [icon(e.a.icon), e.a.it, e.a.en];
  sfx.big(); buzz('big');
  const c = h('div', { class: 'cheer cheer-' + e.k, role: 'status', onclick: () => c.remove() }, h('div', { class: 'medal' }, art), h('div', null, h('strong', { lang: 'it' }, a), ui.lang !== 'full' && h('small', null, b)));
  document.body.append(c); const r = c.getBoundingClientRect(); burst(r.left + 44, r.top + r.height / 2, e.k === 'goal' ? 18 : 26, 1.3);
  setTimeout(() => { c.classList.add('out'); setTimeout(() => { c.remove(); celebrate(rest); }, 220); }, 2300);
}

/** Append, ignoring absent optional parts. */
const put = (el, ...kids) => el.append(...kids.flat().filter(k => k != null && k !== false));

/* ── Shared pieces ─────────────────────────────────── */
const ask = (it, en) => h('p', { class: 'ask' }, bi(it, en));
function choices(list, right, onpick, { lang = 'it' } = {}) {
  const box = h('div', { class: 'choices' });
  list.forEach((o, i) => box.append(h('button', { type: 'button', class: 'choice', lang, onclick: e => pick(o, e.currentTarget) }, o)));
  function pick(o, el) {
    if (busy) return; const ok = o === right; [...box.children].forEach((b, i) => { b.disabled = true; if (list[i] === right) b.classList.add('right'); });
    if (!ok) { el.classList.add('wrong'); if (!reduced()) el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }], { duration: 240 }); }
    else { const r = el.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, 10, .7); }
    onpick(ok, o);
  }
  keys = e => { const n = +e.key; if (n >= 1 && n <= list.length) pick(list[n - 1], box.children[n - 1]); };
  return box;
}
const ACC = ['à', 'è', 'é', 'ì', 'ò', 'ù', "'"];
function typer(onsend, placeholder) {
  const inp = h('input', { type: 'text', class: 'type-in', lang: 'it', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'send', placeholder, 'aria-label': placeholder });
  const add = c => { const s = inp.selectionStart ?? inp.value.length, e = inp.selectionEnd ?? s; inp.setRangeText(c, s, e, 'end'); inp.focus(); };
  const send = () => { if (busy) return; if (!inp.value.trim()) { inp.focus(); return; } inp.disabled = true; onsend(inp.value.trim(), inp); };
  const form = h('form', { onsubmit: e => { e.preventDefault(); send(); } }, inp, h('div', { class: 'accents', 'aria-label': 'Accenti' }, ACC.map(c => h('button', { type: 'button', onpointerdown: e => e.preventDefault(), onclick: () => add(c) }, c))), h('button', { type: 'submit', class: 'btn primary big' }, say('Controlla', 'Check')));
  if (matchMedia('(hover: hover)').matches) setTimeout(() => inp.focus({ preventScroll: true }), 60);
  return { form, inp };
}
const GRADE = { accent: b => `Attenzione all'accento: ${b}`, article: b => `Occhio all'articolo: ${b}`, typo: b => `Piccola svista: ${b}` };
const GRADE_EN = { accent: 'Right, but check the accent.', article: 'Right word, wrong article.', typo: 'Right, with a small typo.' };
const gradeNote = r => GRADE[r.grade] && (ui.lang === 'full' ? GRADE[r.grade](r.best) : `${GRADE[r.grade](r.best)}. ${GRADE_EN[r.grade]}`);
const blank = (c, fill) => h('p', { class: 'sentence', lang: 'it' }, c.before, h('span', { class: 'gap' + (fill ? ' filled' : '') }, fill || '\u2003\u2003\u2003'), c.after);
const youSaid = v => v && `${say('Hai scritto', 'You wrote')}: ${v}`;

const VIEW = {
  /* ABBINA */
  match(body) {
    const st = app.st, get = id => st.byId.get(id), vis = ex.variant === 'visual', syn = ex.variant === 'syn';
    put(body, ask(syn ? 'Abbina i significati' : vis ? 'Abbina parole e immagini' : 'Abbina le coppie', syn ? 'Match expressions with their meaning' : vis ? 'Match words and pictures' : 'Match the pairs'));
    const face = (id, side) => side === 'l' ? strip(get(id).it).replace(/\.$/, '') : vis && hasIcon(get(id).visual) ? icon(get(id).visual, 'xl') : syn ? get(id).syn : get(id).en.split(' / ')[0].replace(/\.$/, '');
    let sel = null, drag = null, from = app.today().xp;
    const mk = (id, side) => { const b = h('button', { type: 'button', class: 'pair ' + side, 'data-id': id, lang: side === 'l' || syn ? 'it' : 'en', 'aria-label': vis && side === 'r' ? get(id).en : null }, face(id, side)); if (ex.done.includes(id)) b.classList.add('gone'), b.disabled = true; return b; };
    const L = h('div', { class: 'col' }, ex.left.map(id => mk(id, 'l'))), R = h('div', { class: 'col' }, ex.right.map(id => mk(id, 'r'))), grid = h('div', { class: 'board n' + ex.ids.length }, L, R); put(body, grid);
    const side = b => b.classList.contains('l') ? 'l' : 'r';
    const choose = b => { sel?.classList.remove('sel'); sel = b; b?.classList.add('sel'); if (b) { sfx.tap(); buzz(); if (side(b) === 'l' && st.prefs.autoplay) speak(get(b.dataset.id).it); } };
    const tap = b => { if (busy || b.disabled) return; if (!sel || side(sel) === side(b)) return choose(sel === b ? null : b); const a = sel; sel = null; a.classList.remove('sel'); test(a, b); };
    function test(a, b) {
      const l = side(a) === 'l' ? a : b, r = l === a ? b : a, id = l.dataset.id;
      if (id === r.dataset.id) {
        const missed = ex.missed.includes(id); ex.done.push(id); let ev = null;
        if (!missed) { ex.xp0 ??= st.profile.xp; ev = answer(get(id), { score: 1, kind: 'rec' }); if (ev.base > 0) ex.earned = 1; tally.xp += ev.xp; ex.gain = (ex.gain || 0) + ev.xp; (ex.bonus ||= []).push(...ev.bonus); }
        for (const x of [l, r]) { x.disabled = true; x.classList.add('hit'); const q = x.getBoundingClientRect(); burst(q.left + q.width / 2, q.top + q.height / 2, 8, .7); setTimeout(() => x.classList.add('gone'), reduced() ? 0 : 230); }
        sfx.good(missed ? 1 : st.profile.combo); buzz('good'); if (ev?.xp) floatXp(r, ev.xp);
        const full = ex.done.length === ex.ids.length;
        if (full) return finish(); refreshTop(from); from = app.today().xp; app.save(missed ? [] : recOps([id]));
      } else {
        if (!ex.missed.includes(id) && !ex.done.includes(id)) { ex.missed.push(id); answer(get(id), { score: 0, kind: 'rec' }); app.save(recOps([id])); }
        sfx.bad(); buzz('bad'); refreshTop(from); for (const x of [l, r]) { x.classList.add('miss'); setTimeout(() => x.classList.remove('miss'), 420); }
      }
    }
    function finish() {
      busy = true; const perfect = !ex.missed.length, fin = close(ex.xp0 ?? st.profile.xp, { perfect, eligible: !!ex.earned }); app.save(recOps(ex.ids)); tally.n++; tally.xp += fin.xp; refreshTop(from); setTimeout(() => sfx.board(), 160);
      const nx = btn(h('span', null, say('Continua', 'Next')), next, { cls: 'primary big go ok' });
      const list = ex.missed.map(id => h('li', null, h('b', { lang: 'it' }, strip(get(id).it)), ' = ' + (syn ? get(id).syn : get(id).en)));
      foot.classList.add('up'); foot.replaceChildren(h('div', { class: 'panel ok', role: 'status', onpointerdown: () => { clearTimeout(timer); nx.classList.remove('auto'); } }, h('div', { class: 'panel-top' }, h('strong', null, perfect ? 'Perfetto!' : 'Fatto!'), xpLine({ base: ex.gain ? ex.gain - (ex.bonus || []).reduce((a, b) => a + b.xp, 0) : 0, bonus: ex.bonus || [] }, fin)), list.length > 0 && h('ul', { class: 'missed' }, list), list.length > 0 && h('p', { class: 'again' }, icon('review'), say('Tornano tra poco', 'These will come back soon'))), nx);
      nx.focus({ preventScroll: true }); celebrate(fin.events);
      if (st.prefs.autoNext && !fin.events.length) { const ms = perfect ? 1200 : 3000; nx.style.setProperty('--ms', ms + 'ms'); nx.classList.add('auto'); timer = setTimeout(next, ms); }
    }
    // Tap, or press and drag one tile onto its partner.
    grid.addEventListener('pointerdown', e => { const b = e.target.closest('.pair'); if (!b || b.disabled || busy || e.button) return; drag = { b, x: e.clientX, y: e.clientY, on: false, id: e.pointerId }; });
    const mv = e => { if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.on && Math.hypot(dx, dy) > 9) { drag.on = true; drag.b.classList.add('drag'); } if (drag.on) drag.b.style.transform = `translate(${dx}px,${dy}px) scale(1.04)`; };
    const up = e => { if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; if (!d.on) return; d.b.style.transform = ''; d.b.classList.remove('drag'); d.b.style.pointerEvents = 'none'; const t = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.pair'); d.b.style.pointerEvents = ''; swallow = true; setTimeout(() => swallow = false, 50); if (e.type === 'pointerup' && t && t !== d.b && !t.disabled && side(t) !== side(d.b)) { choose(null); test(d.b, t); } };
    let swallow = false;
    grid.addEventListener('click', e => { if (swallow) return; const b = e.target.closest('.pair'); if (b) tap(b); });
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    cleanup.push(() => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); });
  },

  /* COMPLETA and VERBI */
  choice(body) {
    const c = clozeOf(item), s = blank(c);
    put(body, ask(ex.mode === 'verbi' ? 'Scegli la forma giusta' : 'Completa la frase', ex.mode === 'verbi' ? 'Choose the right verb form' : 'Complete the sentence'), item.verb && h('p', { class: 'verb-hint' }, h('span', { class: 'chip' }, item.verb)), s, c.en && h('p', { class: 'gloss' }, c.en),
      choices(ex.options, c.answer, (ok, o) => { s.replaceWith(blank(c, c.answer)); grade({ score: ok ? 1 : 0, kind: 'rec' }); }), extras());
  },
  type(body) {
    const c = clozeOf(item), s = blank(c);
    const { form, inp } = typer(v => { const r = check(v, [c.answer, ...(item.answers || [])]); s.replaceWith(blank(c, c.answer)); grade({ score: r.ok ? 1 : 0, kind: 'prod', detail: r.ok ? gradeNote(r) : youSaid(v) }); }, say('Scrivi la parola', 'Type the missing word'));
    put(body, ask('Scrivi la parola che manca', 'Type the missing word'), item.verb && h('p', { class: 'verb-hint' }, h('span', { class: 'chip' }, item.verb)), s, c.en && h('p', { class: 'gloss' }, c.en), form, extras(hintBtn(c.answer, inp)));
  },

  /* ASCOLTA */
  listen(body) {
    const c = ex.kind === 'gap' ? clozeOf(item) : null, text = c ? c.full : strip(item.it), note = h('div', { class: 'silent', hidden: true });
    const play = async slow => { big.classList.add('on'); const ok = await speak(text, { slow }); setTimeout(() => big.classList.remove('on'), 500); if (!ok && !busy) { note.hidden = false; note.replaceChildren(help(audio.status === 'missing' ? 'This device has no Italian voice, so there is nothing to hear. Show the transcript or skip.' : 'Hear nothing? Tap the speaker again, check the volume, or show the transcript.')); } };
    const big = h('button', { type: 'button', class: 'speaker', 'aria-label': say('Ascolta di nuovo', 'Play again'), onclick: () => play(false) }, icon('speaker'));
    const tr = h('button', { type: 'button', class: 'btn text', onclick: () => { ex.help = true; tr.replaceWith(h('p', { class: 'transcript', lang: 'it' }, c ? blank(c) : text)); } }, bi('Trascrizione', 'Transcript'));
    const T = { meaning: ['Che cosa significa?', 'What does it mean?'], identify: ['Che cosa hai sentito?', 'What did you hear?'], gap: ['Quale parola manca?', 'Which word is missing?'], rebuild: ['Ricostruisci la frase', 'Rebuild the sentence'], dictation: ['Scrivi quello che senti', 'Write what you hear'] }[ex.kind];
    put(body, ask(...T), h('div', { class: 'listen-row' }, big, h('button', { type: 'button', class: 'icon-btn slow', 'aria-label': say('Più lento', 'Slower'), onclick: () => play(true) }, icon('slow'))), note);
    if (ex.kind === 'gap') { const s = blank(c); put(body, s, choices(ex.options, c.answer, ok => { s.replaceWith(blank(c, c.answer)); grade({ score: ok ? 1 : 0, kind: 'rec' }); })); }
    if (ex.kind === 'meaning') put(body, choices(ex.options, item.en, ok => grade({ score: ok ? 1 : 0, kind: 'rec' }), { lang: 'en' }));
    if (ex.kind === 'identify') put(body, choices(ex.options, text, ok => grade({ score: ok ? 1 : 0, kind: 'rec' })));
    if (ex.kind === 'rebuild') tilesUI(body, [strip(item.it)], 'rec');
    if (ex.kind === 'dictation') { const { form } = typer(v => { const r = check(v, [strip(item.it)], { typos: true, lexicon: app.lexicon }); grade({ score: r.ok ? 1 : 0, kind: 'rec', detail: r.ok ? gradeNote(r) : youSaid(v) }); }, say('Scrivi qui', 'Type here')); put(body, form); }
    put(body, extras(ex.kind !== 'identify' && ex.kind !== 'gap' && tr));
    if (app.st.prefs.autoplay) play(false);
  },

  /* COSTRUISCI */
  build(body) { put(body, ask('Costruisci la frase', 'Build the sentence in Italian'), h('p', { class: 'prompt' }, item.en)); tilesUI(body, answersFor(item), 'build', true); },

  /* PARLA */
  speak(body) {
    const prompt = item.type === 'prompt';
    put(body, ask(prompt ? 'Rispondi ad alta voce' : 'Dillo in italiano, ad alta voce', prompt ? 'Answer out loud in Italian' : 'Say it out loud in Italian'), h('p', { class: 'prompt' }, item.en));
    const heard = h('p', { class: 'heard', hidden: true, role: 'status' }), acts = h('div', { class: 'stack' }); put(body, heard);
    if (app.st.prefs.mic && canListen) {
      const mic = btn(say('Ascoltami', 'Listen to me'), async () => { if (mic.disabled) return; mic.disabled = true; mic.classList.add('live'); heard.hidden = false; heard.textContent = 'Ti ascolto…'; const s = listen(); cleanup.push(s.stop);
        try { const [t] = await s.result; if (busy) return; heard.replaceChildren(h('b', { lang: 'it' }, `«${t}»`), h('small', null, 'What your device heard. It makes mistakes, so trust your own ear too.')); }
        catch (e) { heard.textContent = e.message === 'not-allowed' ? 'Microphone access is off. You can still answer out loud.' : 'I couldn’t hear anything. You can still answer out loud and compare.'; } mic.disabled = false; mic.classList.remove('live'); }, { cls: 'ghost', ico: 'mic' }); acts.append(mic);
    }
    const reveal = btn(say('Mostra la risposta', 'Show it'), () => {
      acts.remove(); ext.remove(); const alt = prompt ? item.samples || [] : answersFor(item).slice(1).filter(a => norm(a) !== norm(item.it)).slice(0, 4).map(a => a[0].toUpperCase() + a.slice(1));
      put(body, h('div', { class: 'model' }, h('div', { class: 'answer' }, audio.status !== 'missing' && h('button', { type: 'button', class: 'icon-btn', 'aria-label': say('Ascolta', 'Listen'), onclick: () => speak(item.it) }, icon('speaker')), h('p', { class: 'it', lang: 'it' }, strip(item.it))), alt.length > 0 && h('div', { class: 'alts' }, h('small', null, say('Anche', 'Also possible')), alt.map(a => h('p', { lang: 'it' }, a))), item.note && help(item.note, 'note')));
      const S = [['Non ricordavo', "I couldn't remember", 0], ['Mi serviva aiuto', 'I needed help', .4], ['Quasi giusto', 'I was mostly correct', .75], ['Naturale!', 'I said it naturally', 1]];
      foot.classList.add('up'); foot.replaceChildren(h('p', { class: 'ask' }, bi('Com’è andata?', 'How did it go? Only you know.')), h('div', { class: 'self' }, S.map(([a, b, v], i) => h('button', { type: 'button', class: 'choice s' + i, onclick: () => rate(v) }, bi(a, b)))));
      const rate = v => { const x = app.today().xp; grade({ score: v, kind: 'prod', self: true, quiet: true, title: v >= .6 ? praise() : 'Va bene così!' }); if (v >= .6) sfx.good(app.st.profile.combo); buzz(v >= .6 ? 'good' : 'light'); void x; };
      keys = e => { const n = +e.key; if (n >= 1 && n <= 4) rate(S[n - 1][2]); };
      requestAnimationFrame(() => stage.scrollTo?.({ top: stage.scrollHeight })); if (app.st.prefs.autoplay) speak(item.it);
    }, { cls: 'primary big' });
    acts.append(reveal); const ext = extras(); put(body, acts, ext); keys = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); reveal.click(); } };
  },

  /* RICORDA */
  recall(body) {
    const single = item.type === 'word', T = answersFor(item), shown = item.en.split(' / ').map(norm), also = (item.enAlt || []).filter(e => !shown.includes(norm(e)));
    const { form, inp } = typer(v => { const r = check(v, T, { articles: single, typos: true, lexicon: app.lexicon }); grade({ score: r.ok ? 1 : 0, kind: 'prod', detail: r.ok ? gradeNote(r) || (norm(r.best) !== norm(item.it) ? `${say('Va bene anche', 'Also correct')}: ${r.best}` : null) : youSaid(v) }); }, say('Scrivi in italiano', 'Type it in Italian'));
    const show = btn(bi('Mostra', 'Reveal'), () => { if (busy) return; form.remove(); ext.remove(); put(body, h('div', { class: 'model' }, h('div', { class: 'answer' }, audio.status !== 'missing' && h('button', { type: 'button', class: 'icon-btn', 'aria-label': say('Ascolta', 'Listen'), onclick: () => speak(item.it) }, icon('speaker')), h('p', { class: 'it', lang: 'it' }, strip(item.it))), item.note && help(item.note, 'note')));
      const r = ok => grade({ score: ok ? .7 : 0, kind: 'prod', self: true, assisted: true, quiet: true, title: ok ? 'Bene!' : 'La prossima volta!' });
      foot.classList.add('up'); foot.replaceChildren(h('div', { class: 'self two' }, h('button', { type: 'button', class: 'choice s0', onclick: () => r(false) }, bi('Non la sapevo', "I didn't know it")), h('button', { type: 'button', class: 'choice s3', onclick: () => r(true) }, bi('La sapevo', 'I knew it')))); keys = e => { if (e.key === '1') r(false); if (e.key === '2') r(true); }; if (app.st.prefs.autoplay) speak(item.it);
    }, { cls: 'text' });
    const ext = extras(hintBtn(strip(item.it), inp), show);
    put(body, ask('Come si dice?', 'How do you say it in Italian?'), h('p', { class: 'prompt' }, item.en), also.length > 0 && h('p', { class: 'gloss' }, also.join(' · ')), form, ext);
  }
};

/** Reveals one more letter at a time; using it counts as help. */
function hintBtn(answer, inp) {
  let n = 0; const a = answer.replace(/[.!?…]+$/, '');
  const b = btn(bi('Aiuto', 'Hint'), () => { if (busy) return; ex.help = true; n = Math.min(a.length, n + (n ? 2 : /^(il|lo|la|i|gli|le) /i.test(a) ? a.indexOf(' ') + 2 : 1)); inp.value = a.slice(0, n); inp.focus(); }, { cls: 'text', ico: 'bulb' }); return b;
}
function floatXp(el, xp) { if (reduced()) return; const r = el.getBoundingClientRect(), f = h('div', { class: 'float', style: { left: r.left + r.width / 2 + 'px', top: r.top + 'px' } }, '+' + xp); document.body.append(f); f.animate([{ opacity: 0, transform: 'translate(-50%,0)' }, { opacity: 1, transform: 'translate(-50%,-14px)', offset: .3 }, { opacity: 0, transform: 'translate(-50%,-44px)' }], { duration: 800, easing: 'ease-out' }).onfinish = () => f.remove(); }

function tilesUI(body, targets, kind, hints = false) {
  const line = h('div', { class: 'line', 'aria-label': say('La tua frase', 'Your sentence'), lang: 'it' }), bank = h('div', { class: 'bank', lang: 'it' });
  const need = tokens(item.it).length, go = btn(say('Controlla', 'Check'), send, { cls: 'primary big' });
  const draw = moved => {
    line.replaceChildren(...ex.picked.map((i, k) => h('button', { type: 'button', class: 'word' + (i === moved ? ' in' : ''), 'aria-label': `${ex.tiles[i]}, togli`, onclick: () => { if (busy) return; ex.picked.splice(k, 1); sfx.tap(); draw(); app.save([]); } }, ex.tiles[i])));
    bank.replaceChildren(...ex.tiles.map((w, i) => h('button', { type: 'button', class: 'word', disabled: ex.picked.includes(i), onclick: () => add(i) }, w)));
    go.disabled = !ex.picked.length;
  };
  const add = i => { if (busy || ex.picked.includes(i)) return; ex.picked.push(i); sfx.tap(); buzz(); draw(i); app.save([]); if (ex.picked.length === ex.tiles.length && ex.tiles.length === need) go.focus({ preventScroll: true }); };
  function send() {
    if (busy || !ex.picked.length) return; const said = ex.picked.map(i => ex.tiles[i]).join(' '), r = check(said, targets); line.classList.add(r.ok ? 'right' : 'wrong'); [...bank.children, ...line.children].forEach(b => b.disabled = true);
    if (r.ok) { const q = line.getBoundingClientRect(); burst(q.left + q.width / 2, q.top + q.height / 2, 14, .9); }
    grade({ score: r.ok ? 1 : 0, kind, detail: r.ok ? (norm(said) !== norm(item.it) ? say('Va bene anche così', 'Your version is correct too') : null) : `${say('La tua frase', 'Your sentence')}: ${said}` });
  }
  const hint = hints && btn(bi('Aiuto', 'Hint'), () => {
    if (busy) return; ex.help = true; const T = tokens(item.it); let k = 0; while (k < ex.picked.length && ex.tiles[ex.picked[k]] === T[k]) k++; ex.picked.length = k;
    if (k < T.length) { const i = ex.tiles.findIndex((w, j) => w === T[k] && !ex.picked.includes(j)); if (i >= 0) ex.picked.push(i); draw(i); } app.save([]);
  }, { cls: 'text', ico: 'bulb' });
  put(body, line, bank, go); if (hints) put(body, extras(hint)); draw();
  keys = e => { if (e.key === 'Backspace' && ex.picked.length) { ex.picked.pop(); draw(); } else if (e.key === 'Enter' && document.activeElement?.className !== 'word') { e.preventDefault(); send(); } else if (/^[1-9]$/.test(e.key)) { const free = ex.tiles.map((_, i) => i).filter(i => !ex.picked.includes(i)); if (free[+e.key - 1] !== undefined) add(free[+e.key - 1]); } };
}
function onKey(e) {
  if (!root || document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'Escape') { e.preventDefault(); return stopPlay(); }
  if (e.target.matches?.('input,textarea,select')) return;
  if (busy) { if (e.key === 'Enter' || e.key === ' ') { const g = foot.querySelector('.go'); if (g && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); g.click(); } } return; }
  keys?.(e);
}
function endPlacement() {
  const p = app.st.profile; p.placement = Date.now(); app.st.session = null; app.save([]); ex = null;
  stage.replaceChildren(h('div', { class: 'blank' }, modeTile('placement'), h('h2', null, bi('Punto di partenza', 'Your starting point')), h('p', { class: 'help' }, 'These are rough estimates for choosing content, not a certificate. They keep adjusting as you play.'), h('dl', { class: 'levels' }, [['reading', 'Lettura', 'Reading'], ['grammar', 'Grammatica', 'Grammar'], ['verbs', 'Verbi', 'Verbs'], ['listening', 'Ascolto', 'Listening']].map(([k, a, b]) => h('div', null, h('dt', null, bi(a, b)), h('dd', null, app.label(k)))))));
  foot.replaceChildren(btn(say('Giochiamo!', "Let's play"), () => { app.st.session = { mode: 'misto', filter: null, step: 0 }; next(); }, { cls: 'primary big go' }));
}
