// Validates content and stamps sw.js with a hash of every shipped file, so installed apps notice the update.
// Usage: node tools/build.mjs        (no dependencies, no bundling)
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto';
import { loadContent } from '../js/content.js';
const root = new URL('..', import.meta.url).pathname.replace(/%20/g, ' '), rd = p => fs.readFileSync(path.join(root, p));
const c = await loadContent(async p => JSON.parse(rd(p)));
const cats = new Set(c.categories.map(x => x.id)), bad = [...c.problems];
for (const i of c.items) { if (!cats.has(i.cat)) bad.push(`${i.id}: unknown category ${i.cat}`); if (i.topic && !c.topics[i.topic]) bad.push(`${i.id}: unknown topic ${i.topic}`); if ((i.type === 'grammar' || i.type === 'verb') && (i.distractors || []).length !== 3) bad.push(`${i.id}: needs exactly 3 distractors`); }
if (bad.length) { console.error('Content problems:\n- ' + bad.join('\n- ')); process.exit(1); }
const sw = rd('sw.js').toString(), shell = [...sw.match(/const SHELL = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]).filter(f => f !== './');
for (const f of fs.readdirSync(path.join(root, 'js'))) if (!shell.includes('js/' + f)) { console.error(`js/${f} is missing from SHELL in sw.js`); process.exit(1); }
const h = createHash('sha256'); for (const f of [...shell, ...fs.readdirSync(path.join(root, 'content')).map(f => 'content/' + f)].sort()) h.update(f).update(rd(f));
h.update(sw.replace(/const VERSION = '.*'/, '')); const v = h.digest('hex').slice(0, 10);
fs.writeFileSync(path.join(root, 'sw.js'), sw.replace(/const VERSION = '.*'/, `const VERSION = '${v}'`));
const n = {}; c.items.forEach(i => n[i.level] = (n[i.level] || 0) + 1); console.log(`OK. ${c.items.length} items`, n, `version ${v}`);
