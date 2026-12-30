// Text normalisation and answer checking. Pure functions, no DOM.
export const strip = s => String(s ?? '').replace(/[{}]/g, '');
export const norm = s => strip(s).normalize('NFC').toLowerCase()
  .replace(/[’‘`´]/g, "'").replace(/[.,!?;:…"“”«»()\/–—-]/g, ' ')
  .replace(/\s+/g, ' ').replace(/' /g, "'").trim();
export const deaccent = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// "perche'" is a common keyboard substitute for "perché"
const loose = s => deaccent(s).replace(/'(?=\s|$)/g, '').replace(/([aeiou])'(?=[a-z])/g, '$1 ').trim();

/** Expand "[a|b]" choices and "(optional )" parts into every plain string. */
export function expand(pattern) {
  const m = /\[([^\]]*)\]|\(([^)]*)\)/.exec(pattern);
  if (!m) return [pattern.replace(/\s+/g, ' ').trim()];
  const parts = m[1] !== undefined ? m[1].split('|') : ['', m[2]];
  return parts.flatMap(p => expand(pattern.slice(0, m.index) + p + pattern.slice(m.index + m[0].length)));
}

const ART = /^(?:il |lo |la |i |gli |le |un |uno |una |l'|un')/;
const splitArt = s => { const m = ART.exec(s); return m ? [m[0].trim(), s.slice(m[0].length)] : ['', s]; };
const PRON = /^(?:io|tu|noi|voi) (?=\S)/;
const dropPron = s => s.replace(PRON, '').replace(/ io /g, ' ');

export function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}

export const answersFor = item => [...new Set([item.it, ...(item.accept || [])].flatMap(p => expand(strip(p))).filter(Boolean))];

/**
 * @returns {{ok:boolean, grade:'exact'|'accent'|'article'|'typo'|'wrong', best:string}}
 * `best` is the accepted answer closest to what was typed.
 */
export function check(input, targets, { articles = false, typos = false, lexicon = null } = {}) {
  const x = norm(input);
  const best = targets.length > 1
    ? targets.reduce((a, t) => { const n = distance(norm(t), x); return n < a[1] ? [t, n] : a; }, [targets[0], Infinity])[0]
    : targets[0];
  if (!x) return { ok: false, grade: 'wrong', best: targets[0] };
  const N = targets.map(norm);
  const hit = (fn, grade) => { const v = fn(x); const i = N.findIndex(t => fn(t) === v); return i < 0 ? null : { ok: true, grade, best: targets[i] }; };
  let r = hit(s => s, 'exact') || hit(dropPron, 'exact') || hit(loose, 'accent') || hit(s => loose(dropPron(s)), 'accent');
  if (r) return r;
  if (articles) {
    const [xa, xw] = splitArt(x);
    const i = N.findIndex(t => loose(splitArt(t)[1]) === loose(xw));
    if (i >= 0) return { ok: true, grade: xa ? 'article' : 'exact', best: targets[i] };
  }
  if (typos) {
    const xs = loose(dropPron(x)).split(' ');
    for (let i = 0; i < N.length; i++) {
      const ts = loose(dropPron(N[i])).split(' ');
      if (ts.length !== xs.length) continue;
      const diff = ts.map((t, k) => k).filter(k => ts[k] !== xs[k]);
      if (diff.length !== 1) continue;
      const [a, b] = [ts[diff[0]], xs[diff[0]]];
      // Endings carry grammar in Italian, so a slip there is never treated as a typo.
      if (a.length >= 5 && a.slice(-2) === b.slice(-2) && distance(a, b) === 1 && !(lexicon && lexicon.has(b)))
        return { ok: true, grade: 'typo', best: targets[i] };
    }
  }
  return { ok: false, grade: 'wrong', best };
}

/** Split a sentence into word tiles, hiding capitals and punctuation that would give the order away. */
export function tokens(it) {
  const w = strip(it).replace(/['‘`´]/g, '’').replace(/[.,!?;:…"“”«»–—]/g, ' ').split(/\s+/).filter(Boolean);
  if (w.length) w[0] = w[0][0].toLowerCase() + w[0].slice(1);
  return w;
}

/** Cloze parts for any item that marks its target with braces. */
export function cloze(item) {
  const own = item.type === 'grammar' || item.type === 'verb';
  let src = own ? item.it : item.ex;
  if (!src) return null;
  if (!/\{[^}]+\}/.test(src)) {
    const w = strip(item.it).replace(/[.!?…]+$/, '');
    const i = src.toLowerCase().indexOf(w.toLowerCase());
    if (i < 0 || own) return null;
    src = src.slice(0, i) + '{' + src.slice(i, i + w.length) + '}' + src.slice(i + w.length);
  }
  const m = /^(.*?)\{([^}]+)\}(.*)$/s.exec(src);
  return { before: m[1], answer: m[2], after: m[3].replace(/[{}]/g, ''), en: own ? item.en : item.exEn || '', full: strip(src) };
}
