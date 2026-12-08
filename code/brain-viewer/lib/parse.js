// Pure parsers + file listing for brain-viewer. Zero deps.
const fs = require('node:fs');
const path = require('node:path');

const ALLOWED_DIRS = ['brainstorms', 'designs', 'openspec'];
const ALLOWED_EXT = ['.md', '.yaml', '.yml'];
const ITEM_RE = /^(\s*)[-*]\s+\[([ xX])\]\s+(.*)$/;
const TAGS_RE = /^((?:\[[^\]]+\]\s*)+)/;
const SKIP_BRAINSTORM = new Set(['CLAUDE.md', 'overview.md']);

const toPosix = (p) => p.split(path.sep).join('/');

/** Body of the first `## ...` heading matching `headingRe`, up to the next `## ` heading (trimmed). */
function extractSection(md, headingRe) {
  const lines = md.split(/\r?\n/);
  const start = lines.findIndex((l) => headingRe.test(l));
  if (start < 0) return '';
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^##\s/.test(lines[i])) { end = i; break; }
  }
  return lines.slice(start + 1, end).join('\n').trim();
}

/** Checkbox items inside `## TODO...`; nested items become children, plain indented lines become detail. */
function parseTodos(md) {
  const lines = md.split(/\r?\n/);
  const start = lines.findIndex((l) => /^##\s+TODO\b/i.test(l));
  if (start < 0) return [];
  const todos = [];
  let parent = null; // { item, indent }
  let last = null;
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (/^##\s/.test(line)) break;
    const m = ITEM_RE.exec(line);
    if (m) {
      const indent = m[1].replace(/\t/g, '    ').length;
      let text = m[3].trim();
      let tags = [];
      const t = TAGS_RE.exec(text);
      if (t) {
        tags = t[1].match(/\[([^\]]+)\]/g).flatMap((s) => s.slice(1, -1).split(',')).map((s) => s.trim()).filter(Boolean);
        text = text.slice(t[1].length).trim();
      }
      const item = { done: m[2] !== ' ', tags, text, detail: '', line: i + 1, children: [] };
      if (parent && indent > parent.indent) {
        parent.item.children.push(item);
      } else {
        todos.push(item);
        parent = { item, indent };
      }
      last = item;
      continue;
    }
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('<!--')) continue;
    if (last && /^\s+/.test(line)) last.detail = last.detail ? `${last.detail}\n${trimmed}` : trimmed;
  }
  return todos;
}

function taskProgress(md) {
  let done = 0; let total = 0;
  for (const line of md.split(/\r?\n/)) {
    const m = ITEM_RE.exec(line);
    if (!m) continue;
    total++;
    if (m[2] !== ' ') done++;
  }
  return { done, total };
}

/** Absolute path for a repo-relative path, or null if outside allowed dirs / extensions. */
function resolveSafe(root, rel) {
  if (!rel || typeof rel !== 'string') return null;
  const abs = path.resolve(root, rel);
  const relBack = path.relative(root, abs);
  if (!relBack || relBack.startsWith('..') || path.isAbsolute(relBack)) return null;
  const top = relBack.split(path.sep)[0];
  if (!ALLOWED_DIRS.includes(top)) return null;
  if (!ALLOWED_EXT.includes(path.extname(abs).toLowerCase())) return null;
  return abs;
}

function walk(dir, filter, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, filter, out);
    else if (filter(p, e.name)) out.push(p);
  }
  return out;
}

const read = (p) => fs.readFileSync(p, 'utf8');

function listBrainstorms(root) {
  const base = path.join(root, 'brainstorms');
  return walk(base, (p, name) => name.endsWith('.md') && !SKIP_BRAINSTORM.has(name)).map((abs) => {
    const md = read(abs);
    const rel = toPosix(path.relative(root, abs));
    const dir = path.dirname(abs);
    const project = dir === base ? '(root)' : toPosix(path.relative(base, dir));
    const todos = parseTodos(md);
    const overviewAbs = path.join(dir, 'overview.md');
    return {
      path: rel,
      project,
      name: path.basename(abs, '.md'),
      todos,
      open: todos.filter((t) => !t.done).length,
      done: todos.filter((t) => t.done).length,
      summary: extractSection(md, /^##\s+Summary/i),
      overview: dir !== base && fs.existsSync(overviewAbs) ? toPosix(path.relative(root, overviewAbs)) : null,
      mtime: fs.statSync(abs).mtimeMs,
    };
  });
}

function changeInfo(root, dir, name, archived, brainstormTexts) {
  const files = walk(dir, (p, n) => n.endsWith('.md')).map((p) => toPosix(path.relative(root, p)));
  const tasksAbs = path.join(dir, 'tasks.md');
  const metaAbs = path.join(dir, '.openspec.yaml');
  const created = fs.existsSync(metaAbs) ? ((/^created:\s*(\S+)/m.exec(read(metaAbs)) || [])[1] || null) : null;
  const needle = `changes/${name}`;
  return {
    name,
    archived,
    created,
    files,
    progress: fs.existsSync(tasksAbs) ? taskProgress(read(tasksAbs)) : { done: 0, total: 0 },
    refs: brainstormTexts.filter((b) => b.text.includes(needle)).map((b) => b.path),
  };
}

function listChanges(root) {
  const base = path.join(root, 'openspec', 'changes');
  if (!fs.existsSync(base)) return [];
  const brainstormTexts = walk(path.join(root, 'brainstorms'), (p, n) => n.endsWith('.md'))
    .map((abs) => ({ path: toPosix(path.relative(root, abs)), text: read(abs) }));
  const dirs = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort() : []);
  const active = dirs(base).filter((n) => n !== 'archive').map((n) => changeInfo(root, path.join(base, n), n, false, brainstormTexts));
  const archive = dirs(path.join(base, 'archive')).reverse().map((n) => changeInfo(root, path.join(base, 'archive', n), n, true, brainstormTexts));
  return [...active, ...archive];
}

function listSpecs(root) {
  return walk(path.join(root, 'openspec', 'specs'), (p, n) => n.endsWith('.md')).map((p) => toPosix(path.relative(root, p)));
}

module.exports = { parseTodos, extractSection, taskProgress, resolveSafe, listBrainstorms, listChanges, listSpecs, ALLOWED_DIRS };
