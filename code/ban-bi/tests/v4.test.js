// v4: a hit makes an explosion that throws the marbles far apart, so the extra (second) shot is a hard, long one.
const test = require('node:test');
const assert = require('node:assert/strict');
const { BB, playGame } = require('./helpers');

const P = () => BB.physics;
const G = () => BB.game;
const C = () => BB.CONFIG;
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

test('physics.blast pushes grounded marbles away from the centre, stronger when closer, none outside the radius', () => {
  const c = C();
  const mk = (id, x, y) => P().createBody({ id, x, y, r: c.marbleR });
  const near = mk('n', 520, 500);
  const mid = mk('m', 500, 500 - c.blastR / 2);
  const far = mk('f', 500 + c.blastR + 30, 500);
  const air = mk('a', 480, 500);
  air.z = 20;
  air.vz = 10;
  const world = { bodies: [near, mid, far, air], wind: { x: 0, y: 0 }, hole: c.hole };
  const ids = P().blast(world, { x: 500, y: 500 }, c, 1);
  assert.ok(near.vx > 0 && Math.abs(near.vy) < 1e-9, 'pushed straight out');
  assert.ok(mid.vy < 0, 'pushed up, away from the centre');
  assert.ok(Math.hypot(near.vx, near.vy) > Math.hypot(mid.vx, mid.vy), 'closer = stronger');
  assert.equal(far.vx, 0);
  assert.equal(air.vx, 0, 'a flying marble is not pushed');
  assert.deepEqual(ids.sort(), ['m', 'n']);
  assert.ok(Math.hypot(near.vx, near.vy) <= c.maxSpeed);
});

function hitShot(cfg, power = 0.6) {
  const g = playGame({ config: { windMax: 0, events: false, terrain: false, tremor: 0, holeFirst: false, ...cfg } });
  const me = G().placeBody(g, 0, 500, 500);
  const foe = G().placeBody(g, 1, 700, 500);
  G().shoot(g, { angle: 0, power });
  const turn = g.turn;
  G().simulateUntilRest(g);
  return { g, me: G().activeBody(g, 0), foe: G().activeBody(g, 1), turn };
}

test('a hit explodes: the two marbles end far apart, much farther than without the blast', () => {
  const on = hitShot({});
  const off = hitShot({ blast: false });
  assert.ok(on.g.log.some((l) => l.type === 'blast'), 'blast logged');
  assert.ok(gap(on.me, on.foe) > 2 * gap(off.me, off.foe), `${gap(on.me, on.foe)} vs ${gap(off.me, off.foe)}`);
  assert.ok(gap(on.me, on.foe) > 300, `the second shot must be a long one (${gap(on.me, on.foe)})`);
  assert.equal(on.g.turn, 0, 'still an extra turn after a hit');
});

test('a harder hit makes a bigger explosion', () => {
  const k = (r) => r.g.log.find((l) => l.type === 'blast').k;
  const soft = hitShot({}, 0.4);
  const hard = hitShot({}, 0.9);
  assert.ok(k(hard) > k(soft), `k ${k(hard)} vs ${k(soft)}`);
  assert.ok(k(soft) >= C().blastMinK && k(hard) <= 1);
});

test('only the first hit of a shot explodes', () => {
  const g = playGame();
  G().placeBody(g, 0, 400, 500);
  const foe = G().placeBody(g, 1, 560, 500);
  // a second enemy marble right behind the first: chain collisions, still one blast
  const extra = P().createBody({ id: 'x', x: 590, y: 500, r: C().marbleR, owner: 1, idx: 1 });
  g.world.bodies.push(extra);
  G().shoot(g, { angle: 0, power: 0.7 });
  G().simulateUntilRest(g);
  assert.equal(g.log.filter((l) => l.type === 'blast').length, 1);
  assert.ok(foe);
});

test('no blast when the shooter only touches its own marbles or nothing', () => {
  const g = playGame();
  G().placeBody(g, 0, 400, 500);
  G().placeBody(g, 1, 400, 900);
  G().shoot(g, { angle: 0, power: 0.5 });
  G().simulateUntilRest(g);
  assert.ok(!g.log.some((l) => l.type === 'blast'));
});

test('the blast throws a nearby bystander off the collision line (only the blast can move it)', () => {
  const g = playGame();
  G().placeBody(g, 0, 400, 500);
  G().placeBody(g, 1, 560, 500);
  const by = P().createBody({ id: 'z', x: 550, y: 590, r: C().marbleR, owner: 1, idx: 1 });
  g.world.bodies.push(by);
  G().shoot(g, { angle: 0, power: 0.5 });
  G().simulateUntilRest(g);
  assert.ok(by.y > 620, `bystander pushed away (y ${by.y})`);
});

test('the blast can knock a marble out of the hole', () => {
  const g = playGame();
  const h = C().hole;
  const me = G().placeBody(g, 0, h.x + 200, h.y);
  const foe = G().placeBody(g, 1, h.x + 60, h.y);
  const inHole = P().createBody({ id: 'y', x: h.x, y: h.y, r: C().marbleR, owner: 1, idx: 1 });
  inHole.inHole = true;
  g.world.bodies.push(inHole);
  G().shoot(g, { angle: Math.PI, power: 0.5 });
  G().simulateUntilRest(g);
  assert.ok(gap(inHole, h) > h.r, 'thrown out of the hole');
});

test('tick returns a blast event for the renderer', () => {
  const g = playGame();
  G().placeBody(g, 0, 500, 500);
  G().placeBody(g, 1, 560, 500);
  G().shoot(g, { angle: 0, power: 0.5 });
  let ev = null;
  for (let i = 0; i < 2000 && !ev; i++) ev = G().tick(g).find((e) => e.type === 'blast');
  assert.ok(ev && ev.r === C().blastR && ev.k > 0 && ev.k <= 1);
});

test('review M1: the shooter blown into the hole by its own blast earns no hole power', () => {
  const g = playGame();
  const h = C().hole;
  // shooter comes from the hole side; the blast throws it straight back into the hole
  G().placeBody(g, 0, h.x + 60, h.y);
  G().placeBody(g, 1, h.x + 140, h.y);
  G().shoot(g, { angle: 0, power: 0.35 });
  G().simulateUntilRest(g);
  assert.ok(g.log.some((l) => l.type === 'blast'));
  assert.ok(!g.log.some((l) => l.type === 'holePower'), 'no power from being blown in');
});

test('review L3: a marble knocked off the start line is no longer flagged atStart', () => {
  const g = playGame();
  const x = C().startLineX;
  const me = G().placeBody(g, 0, x - 200, 500);
  G().placeBody(g, 1, 1200, 300);
  const foe = G().activeBody(g, 1);
  Object.assign(foe, { x, y: 500 });
  foe.atStart = true;
  G().shoot(g, { angle: 0, power: 0.5 });
  G().simulateUntilRest(g);
  assert.ok(Math.abs(foe.x - x) > 5);
  assert.equal(foe.atStart, false);
  assert.ok(me);
});
