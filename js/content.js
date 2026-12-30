// Content packs: loading, validation, import (JSON / CSV) and duplicate detection.
import { norm, strip, cloze } from './text.js';
import { LEVELS, MODES } from './learn.js';

export const PACK_VERSION = 1;
export const TYPES = ['word', 'expression', 'sentence', 'grammar', 'verb', 'prompt'];
const LIMIT = { items: 3000, text: 400, list: 24 };
const SKILL = { word: 'vocab', expression: 'idioms', sentence: 'construction', grammar: 'grammar', verb: 'verbs', prompt: 'speaking' };
const txt = v => typeof v === 'string' || typeof v === 'number' ? String(v).normalize('NFC').replace(/\s+/g, ' ').replace(/(?<=\p{L})'/gu, '’').trim().slice(0, LIMIT.text) : '';
const list = v => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(';') : []).map(txt).filter(Boolean).slice(0, LIMIT.list);
export const keyOf = it => norm(it).replace(/^(?:il |lo |la |i |gli |le |l'|un |uno |una |un')/, '');
const hash = s => { let h = 5381; for (const c of s) h = (h * 33 ^ c.codePointAt(0)) >>> 0; return h.toString(36); };

/** Turn any loosely shaped object into a clean item, or explain why it can't be. */
export function cleanItem(raw, { custom = false } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'Not an object' };
  const it = txt(raw.it ?? raw.italian ?? raw.italiano), en = txt(raw.en ?? raw.english ?? raw.inglese);
  if (!it) return { error: 'Missing “it” (Italian)' };
  if (!en) return { error: `“${it}”: missing “en” (English)` };
  const words = strip(it).split(' ').length;
  let type = TYPES.includes(raw.type) ? raw.type : /\{[^}]+\}/.test(it) ? 'grammar' : words >= 5 || (words >= 3 && /[.?!]$/.test(it)) ? 'sentence' : 'word';
  if ((type === 'grammar' || type === 'verb') && !/\{[^}]+\}/.test(it)) {
    if (!custom) return { error: `“${it}”: ${type} items need the answer in {braces}` };
    type = words >= 3 ? 'sentence' : 'word';
  }
  const level = String(raw.level ?? '').toUpperCase().trim();
  const o = {
    id: txt(raw.id), type, it, en, level: LEVELS.includes(level) ? level : custom ? 'B1' : '', skill: SKILL[type],
    cat: txt(raw.cat ?? raw.category) || 'conv', accept: list(raw.accept ?? raw.alt ?? raw.alternatives), enAlt: list(raw.enAlt),
    ex: txt(raw.ex ?? raw.example), exEn: txt(raw.exEn ?? raw.exampleTranslation), note: txt(raw.note ?? raw.explanation),
    pos: txt(raw.pos), topic: txt(raw.topic), verb: txt(raw.verb), tense: txt(raw.tense), syn: txt(raw.syn), visual: txt(raw.visual),
    register: txt(raw.register), region: txt(raw.region), source: txt(raw.source), answers: list(raw.answers), distractors: list(raw.distractors),
    samples: list(raw.samples), tiles: list(raw.tiles), modes: list(raw.modes).filter(m => MODES.includes(m))
  };
  if (!o.level) return { error: `“${it}”: unknown level “${raw.level}”` };
  if (custom) { o.id = 'u-' + hash(type + '|' + norm(it)); o.custom = true; o.source ||= 'personal'; }
  if (!o.id) return { error: `“${it}”: missing id` };
  for (const k in o) if (o[k] === '' || (Array.isArray(o[k]) && !o[k].length)) delete o[k];
  if (o.type === 'word' && !o.pos) o.pos = /^(il|lo|la|i|gli|le|un|una|uno) |^l['’]/i.test(o.it) ? 'n' : /(are|ere|ire|arsi|ersi|irsi)$/.test(o.it) ? 'v' : 'x';
  return { item: o };
}

