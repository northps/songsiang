import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
createServer(async (q, r) => {
  const p = normalize(decodeURIComponent(q.url.split('?')[0]));
  const f = join('dist', p.endsWith(sep) ? join(p, 'index.html') : p);
  try { if (!f.startsWith('dist')) throw 0; const b = await readFile(f); r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(b); } catch { r.writeHead(404); r.end(); }
}).listen(4173, '127.0.0.1', () => console.log('http://localhost:4173'));
