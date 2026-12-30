// Tiny DOM helpers, bilingual labels, sheets, toasts and particles.
import { icon } from './art.js';
export const ui = { lang: 'assist', motion: true };
export function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') for (const s in v) e.style.setProperty(s, v[s]);
    else if (k in e && !/^(list|role|for|type)$/.test(k) && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter(k => k != null && k !== false)); return e;
}
/** Italian label with English help, following the interface-language preference. */
export function bi(it, en, cls = '') {
  if (!en || ui.lang === 'full') return h('span', { class: 'bi ' + cls, lang: 'it' }, it);
  if (ui.lang === 'assist') return h('span', { class: 'bi ' + cls }, h('span', { lang: 'it' }, it), h('small', { lang: 'en' }, en));
  const small = h('small', { hidden: true, lang: 'en' }, en);
  return h('span', { class: 'bi tapen ' + cls, title: en, onclick: e => { if (e.target.closest('button,a,label')) return; small.hidden = !small.hidden; } }, h('span', { lang: 'it' }, it), small);
}
/** One plain string, for buttons and aria labels. */
export const say = (it, en) => ui.lang === 'assist' && en ? `${it} · ${en}` : it;
/** English explanatory text. In immersion it stays folded until asked for. */
export const help = (en, cls = '') => ui.lang === 'full' ? h('details', { class: 'en-help ' + cls }, h('summary', { lang: 'it' }, 'In inglese'), h('p', { lang: 'en' }, en)) : h('p', { class: 'help ' + cls, lang: 'en' }, en);
export const btn = (label, onclick, { cls = '', ico, ...rest } = {}) => h('button', { type: 'button', class: 'btn ' + cls, onclick, ...rest }, ico && icon(ico), label);
export const reduced = () => !ui.motion || matchMedia('(prefers-reduced-motion: reduce)').matches;

let toastT;
export function toast(msg, { action, onaction, ms = 2600 } = {}) {
  document.querySelector('.toast')?.remove(); clearTimeout(toastT);
  const t = h('div', { class: 'toast', role: 'status' }, h('span', null, msg), action && h('button', { type: 'button', onclick: () => { t.remove(); onaction(); } }, action));
  // An open sheet covers everything outside it, so the message has to go inside.
  ([...document.querySelectorAll('dialog[open]')].at(-1) || document.body).append(t); if (ms) toastT = setTimeout(() => t.remove(), ms); return t;
}
export function sheet(title, body, { onclose } = {}) {
  const prev = document.activeElement;
  const d = h('dialog', { class: 'sheet', 'aria-label': typeof title === 'string' ? title : title.textContent });
  const close = () => d.close();
  d.append(h('header', null, h('h2', null, title), h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Chiudi · Close', onclick: close }, icon('close'))), h('div', { class: 'sheet-body' }, body));
  d.addEventListener('click', e => { if (e.target === d) close(); });
  d.addEventListener('close', () => { const t = d.querySelector('.toast'); if (t) ([...document.querySelectorAll('dialog[open]')].at(-1) || document.body).append(t); d.remove(); prev?.focus?.({ preventScroll: true }); onclose?.(); });
  document.body.append(d); d.showModal(); return { el: d, close };
}
export function confirmSheet(title, text, yes, { danger = false } = {}) {
  return new Promise(res => {
    let ok = false;
    const s = sheet(title, [h('p', { class: 'help' }, text), h('div', { class: 'row-btns' }, btn(say('Annulla', 'Cancel'), () => s.close(), { cls: 'ghost' }), btn(yes, () => { ok = true; s.close(); }, { cls: danger ? 'danger' : 'primary' }))], { onclose: () => res(ok) });
  });
}
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  const a = h('textarea', { style: { position: 'fixed', opacity: 0 }, readonly: true }); a.value = text; (document.querySelector('dialog[open]') || document.body).append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} a.remove(); return ok;
}

/* ── Particles: fragments of tile, thrown and gone ── */
export function burst(x, y, n = 14, power = 1) {
  if (reduced()) return;
  const cols = ['--t-orange', '--t-blue', '--t-olive', '--t-sun', '--t-sky'], shapes = ['50%', '100% 0 0 0', '0', '100% 0 100% 0'];
  const box = h('div', { class: 'burst', 'aria-hidden': 'true' });
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283, d = (40 + Math.random() * 90) * power, s = 6 + Math.random() * 10;
    const p = h('i', { style: { left: x + 'px', top: y + 'px', width: s + 'px', height: s + 'px', background: `var(${cols[i % cols.length]})`, 'border-radius': shapes[i % shapes.length] } });
    box.append(p);
    p.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d + 50 * power}px) rotate(${(Math.random() - .5) * 540}deg) scale(.3)`, opacity: 0 }], { duration: 560 + Math.random() * 320, easing: 'cubic-bezier(.15,.7,.4,1)', fill: 'forwards' });
  }
  document.body.append(box); setTimeout(() => box.remove(), 950);
}
export function countUp(el, from, to) {
  if (reduced() || from === to) { el.textContent = to.toLocaleString('it-IT'); return; }
  const t0 = performance.now(), run = t => { const p = Math.min(1, (t - t0) / 480); el.textContent = Math.round(from + (to - from) * (1 - (1 - p) ** 3)).toLocaleString('it-IT'); if (p < 1) requestAnimationFrame(run); }; requestAnimationFrame(run);
}
