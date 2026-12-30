// Injected into the page: plays the current exercise the way a person would, through the DOM.
window.bot = (() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const app = () => window.daje.app, plain = s => s.replace(/[{}]/g, '');
  const item = ex => app().st.byId.get(ex.id), ans = i => /\{([^}]+)\}/.exec(i.type === 'grammar' || i.type === 'verb' ? i.it : i.ex)?.[1];
  const toks = s => { const w = plain(s).replace(/[.,!?;:…"“”«»–—]/g, ' ').split(/\s+/).filter(Boolean); w[0] = w[0][0].toLowerCase() + w[0].slice(1); return w; };
  async function tiles(ex, i, ok) { const w = toks(i.it), L = () => $$('.bank .word'); ex.picked.slice().forEach(() => $('.line .word').click());
    const order = ok ? w : [...w].reverse(); for (const x of order) { const b = L().find(b => !b.disabled && b.textContent === x); if (!b) throw new Error('tile missing: ' + x); b.click(); } $('.ex .btn.big').click(); }
  const type = (v) => { const n = $('.type-in'); n.value = v; n.form.requestSubmit(); };
  /** Returns {k, mode, ok} after grading; throws when the app disagrees with the expected result. */
  async function play(ok = true, { stop } = {}) {
    const ex = app().st.session.ex, i = ex.id && item(ex); let right;
    if (ex.k === 'match') {
      const P = (side, id) => $(`.pair.${side}[data-id="${id}"]`);
      if (!ok) { P('l', ex.ids[0]).click(); P('r', ex.ids[1]).click(); }
      const left = ex.ids.filter(x => !ex.done.includes(x)).slice(0, stop); for (const id of left) { P('l', id).click(); P('r', id).click(); } if (stop) return { k: 'match', partial: true };
      right = !$('.missed') && $('.panel strong').textContent === 'Perfetto!';
    } else {
      if (ex.options) { const want = ex.k === 'listen' && ex.kind === 'meaning' ? i.en : ex.k === 'listen' && ex.kind === 'identify' ? plain(i.it) : ans(i) || $('.none'), B = $$('.choices .choice'), b = B.find(b => (b.textContent === want) === ok); if (!b) throw new Error('no option for ' + ex.id + ': ' + want + ' in ' + ex.options); b.click(); }
      else if (ex.k === 'type') type(ok ? ans(i) : 'xyz');
      else if (ex.k === 'recall' || ex.kind === 'dictation') type(ok ? plain(i.it).toUpperCase() : 'xyz abc');
      else if (ex.k === 'build' || ex.kind === 'rebuild') await tiles(ex, i, ok);
      else if (ex.k === 'speak') { $('.stack .btn.primary').click(); if (!$('.model')) throw new Error('no model answer'); $$('.self .choice')[ok ? 3 : 0].click(); }
      right = $('.panel')?.classList.contains('ok');
    }
    if (right !== ok) throw new Error(`${ex.mode}/${ex.k}/${ex.kind || ''} ${ex.id || ex.ids}: expected ${ok}, app said ${right}`);
    if (!$('.go')) throw new Error('no continue button');
    return { k: ex.k + (ex.kind ? ':' + ex.kind : ex.variant ? ':' + ex.variant : ''), mode: ex.mode, ok };
  }
  const next = () => { $$('.cheer').forEach(c => c.remove()); $('.go').click(); };
  const quick = () => { Object.assign(app().st.prefs, { autoNext: false, motion: false, autoplay: false, sfx: false, haptics: false }); app().prefs(); };
  return { play, next, quick, sleep, $, $$ };
})();
