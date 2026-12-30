// Original artwork: geometric majolica tiles, line icons, wordmark.
const NS = 'http://www.w3.org/2000/svg';
export const svg = (inner, { vb = '0 0 24 24', cls = '', label } = {}) => {
  const t = document.createElement('template');
  t.innerHTML = `<svg xmlns="${NS}" viewBox="${vb}" class="${cls}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${inner}</svg>`;
  return t.content.firstChild;
};
// Each tile is drawn on a 40×40 field with two colours: a (ground) and b, c (figures).
const TILE = {
  quarter: '<path class="b" d="M0 0h40A40 40 0 0 1 0 40z"/><path class="c" d="M0 0h18A18 18 0 0 1 0 18z"/>',
  sun: '<path class="b" d="M0 40a20 20 0 0 1 40 0z"/><circle class="c" cx="20" cy="10" r="6"/>',
  leaf: '<path class="b" d="M0 40C0 18 18 0 40 0c0 22-18 40-40 40z"/><path class="line" d="M4 36 34 6"/>',
  waves: '<path class="b" d="M0 14c10-12 20 12 40 0v10c-20 12-30-12-40 0z"/><path class="c" d="M0 32c10-12 20 12 40 0v8H0z"/>',
  diamond: '<path class="b" d="M20 0l20 20-20 20L0 20z"/><circle class="c" cx="20" cy="20" r="7"/>',
  petals: '<path class="b" d="M0 0c14 0 20 8 20 20C8 20 0 14 0 0zM40 40c-14 0-20-8-20-20 12 0 20 6 20 20z"/><path class="c" d="M40 0c0 14-8 20-20 20C20 8 26 0 40 0zM0 40c0-14 8-20 20-20 0 12-6 20-20 20z"/>',
  steps: '<path class="b" d="M0 40V26h14V13h13V0h13v40z"/><circle class="c" cx="8" cy="9" r="5"/>',
  arcs: '<path class="b" d="M0 0a40 40 0 0 0 40 40V28A28 28 0 0 1 12 0z"/><path class="c" d="M24 0a16 16 0 0 0 16 16V0z"/>',
  half: '<path class="b" d="M20 0a20 20 0 0 1 0 40z"/><path class="c" d="M20 40a20 20 0 0 1 0-40z"/>',
  split: '<path class="b" d="M0 0h40L0 40z"/><path class="c" d="M40 40H20l20-20z"/>'
};
const KINDS = Object.keys(TILE);
export const PAL = [['--t-blue', '--t-ivory', '--t-orange'], ['--t-orange', '--t-ivory', '--t-blue'], ['--t-olive', '--t-ivory', '--t-sun'], ['--t-ivory', '--t-blue', '--t-orange'], ['--t-ivory', '--t-orange', '--t-olive'], ['--t-sun', '--t-blue', '--t-ivory'], ['--t-sky', '--t-ivory', '--t-blue']];
export function tile(kind, pal = 0, rot = 0) {
  const p = PAL[pal % PAL.length], s = svg(`<rect class="a" width="40" height="40"/><g transform="rotate(${rot * 90} 20 20)">${TILE[kind]}</g>`, { vb: '0 0 40 40', cls: 'tile' });
  s.style.setProperty('--a', `var(${p[0]})`); s.style.setProperty('--b', `var(${p[1]})`); s.style.setProperty('--c', `var(${p[2]})`); return s;
}
/** A different composition every day, always the same within a day. */
export function mosaicPlan(key, n) {
  let h = 7; for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const r = () => (h = (h * 1664525 + 1013904223) >>> 0) / 4294967296;
  const cells = Array.from({ length: n }, () => ({ kind: KINDS[Math.floor(r() * KINDS.length)], pal: Math.floor(r() * PAL.length), rot: Math.floor(r() * 4) }));
  const order = cells.map((_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return { cells, order };
}
export const MODE_TILE = { abbina: ['half', 0, 0], completa: ['arcs', 1, 0], verbi: ['quarter', 5, 0], ascolta: ['waves', 6, 0], costruisci: ['steps', 2, 0], parla: ['sun', 1, 0], ricorda: ['diamond', 0, 0], ripassa: ['petals', 2, 0], misto: ['split', 1, 0], placement: ['leaf', 2, 0] };
export const modeTile = m => tile(...MODE_TILE[m]);

const P = {
  play: '<path d="M7 4.5v15l12-7.5z" class="fill"/>', review: '<path d="M4 12a8 8 0 1 1 2.6 5.9M4 20v-5h5"/>', chart: '<path d="M5 20v-7M12 20V4M19 20v-11"/>', gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>', speaker: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.500 9.500z" class="fill"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>', slow: '<path d="M4 16a7 7 0 0 1 14 0zM18 14.500c2.500 0 3-1.500 3-3M7 16v2.500M15 16v2.500"/>',
  mic: '<rect x="9" y="3.500" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>', bulb: '<path d="M9.500 18h5M10 21h4M12 3a6 6 0 0 0-3.500 10.900V15h7v-1.100A6 6 0 0 0 12 3z"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', back: '<path d="M14.500 5l-7 7 7 7"/>', next: '<path d="M9.500 5l7 7-7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', trash: '<path d="M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13"/>', edit: '<path d="M5 19l1-4L16.500 4.500l3 3L9 18z"/>', copy: '<rect x="8" y="8" width="11" height="12" rx="1.500"/><path d="M5 16V4.500h10"/>', up: '<path d="M12 16V4M7.500 8.500 12 4l4.500 4.500M5 19.500h14"/>', down: '<path d="M12 4v12M7.500 11.500 12 16l4.500-4.500M5 19.500h14"/>', flag: '<path d="M6 21V4h11l-2 4 2 4H6"/>', undo: '<path d="M8 5 4 9l4 4M4 9h10a5.500 5.500 0 0 1 0 11H9"/>',
  sun: '<circle cx="12" cy="12" r="4.500"/><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400"/>', book: '<path d="M12 6.500C9.500 4.700 6.500 4.500 3.500 5v13.500c3-.5 6-.3 8.500 1.500 2.500-1.800 5.500-2 8.500-1.500V5c-3-.5-6-.3-8.500 1.500zM12 6.500V20"/>', chat: '<path d="M4 5h16v11h-9l-4.500 4V16H4z"/>', tiles: '<path d="M4 4h7v7H4zM13 13h7v7h-7z" class="fill"/><path d="M13 4h7v7h-7zM4 13h7v7H4z"/>', bolt: '<path d="M13 3 5.500 13.500h5.500L10 21l8-11h-5.500z"/>', loop: '<path d="M8.500 8a4 4 0 1 0 0 8c4 0 3-8 7-8a4 4 0 1 1 0 8c-4 0-3-8-7-8z"/>', build: '<path d="M4 20v-5h5v-5h5V5h6v15z"/>', ear: '<path d="M7.500 10a5 5 0 1 1 9 3c-1.500 2-2.500 2.500-2.500 4.500a3 3 0 0 1-5.500 1.500M10 10a2.500 2.500 0 1 1 3.500 2.300"/>', spark: '<path d="M12 3c.8 5.500 3.500 8.200 9 9-5.500.8-8.200 3.500-9 9-.8-5.500-3.500-8.200-9-9 5.500-.8 8.200-3.500 9-9z"/>', peak: '<path d="M2.500 19.500 9.500 6l4 7 2-3 6 9.500z"/>', wave: '<path d="M2.500 18c5 0 5-11 11.500-11 4 0 6 3 4.500 6-1-2-4-2-4.500.5S16 18 21.500 18"/>', clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5.500l3.500 2"/>',
  // Visual vocabulary
  fish: '<path d="M3 12c4-6 11-6 15 0-4 6-11 6-15 0zM18 12l3.500-4v8z"/><circle cx="7.500" cy="11" r=".6"/>', bread: '<path d="M4 11c-2-4 2-6 8-6s10 2 8 6v8H4z"/><path d="M8.500 9l1.500 3M12.500 9l1.500 3"/>', knife: '<path d="M4 20 15 9M15 9c4-4 5-5 5-6-5 0-9 4-11 7z"/>', fork: '<path d="M12 21v-9M8 3v5a4 4 0 0 0 8 0V3M12 3v9"/>', coffee: '<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 10h2a2.500 2.500 0 0 1 0 5h-2M8 3v3M12 3v3"/>', wine: '<path d="M7 3h10c1 6-1 10-5 10S6 9 7 3zM12 13v7M8.500 20.500h7M7 8h10"/>', bottle: '<path d="M10 3h4v5c2 1.500 3 3 3 5v8H7v-8c0-2 1-3.500 3-5zM7 14h10"/>', surfboard: '<path d="M18.500 3c2.500 5-6.500 17-12 18C4 16 13 4 18.500 3zM17 5.500 8 19"/>', boat: '<path d="M3 15h18l-3 5H6zM12 15V3l7 9h-7M10 6l-5 6h5"/>', rain: '<path d="M7 14a4 4 0 0 1 .5-8 5.500 5.500 0 0 1 10.500 1.500 3.300 3.300 0 0 1-.5 6.500zM8.500 17l-1 3M12.500 17l-1 3M16.500 17l-1 3"/>', umbrella: '<path d="M3 12a9 9 0 0 1 18 0zM12 3v-.5M12 12v6.500a2 2 0 0 1-4 0"/>', train: '<rect x="6" y="3" width="12" height="14" rx="3"/><path d="M6 11h12M9 21l1.500-4M15 21l-1.500-4M9 14h.5M14.500 14h.5"/>', ticket: '<path d="M3 7h18v3.500a1.500 1.500 0 0 0 0 3V17H3v-3.500a1.500 1.500 0 0 0 0-3zM14 7v2M14 11v2M14 15v2"/>', suitcase: '<rect x="4" y="8" width="16" height="12" rx="1.500"/><path d="M9 8V4h6v4M8 8v12M16 8v12"/>', key: '<circle cx="7.500" cy="12" r="4"/><path d="M11.500 12H21v3.500M17.500 12v3"/>', bicycle: '<circle cx="6" cy="16" r="3.700"/><circle cx="18" cy="16" r="3.700"/><path d="M6 16l3.500-7h6L18 16M9.500 9l3 7H6M12.500 16l3-7L15 6h2.500M8 7h3"/>', house: '<path d="M4 11.500 12 4l8 7.500M6 10v10h12V10M10.500 20v-5.500h3V20"/>', shirt: '<path d="M8 4 3 7.500 5.500 12 7 11v9h10v-9l1.500 1L21 7.500 16 4l-4 4zM12 8v12"/>', shoe: '<path d="M3 8v9h18c0-3-2-4-5-4.500S11 11 10 7.500C8 9.500 5 9.500 3 8zM3 14.500h13"/>', glasses: '<path d="M3 9h18M4 9c0 5 1 6.500 3.500 6.500S11 13.500 11 9M13 9c0 4.500 1 6.500 3.500 6.500S20 14 20 9"/>', camera: '<path d="M3.500 8H8l1.500-3h5L16 8h4.500v11h-17z"/><circle cx="12" cy="13" r="3.500"/>', phone: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>', note: '<circle cx="7.500" cy="17.500" r="2.500"/><circle cx="17" cy="15.500" r="2.500"/><path d="M10 17.500V6l9.500-2v11.500"/>'
};
export const icon = (n, cls = '') => svg(P[n] || P.spark, { cls: 'ico ' + cls });
export const hasIcon = n => !!P[n];

/** Wordmark built from the same shapes as the tiles. */
export const WORDMARK = '<path d="M0 12h18a24 24 0 0 1 0 48H0z"/><path d="M48 60 71 12l23 48z"/><path d="M103 12h22v26a22 22 0 0 1-22 22z"/><path d="M134 12h34v12h-34zM134 30h27v12h-27zM134 48h34v12h-34z"/><path class="acc" d="M147 8 159 0h9l-9 8z"/><path d="M177 12h13l-3 30h-7z"/><circle class="acc" cx="183.500" cy="53" r="7"/>';
export const wordmark = () => svg(WORDMARK, { vb: '0 0 191 60', cls: 'wordmark', label: 'DAJÉ!' });
