// Static server for the browser probes: http://localhost:5187/browser/<probe>.html
// The page's import map points "three" at node_modules/three (0.187.0).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.dirname(fileURLToPath(import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
http.createServer((req, res) => {
  if (req.method === 'POST' && req.url.startsWith('/result/')) {          // a probe page posts its JSON result here
    const name = path.basename(req.url.slice('/result/'.length)).replace(/[^\w.-]/g, '');
    let body = ''; req.on('data', (c) => { body += c; });
    req.on('end', () => { fs.writeFileSync(path.join(root, 'out', name + '.json'), body); res.writeHead(204); res.end(); console.log('saved out/' + name + '.json'); });
    return;
  }
  const url = decodeURIComponent(req.url.split('?')[0]);
  const file = path.resolve(root, '.' + url);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(5187, () => console.log('lab server on http://localhost:5187'));