export function parseCSV(text) {
  const head = text.slice(0, (text.indexOf('\n') + 1 || text.length + 1) - 1);
  const count = c => head.split(c).length, sep = ['\t', ';', ','].reduce((a, b) => count(b) > count(a) ? b : a, ',');
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"' && !f) q = true;
    else if (c === sep) { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f.replace(/\r$/, '')); rows.push(row); }
  const clean = rows.filter(r => r.some(x => x.trim()));
  if (!clean.length) return [];
  const canon = { italian: 'it', italiano: 'it', english: 'en', inglese: 'en', category: 'cat', categoria: 'cat', livello: 'level', example: 'ex', esempio: 'ex', alt: 'accept', notes: 'note', exen: 'exEn', enalt: 'enAlt' };
  let keys = clean[0].map(h => { const k = h.trim().toLowerCase(); return canon[k] || k; });
  let data = clean.slice(1);
  if (!keys.includes('it') || !keys.includes('en')) { keys = ['it', 'en', 'level', 'cat', 'ex', 'exEn', 'note']; data = clean; }
  return data.map(r => Object.fromEntries(keys.map((k, i) => [k, (r[i] || '').trim()]).filter(x => x[1])));
}

/** Accepts a pack, a bare array, JSON wrapped in chat text, or CSV. */
export function parseImport(text) {
  const src = String(text || '').replace(/^\uFEFF/, '').trim();
  if (!src) return { error: 'Nothing to import yet.' };
  let data;
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(src), body = fenced ? fenced[1].trim() : src;
  const starts = [body.indexOf('{'), body.indexOf('[')].filter(i => i >= 0), start = starts.length ? Math.min(...starts) : -1;
  const looksJson = start >= 0 && (/^[{[]/.test(body) || /"it(?:alian)?"\s*:/.test(body));
  if (looksJson) {
    const end = Math.max(body.lastIndexOf('}'), body.lastIndexOf(']'));
    const cut = body.slice(start, end + 1);
    try { data = JSON.parse(cut); }
    catch {
      try { data = JSON.parse(cut.replace(/[“”]/g, '"').replace(/,\s*([}\]])/g, '$1')); }   // phones love smart quotes
      catch (e) { return { error: 'This looks like JSON, but it is incomplete or has a typo. Copy the whole block again, from the first { to the last }.', detail: e.message }; }
    }
    if (data.format === 'daje-backup') return { error: 'This is a progress backup, not a vocabulary pack. Restore it under Impostazioni → Backup.' };
    if (data.format && data.format !== 'daje-pack') return { error: `Unknown format “${txt(data.format)}”.` };
    if (Number(data.version) > PACK_VERSION) return { error: `This pack uses schema version ${Number(data.version)}. This app reads up to version ${PACK_VERSION}. Update the app first.` };
  } else {
    if (!/[,;\t]/.test(src)) return { error: 'I can read a DAJÉ! JSON pack or CSV rows such as: il mare, the sea' };
    data = { name: 'CSV', items: parseCSV(src) };
  }
  const raw = Array.isArray(data) ? data : data.items;
  if (!Array.isArray(raw)) return { error: 'The pack has no “items” list.' };
  if (raw.length > LIMIT.items) return { error: `That is ${raw.length} items. Import at most ${LIMIT.items} at a time.` };
  const items = [], problems = [];
  raw.forEach((r, i) => { const { item, error } = cleanItem(r, { custom: true }); item ? items.push(item) : problems.push(`#${i + 1} ${error}`); });
  if (!items.length) return { error: 'No usable items found.', problems };
  return { name: txt(data.name) || 'Pacchetto', items, problems };
}

