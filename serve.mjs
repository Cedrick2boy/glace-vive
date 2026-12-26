// Serveur local pour l'essai à l'écran : npm start, puis http://localhost:8080
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import path from 'node:path';
const root = path.dirname(new URL(import.meta.url).pathname), T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript' };
http.createServer(async (q, r) => { const f = path.join(root, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/\/$/, '/index.html')); try { if (!f.startsWith(root)) throw 0; const b = await readFile(f); r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(process.env.PORT || 8080, 'localhost', () => console.log('http://localhost:8080'));
