// Tiny local server for trying the app: node tools/serve.mjs [port]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(decodeURIComponent(new URL('..', import.meta.url).pathname)), port = +process.argv[2] || 8080;
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png' };
http.createServer((q, r) => {
  let p = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html';
  if (!p.startsWith(root)) { r.writeHead(403).end(); return; }
  fs.readFile(p, (e, d) => e ? r.writeHead(404).end('Not found') : r.writeHead(200, { 'content-type': (T[p.split('.').pop()] || 'application/octet-stream') + '; charset=utf-8', 'cache-control': 'no-cache' }).end(d));
}).listen(port, '127.0.0.1', () => console.log(`DAJÉ! → http://localhost:${port}`));
