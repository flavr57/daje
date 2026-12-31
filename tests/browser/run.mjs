// Browser tests. Usage: node tests/browser/run.mjs [suite...]   (needs a Playwright Chromium in its default cache)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import assert from 'node:assert/strict';
import { launch, sleep } from './cdp.mjs';
const root = path.resolve(new URL('../..', import.meta.url).pathname), bot = fs.readFileSync(root + '/tests/browser/bot.js', 'utf8');
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png' };
const serve = (dir) => new Promise(r => { const s = http.createServer((q, a) => { let p = dir.path + new URL(q.url, 'http://x').pathname.replace(/^\/app/, ''); if (p.endsWith('/')) p += 'index.html'; try { a.writeHead(200, { 'content-type': T[p.split('.').pop()] || 'text/plain' }).end(fs.readFileSync(p)); } catch { a.writeHead(404).end(); } }).listen(0, '127.0.0.1', () => r({ url: `http://localhost:${s.address().port}/app/`, close: () => { s.closeAllConnections(); s.close(); } })); });
const ready = async p => { for (let i = 0; i < 40; i++) { if (await p.ev(`return !!(window.daje?.app?.st && document.querySelector('.tabs'))`)) break; await sleep(100); } await p.ev(bot); };
const open = async (b, url, o) => { const p = await b.page(o); await p.goto(url); await ready(p); await p.ev('bot.quick()'); return p; };
const reload = async p => { await p.ev('await daje.app.save([])'); await p.c('Page.reload'); await sleep(700); await ready(p); };
const clean = p => assert.deepEqual(p.errors.filter(e => !/favicon/.test(e)), []);