export function markDuplicates(items, byId) {
  const seen = new Map(); for (const x of byId.values()) seen.set(x.type === 'prompt' ? 'p' + norm(x.en) : keyOf(x.it), x.id);
  return items.map(item => {
    const k = item.type === 'prompt' ? 'p' + norm(item.en) : keyOf(item.it), dup = seen.get(k) || null;
    if (!dup) seen.set(k, item.id);
    return { item, dup };
  });
}

export async function loadContent(get) {
  const index = await get('content/index.json');
  const [topics, cfg, ...packs] = await Promise.all([get('content/' + index.topics), get('content/rewards.json'), ...index.packs.map(p => get('content/' + p.file).catch(e => { console.warn('Pack skipped', p.file, e); return null; }))]);
  const items = [], problems = [], ids = new Set();
  for (const p of packs) {
    if (!p) continue;
    if (p.version > PACK_VERSION) { problems.push(p.id + ': newer schema'); continue; }
    for (const r of p.items) {
      const { item, error } = cleanItem(r);
      if (error) problems.push(error); else if (ids.has(item.id)) problems.push('Duplicate id ' + item.id); else { ids.add(item.id); items.push(item); }
    }
  }
  return { items, problems, topics: topics.topics, categories: index.categories, cfg };
}

export const AI_PROMPT = `You are my Italian tutor. Look back over our conversation and create a vocabulary pack for my practice app, DAJÉ!

Include 8–20 items, choosing what will help me SPEAK better:
• words and expressions I struggled to remember
• verbs I conjugated incorrectly
• grammar mistakes I made, as corrected sentences
• more natural ways to say things I said awkwardly
• useful expressions from the topics we discussed

Reply with ONE JSON code block and nothing else, in exactly this format:

{
  "format": "daje-pack",
  "version": 1,
  "name": "Short title for this conversation",
  "items": [
    {
      "type": "word",
      "it": "la marea",
      "en": "tide",
      "level": "B1",
      "cat": "mare",
      "accept": [],
      "ex": "Con l'alta {marea} le onde cambiano.",
      "exEn": "At high tide the waves change.",
      "note": "alta marea / bassa marea"
    },
    {
      "type": "sentence",
      "it": "Non ci vado da anni.",
      "en": "I haven't been there in years.",
      "level": "B1",
      "cat": "viaggi",
      "accept": ["sono anni che non ci vado"],
      "note": "Present tense + da, because it is still true."
    },
    {
      "type": "grammar",
      "it": "Ieri {sono} andato al mercato.",
      "en": "Yesterday I went to the market.",
      "level": "A2",
      "cat": "ieri",
      "distractors": ["ho", "sto", "siamo"],
      "note": "Andare takes essere."
    },
    {
      "type": "verb",
      "it": "Da bambino {andavo} al mare ogni estate.",
      "en": "As a child I used to go to the beach every summer.",
      "level": "A2",
      "cat": "storie",
      "verb": "andare",
      "tense": "imperfetto",
      "distractors": ["sono andato", "andrò", "andrei"],
      "note": "Repeated habit in the past."
    }
  ]
}

Rules:
• type is one of: word, expression, sentence, grammar, verb.
• level is one of: A1, A2, B1, B2, C1, C2.
• cat is one of: saluti, conv, espressioni, famiglia, cucina, ristorante, mare, meteo, viaggi, shopping, lavoro, moda, creativita, tech, musica, fitness, tempo, emozioni, cultura, ieri, domani, domande, storie, preferenze, piani, accordo. You may also invent a short personal category.
• Give nouns with their article. Give verbs in the infinitive when type is "word".
• In "ex", put {braces} around the target word. In "grammar" and "verb" items, put {braces} around the answer inside "it".
• "distractors" are exactly 3 wrong but tempting answers. They must be clearly wrong in that sentence.
• "accept" lists other correct Italian answers. Use [a|b] for alternatives, for example "sono [stanco|stanca]".
• "note" is one short explanation in English.
• Use natural, contemporary spoken Italian, and personalize the examples to what we talked about.
• Use straight double quotes and valid JSON.`;
