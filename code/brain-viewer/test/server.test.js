const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { createServer } = require('../server');

let server; let base;

before(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brainv-srv-'));
  fs.mkdirSync(path.join(root, 'brainstorms', 'p'), { recursive: true });
  fs.writeFileSync(path.join(root, 'brainstorms', 'p', 'u.md'), '## TODO (dev)\n- [ ] a\n');
  fs.writeFileSync(path.join(root, 'secrets.env'), 'TOKEN=x');
  server = createServer(root);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

test('GET / serves the HTML page', async () => {
  const res = await fetch(`${base}/`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/html/);
});

test('GET /api/brainstorms returns parsed todos', async () => {
  const res = await fetch(`${base}/api/brainstorms`);
  const body = await res.json();
  assert.equal(body[0].path, 'brainstorms/p/u.md');
  assert.equal(body[0].todos[0].text, 'a');
});

test('GET /api/changes and /api/specs return arrays even without openspec/', async () => {
  assert.deepEqual(await (await fetch(`${base}/api/changes`)).json(), []);
  assert.deepEqual(await (await fetch(`${base}/api/specs`)).json(), []);
});

test('GET /api/file returns allowed markdown', async () => {
  const res = await fetch(`${base}/api/file?path=brainstorms/p/u.md`);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /TODO/);
});

test('GET /api/file rejects paths outside allowed dirs', async () => {
  for (const p of ['secrets.env', '../x.md', 'brainstorms/../secrets.env']) {
    const res = await fetch(`${base}/api/file?path=${encodeURIComponent(p)}`);
    assert.equal(res.status, 403, p);
  }
});

test('GET /api/file returns 404 for missing allowed file', async () => {
  const res = await fetch(`${base}/api/file?path=brainstorms/p/missing.md`);
  assert.equal(res.status, 404);
});