const S = {
  /** Every mode and every exercise variant, right and wrong answers, through the real interface. */
  async modes(b, url) {
    const p = await open(b, url), seen = await p.ev(`
      const seen = {}; const A = daje.app;
      const go = async (mode, n) => { A.play({ mode }); for (let i = 0; i < n; i++) { const r = await bot.play(i % 3 !== 2); seen[r.k] = (seen[r.k] || 0) + 1; bot.next(); } daje.stopPlay({ silent: true }); };
      for (const m of ['abbina','completa','verbi','ascolta','costruisci','parla','ricorda','misto','ripassa']) await go(m, m === 'ascolta' ? 60 : 26);
      for (const [d, l] of [['manual','A1'],['manual','C1'],['manual','C2'],['challenge','B1']]) { A.st.prefs.difficulty = d; A.st.prefs.level = l; for (const m of ['abbina','completa','verbi','ascolta','costruisci','parla','ricorda']) await go(m, 6); }
      A.st.prefs.difficulty = 'auto'; const L = await import('./js/learn.js'), S = [...A.st.byId.values()].find(i => i.type === 'sentence' && i.it.split(' ').length === 5).id;
      for (const [id, mode, k, kind, variant] of [['g-ieri-sono-andato-al-mercato', 'completa', 'type'], ['w-il-treno', 'ascolta', 'listen', 'dictation'], ['w-il-treno', 'ascolta', 'listen', 'meaning'], [S, 'ascolta', 'listen', 'rebuild'], ['w-l-onda', 'abbina', 'match', '', 'visual']]) for (const ok of [false, true]) { const r = A.st.items.get(id) || L.newRec(id); r.rec = 3; A.st.items.set(id, r); A.st.profile.retry = [{ id, mode, k, kind: kind || '', variant: variant || '', wait: 0, sid: 0 }]; A.play({ mode: 'misto' }); const x = await bot.play(ok); seen[x.k] = (seen[x.k] || 0) + 1; bot.next(); daje.stopPlay({ silent: true }); }
      return seen;`);
    for (const k of ['match:en', 'match:visual', 'match:syn', 'choice', 'type', 'listen:meaning', 'listen:identify', 'listen:gap', 'listen:rebuild', 'listen:dictation', 'build', 'speak', 'recall']) assert.ok(seen[k], 'never appeared: ' + k + ' ' + JSON.stringify(seen));
    clean(p); return seen;
  },
  /** Placement, hints, reveal, transcript, skip, "I know this", keyboard and drag. */
  async controls(b, url) {
    const p = await open(b, url);
    const r = await p.ev(`const A = daje.app, o = {}; A.play({ mode: 'placement' }); for (let i = 0; i < 16; i++) { await bot.play(i % 4 !== 3); bot.next(); } o.placed = !!A.st.profile.placement && !!bot.$('.levels'); daje.stopPlay({ silent: true });
      A.play({ mode: 'costruisci' }); const T = () => A.st.session.ex; let g = 0; while (g++ < 14 && !bot.$('.line.right')) { bot.$$('.extras .btn')[0].click(); const it = A.st.byId.get(T()?.id); if (T().picked.length === it.it.split(' ').length) bot.$('.ex .btn.big').click(); } o.hintBuild = !!bot.$('.panel.ok') && !/Frase da solo/.test(bot.$('.panel').textContent); bot.next(); daje.stopPlay({ silent: true });
      A.play({ mode: 'ricorda' }); bot.$$('.extras .btn')[0].click(); o.hintLetters = bot.$('.type-in').value.length; bot.$$('.extras .btn')[1].click(); o.reveal = !!bot.$('.model'); bot.$$('.self .choice')[1].click(); o.revealGraded = !!bot.$('.panel.ok'); bot.next();
      let id = A.st.session.ex.id; [...bot.$$('.extras .btn')].find(b => /Salta/.test(b.textContent)).click(); o.skip = A.st.session.ex.id !== id; id = A.st.session.ex.id; [...bot.$$('.extras .btn')].find(b => /so già/.test(b.textContent)).click(); o.known = A.st.items.get(id).due - Date.now() > 13 * 864e5; daje.stopPlay({ silent: true });
      A.play({ mode: 'ascolta' }); let n = 0; while (!/Trascrizione/.test(bot.$('.extras').textContent) && n++ < 40) { await bot.play(true); bot.next(); } [...bot.$$('.extras .btn')].find(b => /Trascrizione/.test(b.textContent)).click(); o.transcript = !!bot.$('.transcript') && A.st.session.ex.help; daje.stopPlay({ silent: true }); A.play({ mode: 'verbi' }); return o;`);
    assert.deepEqual({ ...r, hintLetters: r.hintLetters > 0 }, { placed: true, hintBuild: true, hintLetters: true, reveal: true, revealGraded: true, skip: true, known: true, transcript: true });
    await p.key('1'); assert.ok(await p.ev(`return !!bot.$('.panel')`)); const a = await p.ev('return daje.app.st.profile.totals.challenges'); await p.key('Enter'); await sleep(80); assert.ok(await p.ev(`return !bot.$('.panel')`)); assert.ok(a > 0);
    await p.key('Escape'); await sleep(60); assert.ok(await p.ev(`return !bot.$('.play')`));
    await p.c('Emulation.setTouchEmulationEnabled', { enabled: false });
    const q = await p.ev(`daje.app.play({ mode: 'abbina' }); await bot.sleep(300); const id = daje.app.st.session.ex.ids[0]; return ['l','r'].map(s => { const r = bot.$('.pair.' + s + '[data-id="' + id + '"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })`);
    const m = (type, [x, y], buttons) => p.c('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 });
    await m('mousePressed', q[0], 1); await m('mouseMoved', [(q[0][0] + q[1][0]) / 2, q[0][1]], 1); await m('mouseMoved', q[1], 1); await m('mouseReleased', q[1], 0); await sleep(80);
    assert.equal(await p.ev('return daje.app.st.session.ex.done.length'), 1, 'drag to match'); clean(p); return r;
  },
  /** Leaving at any moment: partial boards, partial sentences, XP, combo, history. */
  async persistence(b, url) {
    const p = await open(b, url);
    await p.ev(`daje.app.play({ mode: 'misto' }); await bot.play(true); bot.next(); for (let i = 0; i < 5; i++) { await bot.play(true); bot.next(); } daje.stopPlay({ silent: true }); daje.app.play({ mode: 'abbina' }); await bot.play(true, { stop: 2 }); `);
    const snap = `const s = daje.app.st; return { xp: s.profile.xp, combo: s.profile.combo, n: s.items.size, ch: s.profile.totals.challenges, done: s.session?.ex?.done?.length, id: s.session?.ex?.ids?.join() , day: daje.app.today().xp }`;
    const a = await p.ev(snap); await reload(p); const c = await p.ev(snap); assert.deepEqual(c, a); assert.equal(c.done, 2);
    assert.ok(await p.ev(`return !!bot.$('.play') && bot.$$('.pair.gone').length === 4`), 'returns to the same board'); await p.ev(`await bot.play(true); bot.next(); daje.stopPlay({ silent: true });`);
    await p.ev(`daje.app.play({ mode: 'costruisci' }); bot.$$('.bank .word')[0].click(); bot.$$('.bank .word')[1].click(); daje.stopPlay({ silent: true })`); await reload(p);
    assert.ok(await p.ev(`return !bot.$('.play') && /left off/.test(bot.$('.giochiamo').textContent)`)); assert.equal(await p.ev(`bot.$('.giochiamo').click(); return bot.$$('.line .word').length`), 2);
    // Several days, streak and settings
    await p.ev(`const A = daje.app; await bot.play(true); daje.stopPlay({ silent: true }); A.st.prefs.goal = 400; A.st.prefs.theme = 'dark'; A.prefs();`); await reload(p);
    assert.deepEqual(await p.ev(`const x = daje.app.st.prefs; return [x.goal, x.theme, document.documentElement.dataset.theme]`), [400, 'dark', 'dark']); clean(p);
  },
  /** Offline start, offline play, then an app update that keeps progress. */
  async offline(b) {
    const dir = { path: fs.mkdtempSync(path.join(os.tmpdir(), 'daje-site-')) }; fs.cpSync(root, dir.path, { recursive: true, filter: f => !/tests|docs|node_modules/.test(f) });
    const srv = await serve(dir), p = await open(b, srv.url);
    for (let i = 0; i < 50 && !await p.ev('return !!navigator.serviceWorker.controller'); i++) await sleep(100);
    await p.ev(`daje.app.play({ mode: 'misto' }); await bot.play(true); bot.next(); daje.stopPlay({ silent: true });`); const xp = await p.ev('return daje.app.st.profile.xp');
    srv.close(); await sleep(100); await reload(p);       // the server is really gone
    assert.equal(await p.ev('return daje.app.st.profile.xp'), xp);
    const n = await p.ev(`for (const m of ['misto','abbina','completa','verbi','ricorda','costruisci','parla']) { daje.app.play({ mode: m }); for (let i = 0; i < 4; i++) { await bot.play(true); bot.next(); } daje.stopPlay({ silent: true }); } return daje.app.st.profile.totals.challenges`); assert.equal(n, 29);
    await reload(p); assert.equal(await p.ev('return daje.app.st.profile.totals.challenges'), 29); const errs = p.errors.filter(e => !/ERR_CONNECTION_REFUSED|Failed to fetch|Offline mode|sw\.js/.test(e)); assert.deepEqual(errs, []);
    return { offlineChallenges: 28 };
  },
  async update(b) {
    const dir = { path: fs.mkdtempSync(path.join(os.tmpdir(), 'daje-site-')) }; fs.cpSync(root, dir.path, { recursive: true, filter: f => !/tests|docs|node_modules/.test(f) });
    const srv = await serve(dir), p = await open(b, srv.url); for (let i = 0; i < 50 && !await p.ev('return !!navigator.serviceWorker.controller'); i++) await sleep(100);
    await p.ev(`daje.app.play({ mode: 'misto' }); await bot.play(true); bot.next(); daje.stopPlay({ silent: true }); await bot.sleep(200)`); const xp = await p.ev('return daje.app.st.profile.xp');
    // Ship a new version with one more content pack, exactly as the docs describe.
    const ix = JSON.parse(fs.readFileSync(dir.path + '/content/index.json')); ix.packs.push({ id: 'extra', file: 'extra.json' }); fs.writeFileSync(dir.path + '/content/index.json', JSON.stringify(ix));
    fs.writeFileSync(dir.path + '/content/extra.json', JSON.stringify({ format: 'daje-pack', version: 1, items: [{ id: 'x-faro', type: 'word', it: 'il faro', en: 'lighthouse', level: 'A2', cat: 'mare' }] })); fs.writeFileSync(dir.path + '/sw.js', fs.readFileSync(dir.path + '/sw.js', 'utf8').replace(/VERSION = '.*'/, "VERSION = 'next'"));
    await p.ev(`daje.app.play({ mode: 'misto' }); await (await navigator.serviceWorker.getRegistration()).update()`); await sleep(1500); assert.equal(await p.ev(`return !!document.querySelector('.toast button')`), false, 'offer waits while playing'); await p.ev(`daje.stopPlay({ silent: true })`); let ok = false; for (let i = 0; i < 50 && !ok; i++) { await sleep(100); ok = await p.ev(`return !!document.querySelector('.toast button')`); } assert.ok(ok, 'update offered');
    assert.equal(await p.ev(`return daje.app.st.byId.has('x-faro')`), false); await p.ev(`document.querySelector('.toast button').click()`); await sleep(1300); await ready(p);
    assert.equal(await p.ev(`return daje.app.st.byId.has('x-faro')`), true); assert.equal(await p.ev('return daje.app.st.profile.xp'), xp); srv.close();
  },
  /** A mistake shows the answer, comes back a few challenges later, survives a reload, and leaves only when answered right. */
  async retry(b, url) {
    const p = await open(b, url);
    for (const m of ['completa', 'costruisci', 'ricorda', 'ascolta', 'parla', 'abbina']) {
      const r = await p.ev(`const A = daje.app, R = () => A.st.profile.retry; A.play({ mode: '${m}' }); const e = A.st.session.ex, id = e.id || e.ids[0]; await bot.play(false); const o = { told: !!bot.$('.again'), n: R().length, early: 0 }; bot.next(); let g = 0; while (!A.st.session.ex.retry && g++ < 9) { await bot.play(true); bot.next(); } o.gap = g; const x = A.st.session.ex; o.same = x.k === e.k && (x.id || x.ids).includes(id); o.chip = /Riprova/.test(bot.$('.meta').textContent); await bot.play(false); bot.next(); o.still = R().some(q => q.id === id); daje.stopPlay({ silent: true }); o.card = /Da riprovare/.test(bot.$('#view').textContent); return { ...o, id };`);
      assert.ok(r.told && r.n && r.gap === 3 && r.same && r.chip && r.still && r.card, m + JSON.stringify(r)); await reload(p);
      const q = await p.ev(`const A = daje.app; await bot.quick(); A.play({ mode: '${m}' }); const x = A.st.session.ex, first = !!x.retry && (x.id || x.ids).includes('${r.id}'); await bot.play(true); const praise = bot.$('.panel strong').textContent; bot.next(); for (let i = 0; i < 6 && A.st.profile.retry.length; i++) { await bot.play(true); bot.next(); } const left = A.st.profile.retry.length; daje.stopPlay({ silent: true }); return { first, praise, left, card: /Da riprovare/.test(bot.$('#view').textContent) };`);
      assert.ok(q.first && q.left === 0 && !q.card, m + JSON.stringify(q)); await p.ev('await bot.sleep(150)');
    } clean(p);
  },
  /** Vocabulary import, editing and backups, all through the interface. */
  async data(b, url) {
    const p = await open(b, url), click = t => `[...document.querySelectorAll('dialog[open] button')].filter(b => b.textContent.includes('${t}')).at(-1).click();`;
    const pack = JSON.stringify({ format: 'daje-pack', version: 1, name: 'Chat', items: [{ type: 'word', it: 'lo scoglio', en: 'rock in the sea', level: 'B1', cat: 'mare', ex: 'Attento allo {scoglio}!', exEn: 'Watch out for the rock!' }, { type: 'sentence', it: 'Ho preso una bella onda.', en: 'I caught a nice wave.', level: 'A2', cat: 'surf mio' }, { type: 'grammar', it: 'Non {ci} credo.', en: "I don't believe it.", level: 'B1', distractors: ['ne', 'lo', 'gli'] }, { it: 'la muta', en: 'wetsuit' }, { it: '<img src=x onerror=window.hacked=1>', en: 'xss' }, { en: 'broken' }] });
    // A message shown while a sheet is open must be on top of it, and must outlive the sheet.
    const seen = await p.ev(`const { toast, sheet } = await import(new URL('js/ui.js', location.href)); const s = sheet('Prova', []), t = toast('Copiato'); await bot.sleep(400); const q = t.getBoundingClientRect(), on = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2); s.close(); await bot.sleep(50); const o = { top: t.contains(on), kept: t.isConnected }; t.remove(); return o;`);
    assert.deepEqual(seen, { top: true, kept: true });
    let r = await p.ev(`daje.app.go('ripassa'); [...bot.$$('#view .btn')].find(b => /Aggiungi/.test(b.textContent)).click(); const d = bot.$('dialog'), ta = d.querySelector('textarea:not([readonly])'); ta.value = ${JSON.stringify('Certo! ```json\n' + pack + '\n```')}; ${click('Anteprima')} const o = { rows: d.querySelectorAll('.preview li').length, dup: d.querySelectorAll('.preview .dup').length, bad: d.querySelectorAll('.probs li').length }; ${click('Aggiungi 4')} for (let i = 0; i < 40 && bot.$('dialog'); i++) await bot.sleep(50); o.n = daje.app.st.custom.size; o.hacked = !!window.hacked; o.closed = !bot.$('dialog'); return o;`);
    assert.deepEqual(r, { rows: 5, dup: 1, bad: 1, n: 4, hacked: false, closed: true });
    r = await p.ev(`document.querySelector('.toast button').click(); const ids = new Set(); for (let i = 0; i < 14; i++) { const e = daje.app.st.session.ex; (e.ids || [e.id]).forEach(x => ids.add(x)); await bot.play(true); bot.next(); } daje.stopPlay({ silent: true }); return [...daje.app.st.custom.keys()].filter(k => ids.has(k)).length`); assert.ok(r >= 3, 'personal items are practised: ' + r); await reload(p); assert.equal(await p.ev('return daje.app.st.custom.size'), 4);
    // Add by form, reject a duplicate, edit, delete, undo
    r = await p.ev(`daje.app.go('ripassa'); [...bot.$$('#view .btn')].find(b => /Aggiungi/.test(b.textContent)).click(); const tab = n => bot.$$('dialog .seg button')[n].click(); const fill = (it, en) => { const f = bot.$('dialog form'); f.querySelectorAll('input')[0].value = it; f.querySelectorAll('input')[1].value = en; f.requestSubmit(); }; const o = {};
      tab(1); fill('il mare', 'sea'); await bot.sleep(60); o.dup = /already/.test(bot.$('dialog [role=alert]').textContent); fill('il gabbiano', 'seagull'); await bot.sleep(150); o.added = daje.app.st.custom.size; tab(2); o.list = bot.$$('dialog .preview li').length;
      const li = () => bot.$$('dialog .preview li').find(l => /gabbiano/.test(l.textContent)); li().querySelectorAll('.icon-btn')[0].click(); const f = bot.$('dialog .preview form'); f.querySelectorAll('input')[1].value = 'gull'; f.requestSubmit(); await bot.sleep(150); o.edited = /gull/.test(li().textContent) && daje.app.st.custom.size === 5; li().querySelectorAll('.icon-btn')[1].click(); await bot.sleep(150); o.deleted = daje.app.st.custom.size; document.querySelector('.toast button').click(); await bot.sleep(150); o.undone = daje.app.st.custom.size; bot.$('dialog header button').click(); return o;`);
    assert.deepEqual(r, { dup: true, added: 5, list: 5, edited: true, deleted: 4, undone: 5 });
    // Backup → reset → restore → undo
    r = await p.ev(`const { makeBackup } = await import('./js/store.js'); const A = daje.app, text = JSON.stringify(makeBackup(A.st)), xp = A.st.profile.xp, n = A.st.items.size, o = {}; const openB = () => { A.go('impostazioni'); [...bot.$$('#view .btn')].find(b => /ripristina/i.test(b.textContent)).click(); };
      openB(); ${click('Azzera i progressi')} await bot.sleep(50); ${click('Azzera')} await bot.sleep(400); o.reset = [A.st.profile.xp, A.st.items.size, A.st.custom.size];
      openB(); const ta = bot.$('dialog textarea'); ta.value = '{"format":"daje-backup","version":99,"data":{}}'; ${click('Ripristina dal testo')} await bot.sleep(50); o.newer = /newer version/.test(bot.$('dialog [role=alert]').textContent); ta.value = text.slice(0, 200); ${click('Ripristina dal testo')} await bot.sleep(50); o.broken = /not readable/.test(bot.$('dialog [role=alert]').textContent);
      ta.value = text; ${click('Ripristina dal testo')} await bot.sleep(50); ${click('Ripristina')} await bot.sleep(400); o.restored = A.st.profile.xp === xp && A.st.items.size === n && A.st.custom.size === 5; openB(); ${click('Annulla l’ultimo')} await bot.sleep(50); ${click('Torna indietro')} await bot.sleep(400); o.undo = A.st.profile.xp; return o;`);
    assert.deepEqual(r, { reset: [0, 0, 5], newer: true, broken: true, restored: true, undo: 0 }); clean(p); return r;
  },
  /** Nothing overflows or hides on small phones, large phones or desktop, in any interface language. */
  async layout(b, url) {
    const bad = [];
    await Promise.all([[320, 568], [380, 565], [375, 667], [393, 852], [430, 932], [1280, 800]].map(async ([w, h]) => {
      const p = await open(b, url, { w, h, dpr: 1, mobile: w < 600 });
      const out = await p.ev(`const bad = [], A = daje.app, W = innerWidth, H = innerHeight; const chk = (where, sel = '#view') => { const r = document.querySelector(sel); const junk = /undefined|\\bnull\\b|NaN|\\[object/.exec(r.innerText); if (junk) bad.push(where + ' shows ' + junk[0]); if (r.scrollWidth > r.clientWidth + 1) bad.push(where + ' overflows sideways ' + r.scrollWidth + '>' + r.clientWidth); for (const e of r.querySelectorAll('button,input,select')) { const q = e.getBoundingClientRect(); if (!q.width || e.classList.contains('gone')) continue; if (e.tagName === 'BUTTON') { const g = document.createRange(); g.selectNodeContents(e); const w = [...g.getClientRects()].filter(c => c.width); if (w.some(c => c.right > q.right + 1 || c.left < q.left - 1)) bad.push(where + ' text cut off: ' + e.textContent.slice(0, 24)); } if (q.right > W + 1 || q.left < -1) bad.push(where + ' off-screen: ' + e.textContent.slice(0, 20)); if (q.height < 38 && e.type !== 'checkbox' && e.type !== 'range') bad.push(where + ' small target ' + Math.round(q.height) + ': ' + (e.className || e.tagName)); } };
        for (const lang of ['assist', 'optional', 'full']) { A.st.prefs.lang = lang; A.prefs(); for (const t of ['gioca', 'ripassa', 'progressi', 'impostazioni']) { A.go(t); chk(lang + '/' + t); } }
        A.st.prefs.lang = 'assist'; A.prefs(); A.go('gioca'); const g = bot.$('.giochiamo').getBoundingClientRect(); if (g.bottom > H - 50) bad.push('GIOCHIAMO below the fold');
        for (const m of ['abbina', 'completa', 'verbi', 'ascolta', 'costruisci', 'parla', 'ricorda']) { A.play({ mode: m }); for (let i = 0; i < 12; i++) { const k = A.st.session.ex.k; chk(m, '.play'); const s = bot.$('.stage'); if (s.scrollHeight > s.clientHeight + 2) bad.push(k === 'match' ? 'board needs scrolling: ' + A.st.session.ex.ids.length : 'scrolls ' + (s.scrollHeight - s.clientHeight) + 'px ' + k + ' ' + (A.st.session.ex.v || A.st.session.ex.variant || '') + ' ' + A.st.session.ex.id); await bot.play(i % 2 === 0); await bot.sleep(35); document.getAnimations().forEach(a => { try { a.finish(); } catch {} }); chk(m + ' answered', '.play'); const c = bot.$('.go').getBoundingClientRect(); if (c.bottom > H + 1) { bad.push(m + ' continue hidden'); } bot.next(); } daje.stopPlay({ silent: true }); } return [...new Set(bad)];`);
      bad.push(...out.map(x => `${w}×${h} ${x}`)); clean(p);
    }));
    // Keyboard open on a short phone: the question, the field and Check all stay visible.
    const p = await open(b, url, { w: 380, h: 300, dpr: 1, mobile: true });
    bad.push(...await p.ev(`const bad = []; daje.app.play({ mode: 'ricorda' }); for (let i = 0; i < 25; i++) { bot.$('.type-in').focus(); await bot.sleep(30); for (const s of ['.prompt', '.type-in', '.play form .btn']) { const q = bot.$(s).getBoundingClientRect(); if (q.top < 0 || q.bottom > innerHeight) bad.push('keyboard hides ' + s + ' ' + daje.app.st.session.ex.id + ' ' + Math.round(q.bottom)); } await bot.play(true); bot.next(); } return bad;`)); clean(p);
    // Side insets (closed iPhone Duo, landscape notch): nothing may sit under them.
    const q = await open(b, url, { w: 453, h: 658, dpr: 1, mobile: true }); await q.insets({ top: 0, bottom: 34, left: 0, right: 82 });
    bad.push(...await q.ev(`const bad = [], A = daje.app; const chk = (where, sel) => { for (const e of document.querySelectorAll(sel + ' button, ' + sel + ' h2, ' + sel + ' input')) { const r = e.getBoundingClientRect(); if (r.width && r.right > innerWidth - 82 + 1) { bad.push(where + ' under the side strip: ' + (e.innerText || e.className).slice(0, 30)); break; } } }; for (let i = 0; i < 60 && getComputedStyle(document.body).paddingRight !== '82px'; i++) await bot.sleep(50); if (getComputedStyle(document.body).paddingRight !== '82px') bad.push('inset not applied'); for (const c of ['toast', 'cheer']) { const e = document.createElement('div'); e.className = c; e.textContent = 'Nuova versione pronta '.repeat(6); document.body.append(e); if (e.offsetLeft + e.offsetWidth / 2 > innerWidth - 82) bad.push(c + ' under the side strip'); e.remove(); } for (const t of ['gioca', 'ripassa', 'progressi', 'impostazioni']) { A.go(t); chk(t, '#app'); } for (const m of ['abbina', 'completa', 'ascolta', 'costruisci', 'parla', 'ricorda']) { A.play({ mode: m }); chk(m, '.play'); await bot.play(true); chk(m + ' answered', '.play'); } return bad;`)); clean(q);
    assert.deepEqual(bad, []);
  }
};
const want = process.argv.slice(2), list = want.length ? want : Object.keys(S), dir = { path: root }, srv = await serve(dir); let fail = 0;
await Promise.all(list.map(async n => { const t = Date.now(), b = await launch(); try { const r = await S[n](b, srv.url); console.log(`✔ ${n} (${((Date.now() - t) / 1000).toFixed(1)}s)`, r ? JSON.stringify(r) : ''); } catch (e) { fail++; console.log(`✖ ${n}: ${String(e.message).slice(0, 1800)}`); } await Promise.race([b.close(), new Promise(r => setTimeout(r, 3000))]); }));
srv.close(); process.exit(fail ? 1 : 0);
