// brain-viewer — trang xem TODO (brainstorms/) + OpenSpec changes/specs của of1-brain.
// Chạy: node server.js  →  http://localhost:8766   (đọc file trực tiếp mỗi request, không cache)
// Zero deps. Chỉ bind 127.0.0.1; chỉ đọc .md/.yaml trong brainstorms/, designs/, openspec/.

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { listBrainstorms, listChanges, listSpecs, resolveSafe } = require('./lib/parse');

const PORT = Number(process.env.PORT) || 8766;
const DEFAULT_ROOT = path.resolve(__dirname, '..', '..');
const INDEX = path.join(__dirname, 'public', 'index.html');

function send(res, status, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
}

function createServer(root = DEFAULT_ROOT) {
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (req.method !== 'GET') return send(res, 405, 'method not allowed');
      switch (url.pathname) {
        case '/':
        case '/index.html':
          return send(res, 200, fs.readFileSync(INDEX), 'text/html; charset=utf-8');
        case '/api/brainstorms':
          return send(res, 200, JSON.stringify(listBrainstorms(root)), 'application/json; charset=utf-8');
        case '/api/changes':
          return send(res, 200, JSON.stringify(listChanges(root)), 'application/json; charset=utf-8');
        case '/api/specs':
          return send(res, 200, JSON.stringify(listSpecs(root)), 'application/json; charset=utf-8');
        case '/api/file': {
          const abs = resolveSafe(root, url.searchParams.get('path'));
          if (!abs) return send(res, 403, 'forbidden');
          if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) return send(res, 404, 'not found');
          return send(res, 200, fs.readFileSync(abs, 'utf8'));
        }
        default:
          return send(res, 404, 'not found');
      }
    } catch (e) {
      return send(res, 500, String(e && e.message));
    }
  });
}

if (require.main === module) {
  const root = process.env.BRAIN_ROOT ? path.resolve(process.env.BRAIN_ROOT) : DEFAULT_ROOT;
  createServer(root).listen(PORT, '127.0.0.1', () => {
    console.log(`brain-viewer: http://localhost:${PORT}  (root: ${root})`);
  });
}

module.exports = { createServer };
