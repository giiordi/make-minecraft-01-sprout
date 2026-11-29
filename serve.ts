// A tiny static server for local play-testing (Node 22+, standard library only).
//   node serve.ts            → http://localhost:8080
//   PORT=9000 node serve.ts  → http://localhost:9000

import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./game/', import.meta.url));
const port = Number(process.env.PORT ?? 8080);

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  // Strip any leading ../ run before joining, then refuse anything that escaped game/.
  const path = join(root, normalize(rel).replace(/^(\.\.[/\\])+/, ''));
  if (!path.startsWith(root)) {
    res.writeHead(403, { 'content-type': 'text/plain' }).end('no');
    return;
  }
  let size = 0;
  try {
    size = statSync(path).size;
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
    return;
  }
  res.writeHead(200, {
    'content-type': TYPES[extname(path)] ?? 'application/octet-stream',
    'content-length': size,
    'cache-control': 'no-store',
  });
  createReadStream(path).pipe(res);
}).listen(port, () => {
  console.log(`Sproutbound is growing on http://localhost:${port}`);
});
