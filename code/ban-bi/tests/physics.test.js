const test = require('node:test');
const assert = require('node:assert/strict');
const { BB } = require('./helpers');

const P = () => BB.physics;
const cfg = (over = {}) => ({ ...BB.CONFIG, ...over });

function run(world, c, maxSteps = 120 * 30) {
  const events = [];
  for (let i = 0; i < maxSteps; i++) {
    events.push(...P().stepWorld(world, c.dt, c));
    if (P().isAtRest(world, c)) break;
  }
  return events;
}

test('friction stops a rolling marble after v^2 / 2a', () => {
  const c = cfg({ windMax: 0 });
  const b = P().createBody({ id: 'a', x: 100, y: 300, r: c.marbleR });
  b.vx = 400;
  const w = { bodies: [b], wind: { x: 0, y: 0 } };
  run(w, c);
  const expected = (400 * 400) / (2 * c.friction);
  assert.ok(Math.abs(b.x - 100 - expected) / expected < 0.03, `rolled ${b.x - 100}, expected ~${expected}`);
  assert.equal(b.vx, 0);
  assert.equal(b.vy, 0);
});

test('wind pushes a moving marble but not one marked ignoreWind', () => {
  const c = cfg();
  const a = P().createBody({ id: 'a', x: 100, y: 200, r: c.marbleR });
  const b = P().createBody({ id: 'b', x: 100, y: 400, r: c.marbleR });
  a.vx = b.vx = 500;
  b.ignoreWind = true;
  const w = { bodies: [a, b], wind: { x: 0, y: 60 } };
  run(w, c);
  assert.ok(a.y > 200 + 5, `wind should drift a, y=${a.y}`);
  assert.equal(b.y, 400);
});

test('a marble at rest is not moved by wind', () => {
  const c = cfg();
  const a = P().createBody({ id: 'a', x: 300, y: 300, r: c.marbleR });
  const w = { bodies: [a], wind: { x: 60, y: 0 } };
  for (let i = 0; i < 120; i++) P().stepWorld(w, c.dt, c);
  assert.equal(a.x, 300);
});

test('head-on elastic collision transfers velocity and emits a collide event', () => {
  const c = cfg({ friction: 0, restitution: 1, windMax: 0 });
  const a = P().createBody({ id: 'a', x: 100, y: 300, r: 10 });
  const b = P().createBody({ id: 'b', x: 200, y: 300, r: 10 });
  a.vx = 300;
  const w = { bodies: [a, b], wind: { x: 0, y: 0 } };
  const events = [];
  for (let i = 0; i < 60; i++) events.push(...P().stepWorld(w, c.dt, c));
  const hit = events.find((e) => e.type === 'collide');
  assert.ok(hit, 'collide event');
  assert.deepEqual([hit.a, hit.b].sort(), ['a', 'b']);
  assert.ok(Math.abs(a.vx) < 1e-6);
  assert.ok(Math.abs(b.vx - 300) < 1e-6);
});

test('restitution below 1 loses energy in a collision', () => {
  const c = cfg({ friction: 0, restitution: 0.9, windMax: 0 });
  const a = P().createBody({ id: 'a', x: 100, y: 300, r: 10 });
  const b = P().createBody({ id: 'b', x: 200, y: 300, r: 10 });
  a.vx = 300;
  const w = { bodies: [a, b], wind: { x: 0, y: 0 } };
  for (let i = 0; i < 60; i++) P().stepWorld(w, c.dt, c);
  assert.ok(Math.abs(a.vx - 15) < 1e-6, `a.vx=${a.vx}`);
  assert.ok(Math.abs(b.vx - 285) < 1e-6, `b.vx=${b.vx}`);
});

test('walls bounce marbles back inside the field', () => {
  const c = cfg({ windMax: 0 });
  const a = P().createBody({ id: 'a', x: c.field.w - 30, y: 300, r: c.marbleR });
  a.vx = 600;
  const w = { bodies: [a], wind: { x: 0, y: 0 } };
  run(w, c);
  assert.ok(a.x <= c.field.w - a.r + 1e-9);
  assert.ok(a.x >= a.r);
});

test('a slow marble is captured by the hole, a fast one rolls over', () => {
  const c = cfg({ windMax: 0 });
  const h = c.hole;
  const slow = P().createBody({ id: 's', x: h.x - 60, y: h.y, r: c.marbleR });
  slow.vx = Math.sqrt(2 * c.friction * 60); // would stop exactly on the hole
  const w1 = { bodies: [slow], wind: { x: 0, y: 0 }, hole: h };
  const ev1 = run(w1, c);
  assert.ok(ev1.some((e) => e.type === 'hole' && e.id === 's'));
  assert.equal(slow.x, h.x);
  assert.equal(slow.y, h.y);

  const fast = P().createBody({ id: 'f', x: h.x - 60, y: h.y, r: c.marbleR });
  fast.vx = 700;
  const w2 = { bodies: [fast], wind: { x: 0, y: 0 }, hole: h };
  const ev2 = run(w2, c);
  assert.ok(!ev2.some((e) => e.type === 'hole'));
});

test('a marble shot out of the hole is not recaptured until it has left it', () => {
  const c = cfg({ windMax: 0 });
  const h = c.hole;
  const b = P().createBody({ id: 'b', x: h.x, y: h.y, r: c.marbleR });
  b.holeImmune = true;
  b.vx = 60; // very weak: stays near the hole
  const w = { bodies: [b], wind: { x: 0, y: 0 }, hole: h };
  const ev = run(w, c);
  assert.ok(!ev.some((e) => e.type === 'hole'));
});

test('no tunneling at max speed', () => {
  const c = cfg({ windMax: 0 });
  const a = P().createBody({ id: 'a', x: 100, y: 300, r: c.marbleR });
  const b = P().createBody({ id: 'b', x: 160, y: 300, r: c.marbleR });
  a.vx = c.maxSpeed;
  const w = { bodies: [a, b], wind: { x: 0, y: 0 } };
  const ev = run(w, c);
  assert.ok(ev.some((e) => e.type === 'collide'));
  assert.ok(b.x > 160);
});
