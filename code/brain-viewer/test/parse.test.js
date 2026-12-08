const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const {
  parseTodos, extractSection, taskProgress, resolveSafe, listBrainstorms, listChanges, listSpecs,
} = require('../lib/parse');

test('parseTodos reads only the TODO section, with status, tags and children', () => {
  const md = [
    '# title',
    '- [ ] not a todo (outside section)',
    '## TODO (dev)',
    '- [x] [bill,+ui] Done item ✅ shipped',
    '- [ ] [overview] **Open** item',
    '    continuation detail line',
    '    - [x] B1 — sub done',
    '    - [ ] B2 — sub open',
    '- [ ] plain item without tag',
    '<!-- comment -->',
    '## Summary (AI)',
    '- [ ] not a todo either',
  ].join('\n');
  const todos = parseTodos(md);
  assert.equal(todos.length, 3);
  assert.deepEqual(todos[0], { done: true, tags: ['bill', '+ui'], text: 'Done item ✅ shipped', detail: '', line: 4, children: [] });
  assert.equal(todos[1].done, false);
  assert.deepEqual(todos[1].tags, ['overview']);
  assert.equal(todos[1].text, '**Open** item');
  assert.equal(todos[1].detail, 'continuation detail line');
  assert.equal(todos[1].children.length, 2);
  assert.equal(todos[1].children[0].done, true);
  assert.equal(todos[1].children[1].text, 'B2 — sub open');
  assert.deepEqual(todos[2].tags, []);
});

test('parseTodos returns [] when there is no TODO section', () => {
  assert.deepEqual(parseTodos('# x\n- [ ] a\n'), []);
});

test('parseTodos accepts "## TODO" without suffix and uppercase X', () => {
  const t = parseTodos('## TODO\n- [X] a\n');
  assert.equal(t.length, 1);
  assert.equal(t[0].done, true);
});

test('extractSection returns body of a heading until next ## heading', () => {
  const md = '## TODO (dev)\n- [ ] a\n## Summary (AI)\n| a | b |\n|---|---|\n## Other\nx';
  assert.equal(extractSection(md, /^##\s+Summary/i), '| a | b |\n|---|---|');
  assert.equal(extractSection(md, /^##\s+Missing/i), '');
});

test('taskProgress counts checkboxes', () => {
  assert.deepEqual(taskProgress('- [x] a\n- [ ] b\n  - [X] c\ntext'), { done: 2, total: 3 });
  assert.deepEqual(taskProgress(''), { done: 0, total: 0 });
});

test('resolveSafe allows md/yaml under allowed dirs only', () => {
  const root = path.resolve('/tmp/brain');
  assert.equal(resolveSafe(root, 'brainstorms/of1-tms/mchien.md'), path.join(root, 'brainstorms', 'of1-tms', 'mchien.md'));
  assert.equal(resolveSafe(root, 'openspec/changes/x/.openspec.yaml'), path.join(root, 'openspec', 'changes', 'x', '.openspec.yaml'));
  assert.equal(resolveSafe(root, '../secret.md'), null);
  assert.equal(resolveSafe(root, 'brainstorms/../../etc/passwd.md'), null);
  assert.equal(resolveSafe(root, 'secrets.example.env'), null);
  assert.equal(resolveSafe(root, 'code/brain-viewer/server.js'), null);
  assert.equal(resolveSafe(root, 'README.md'), null);
  assert.equal(resolveSafe(root, ''), null);
});

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brainv-'));
  const w = (rel, content) => {
    const p = path.join(root, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content);
  };
  w('brainstorms/CLAUDE.md', '# rules');
  w('brainstorms/setup.md', '## TODO (dev)\n- [ ] setup a\n');
  w('brainstorms/of1-tms/mchien.md', '## TODO (dev)\n- [x] a\n- [ ] b\n## Summary (AI)\n| x | `openspec/changes/company-hierarchy/` |\n');
  w('brainstorms/of1-tms/overview.md', '# overview');
  w('openspec/changes/company-hierarchy/.openspec.yaml', 'schema: spec-driven\ncreated: 2026-12-07\n');
  w('openspec/changes/company-hierarchy/proposal.md', '## Why');
  w('openspec/changes/company-hierarchy/tasks.md', '- [x] 1\n- [ ] 2\n');
  w('openspec/changes/company-hierarchy/specs/company-hierarchy/spec.md', '## ADDED');
  w('openspec/changes/archive/2026-11-01-old/proposal.md', '## Why');
  w('openspec/specs/of1-tms/bill/spec.md', '# bill');
  w('openspec/specs/of1-tms/overview.md', '# ov');
  return root;
}

test('listBrainstorms groups by project, skips CLAUDE.md and overview.md, counts todos', () => {
  const root = fixture();
  const list = listBrainstorms(root);
  const byPath = Object.fromEntries(list.map((b) => [b.path, b]));
  assert.ok(!byPath['brainstorms/CLAUDE.md']);
  assert.ok(!byPath['brainstorms/of1-tms/overview.md']);
  assert.equal(byPath['brainstorms/setup.md'].project, '(root)');
  const m = byPath['brainstorms/of1-tms/mchien.md'];
  assert.equal(m.project, 'of1-tms');
  assert.deepEqual([m.open, m.done], [1, 1]);
  assert.equal(m.todos.length, 2);
  assert.ok(m.summary.includes('company-hierarchy'));
  assert.equal(m.overview, 'brainstorms/of1-tms/overview.md');
});

test('listChanges lists active then archived changes with files, progress and refs', () => {
  const root = fixture();
  const list = listChanges(root);
  assert.equal(list[0].name, 'company-hierarchy');
  assert.equal(list[0].archived, false);
  assert.equal(list[0].created, '2026-12-07');
  assert.deepEqual(list[0].progress, { done: 1, total: 2 });
  assert.deepEqual(list[0].files, [
    'openspec/changes/company-hierarchy/proposal.md',
    'openspec/changes/company-hierarchy/specs/company-hierarchy/spec.md',
    'openspec/changes/company-hierarchy/tasks.md',
  ]);
  assert.deepEqual(list[0].refs, ['brainstorms/of1-tms/mchien.md']);
  assert.equal(list[1].name, '2026-11-01-old');
  assert.equal(list[1].archived, true);
  assert.deepEqual(list[1].progress, { done: 0, total: 0 });
});

test('listSpecs lists main spec markdown files', () => {
  const root = fixture();
  assert.deepEqual(listSpecs(root), ['openspec/specs/of1-tms/bill/spec.md', 'openspec/specs/of1-tms/overview.md']);
});
