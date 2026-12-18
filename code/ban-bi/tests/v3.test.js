// v3: terrain (hills + sinkholes), traditional flick with hand tremor, hand techniques (straight / curve / lob).
const test = require('node:test');
const assert = require('node:assert/strict');
const { BB, powerFor, playGame } = require('./helpers');

const P = () => BB.physics;
const G = () => BB.game;
const T = () => BB.terrain;
const C = () => BB.CONFIG;

function roll(world, c, maxSteps = 120 * 90) {
  const ev = [];
  for (let i = 0; i < maxSteps; i++) {
    ev.push(...P().stepWorld(world, c.dt, c));
    if (P().isAtRest(world)) return { ev, steps: i };
  }
  return { ev, steps: maxSteps };
}
const flat = () => ({ x: 0, y: 0 });
const FAR_HOLE = { x: 1500, y: 950, r: 20, captureSpeed: 260 }; // a hole in play = normal turns (terrain is off during the lag)
const hillAt = (x, y, a = 60, s = 120) => ({ hills: [{ x, y, a, s }], sinks: [] });

// ---------- terrain generation ----------
test('terrain is generated from the seed, with hills and sinkholes, keeping key areas clear', () => {
  const c = C();
  const a = T().generate(c, BB.rng.create(5));
  const b = T().generate(c, BB.rng.create(5));
  assert.deepEqual(a, b, 'deterministic');
  assert.ok(a.hills.length >= 3 && a.sinks.length >= 2);
  for (const s of a.sinks) {
    assert.ok(Math.hypot(s.x - c.hole.x, s.y - c.hole.y) > 180, 'sinkhole too close to the hole');
    assert.ok(Math.abs(s.x - c.startLineX) > 120, 'sinkhole on the start line');
    assert.ok(s.y < c.lagOriginsY[0] - 60 || s.y > c.lagOriginsY[1] + 60, 'sinkhole in the lag lane');
  }
});

test('a game has terrain unless it is switched off', () => {
  assert.ok(G().createGame({ seed: 2 }).world.terrain.hills.length > 0);
  assert.equal(G().createGame({ seed: 2, config: { terrain: false } }).world.terrain, null);
});

// ---------- slopes ----------
test('rolling past a hill bends the path away from the hill top', () => {
  const c = { ...C(), windMax: 0 };
  const b = P().createBody({ id: 'b', x: 200, y: 470, r: c.marbleR });
  b.vx = 600;
  roll({ bodies: [b], wind: flat(), hole: FAR_HOLE, terrain: hillAt(500, 530) }, c);
  assert.ok(b.y < 470 - 5, `pushed away (north) from the hill, y=${b.y}`);
});

test('rolling uphill stops sooner than on flat ground', () => {
  const c = { ...C(), windMax: 0 };
  const a = P().createBody({ id: 'a', x: 200, y: 500, r: c.marbleR });
  const b = P().createBody({ id: 'b', x: 200, y: 500, r: c.marbleR });
  a.vx = b.vx = 500;
  roll({ bodies: [a], wind: flat() }, c);
  roll({ bodies: [b], wind: flat(), hole: FAR_HOLE, terrain: hillAt(520, 500) }, c);
  assert.ok(b.x < a.x - 10, `uphill ${b.x} vs flat ${a.x}`);
});

test('a marble resting on a slope stays put, and marbles always stop on any terrain', () => {
  const c = { ...C() };
  const rest = P().createBody({ id: 'r', x: 440, y: 500, r: c.marbleR });
  const w = { bodies: [rest], wind: { x: c.windMax, y: 0 }, terrain: hillAt(500, 500, 200, 60) };
  for (let i = 0; i < 240; i++) P().stepWorld(w, c.dt, c);
  assert.equal(rest.x, 440);
  const m = P().createBody({ id: 'm', x: 300, y: 500, r: c.marbleR });
  m.vx = c.maxSpeed;
  const { steps } = roll({ bodies: [m], wind: { x: c.windMax, y: 0 }, frictionMul: c.rainFrictionMul, terrain: { hills: [{ x: 500, y: 500, a: -400, s: 80 }], sinks: [] } }, c, 120 * 120);
  assert.ok(steps < 120 * 120, 'never stopped in a deep bowl');
});

// ---------- sinkholes ----------
test('a slow marble falls into a sinkhole; a fast one jumps over the pit', () => {
  const c = { ...C(), windMax: 0 };
  const sink = { x: 600, y: 500, s: 50, a: -60, pit: 18 };
  const slow = P().createBody({ id: 's', x: 450, y: 500, r: c.marbleR });
  slow.vx = Math.sqrt(2 * c.friction * 150);
  const r1 = roll({ bodies: [slow], wind: flat(), hole: FAR_HOLE, terrain: { hills: [], sinks: [sink] } }, c);
  assert.ok(r1.ev.some((e) => e.type === 'sink' && e.id === 's'));
  const fast = P().createBody({ id: 'f', x: 450, y: 500, r: c.marbleR });
  fast.vx = c.maxSpeed;
  const r2 = roll({ bodies: [fast], wind: flat(), hole: FAR_HOLE, terrain: { hills: [], sinks: [sink] } }, c);
  assert.ok(!r2.ev.some((e) => e.type === 'sink'));
});

function sinkGame() {
  const g = playGame();
  g.world.terrain = { hills: [], sinks: [{ x: 600, y: 300, s: 50, a: -60, pit: 18 }] };
  return g;
}

test('shooter falling into a sinkhole: -1 HP, back to the start line, turn passes', () => {
  const g = sinkGame();
  const me = G().placeBody(g, 0, 450, 300);
  G().placeBody(g, 1, 1000, 800);
  G().shoot(g, { angle: 0, power: powerFor(150) });
  G().simulateUntilRest(g);
  const b = G().activeBody(g, 0);
  assert.equal(b.hp, 2);
  assert.ok(b.atStart);
  assert.equal(g.turn, 1);
  assert.ok(g.log.some((l) => l.type === 'sink'));
});

test('knocking the enemy into a sinkhole costs it HP and sends it to the start line', () => {
  const g = sinkGame();
  g.cfg = { ...g.cfg, blast: false }; // the blast would throw the foe over the pit; this test is about the sink rule
  const me = G().placeBody(g, 0, 480, 300);
  const foe = G().placeBody(g, 1, 540, 300);
  G().shoot(g, { angle: 0, power: powerFor(38 + 40, C(), 0) }); // hit softly: foe rolls ~60px into the pit
  G().simulateUntilRest(g);
  const f = G().activeBody(g, 1);
  assert.ok(f.hp <= 1, `hit + sink, hp=${f.hp}`);
  assert.ok(f.atStart);
});

test('a marble with 1 HP left that falls into a sinkhole breaks', () => {
  const g = sinkGame();
  const me = G().placeBody(g, 0, 450, 300);
  me.hp = 1;
  G().placeBody(g, 1, 1000, 800);
  G().shoot(g, { angle: 0, power: powerFor(150) });
  G().simulateUntilRest(g);
  assert.ok(g.players[0].marbles[0].broken);
});

// ---------- traditional flick: hand tremor ----------
test('hand tremor: a strong flick strays more than a soft one (seeded)', () => {
  const err = (power) => {
    let sum = 0;
    for (let s = 1; s <= 40; s++) {
      const g = G().createGame({ seed: s, config: { windMax: 0, events: false, terrain: false } });
      G().skipLag(g, 0);
      const me = G().placeBody(g, 0, 300, 500);
      G().placeBody(g, 1, 1200, 900);
      G().shoot(g, { angle: 0, power });
      sum += Math.abs(Math.atan2(me.vy, me.vx));
    }
    return sum / 40;
  };
  const soft = err(0.3);
  const hard = err(1);
  assert.ok(hard > soft * 3, `hard ${hard} vs soft ${soft}`);
  assert.ok(hard < 0.12, 'still playable');
});

test('tremor 0 shoots exactly where aimed', () => {
  const g = playGame();
  const me = G().placeBody(g, 0, 300, 500);
  G().placeBody(g, 1, 1200, 900);
  G().shoot(g, { angle: 0.2, power: 1 });
  assert.ok(Math.abs(Math.atan2(me.vy, me.vx) - 0.2) < 1e-9);
});

// ---------- techniques ----------
test('curve left and curve right bend to opposite sides', () => {
  const end = (technique) => {
    const g = playGame();
    G().placeBody(g, 0, 200, 500);
    G().placeBody(g, 1, 1500, 950);
    G().shoot(g, { angle: 0, power: 0.7, technique });
    G().simulateUntilRest(g);
    return G().activeBody(g, 0).y;
  };
  const straight = end('STRAIGHT');
  assert.ok(Math.abs(straight - 500) < 1e-6);
  assert.ok(end('CURVE_L') < 500 - 20, 'curve left goes up the screen (left of the heading)');
  assert.ok(end('CURVE_R') > 500 + 20);
});

test('lob flies over a sinkhole, lands about at its range, then rolls a little', () => {
  const g = sinkGame();
  const me = G().placeBody(g, 0, 400, 300);
  G().placeBody(g, 1, 1000, 800);
  const power = 0.6;
  G().shoot(g, { angle: 0, power, technique: 'LOB' });
  assert.ok(me.z > 0 || me.vz > 0, 'airborne');
  assert.equal(P().isAtRest(g.world), false);
  G().simulateUntilRest(g);
  const b = G().activeBody(g, 0);
  assert.ok(!g.log.some((l) => l.type === 'sink'), 'flew over the pit');
  const range = power * C().lobMaxRange;
  assert.ok(b.x > 400 + range - 5 && b.x < 400 + range * 1.6, `landed+rolled to ${b.x}, range ${range}`);
});

test('a lob that lands on the enemy marble is a hit ("bổ")', () => {
  const g = playGame();
  const me = G().placeBody(g, 0, 400, 500);
  const foe = G().placeBody(g, 1, 400 + 0.5 * C().lobMaxRange, 500);
  G().shoot(g, { angle: 0, power: 0.5, technique: 'LOB' });
  G().simulateUntilRest(g);
  assert.equal(G().activeBody(g, 1).hp, 2);
  assert.ok(g.log.some((l) => l.type === 'hit'));
});

test('an airborne marble ignores marbles, hole and tokens under its flight path', () => {
  const g = playGame();
  const me = G().placeBody(g, 0, 300, 500);
  const foe = G().placeBody(g, 1, 450, 500); // under the flight path
  g.world.pickups = [{ id: 'k', x: 500, y: 500, code: 'HEAL' }];
  G().shoot(g, { angle: 0, power: 0.9, technique: 'LOB' });
  G().simulateUntilRest(g);
  assert.equal(foe.hp, 3);
  assert.equal(g.world.pickups.length, 1);
});

// ---------- review fixes (RED first) ----------
const pit = (x, y) => ({ x, y, a: -60, s: 50, pit: 18 });

test('review#2: terrain does not act during the lag throw (no hole in play)', () => {
  const c = { ...C() };
  const b = P().createBody({ id: 'lag0', x: 600, y: 500, r: c.marbleR });
  b.vx = 120; // slow, would drop into the pit at 640
  const world = { bodies: [b], wind: flat(), hole: null, terrain: { hills: [{ x: 640, y: 560, a: 70, s: 120 }], sinks: [pit(640, 500)] } };
  const { ev } = roll(world, c);
  assert.ok(!ev.some((e) => e.type === 'sink'), 'no sink during lag');
  assert.equal(b.y, 500, 'no slope push during lag');
});

test('review#3: FREE_MOVE refuses a spot inside a sinkhole pit', () => {
  const g = playGame();
  G().placeBody(g, 0, 400, 500);
  g.world.terrain = { hills: [], sinks: [pit(460, 500)] };
  g.players[0].powers = ['FREE_MOVE'];
  assert.equal(G().freeMove(g, 465, 500), false);
  assert.ok(G().freeMove(g, 400, 420));
});

test('review#4: shooter that sinks loses the turn even when it also breaks an enemy marble', () => {
  const g = playGame();
  const me = G().placeBody(g, 0, 400, 300);
  const foe = G().placeBody(g, 1, 800, 300);
  me.hp = 1;
  foe.hp = 1;
  g.shot = { shooter: 0, bodyId: me.id, hits: [foe.id], hole: false, sunk: [me.id], technique: 'STRAIGHT', powerShot: false };
  g.phase = 'rolling';
  G().simulateUntilRest(g);
  assert.equal(g.turn, 1);
});

test('review#6: power tokens never spawn near a sinkhole', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const g = BB.game.createGame({ seed, terrain: true });
    BB.game.skipLag(g, 0);
    BB.events.begin(g, 'POWER_DROP');
    for (const p of g.world.pickups) for (const s of g.world.terrain.sinks) assert.ok(Math.hypot(p.x - s.x, p.y - s.y) > s.pit + 40, `seed ${seed}`);
  }
});

test('review#7: a marble sent to the start line is never placed within touch distance of another', () => {
  const g = playGame();
  const me = G().placeBody(g, 0, C().startLineX, 500);
  const foe = G().placeBody(g, 1, 900, 300);
  G().placeOnStart(g, 500); // keep me on the line
  const y = (function () {
    foe.hp = 3;
    g.shot = { shooter: 0, bodyId: me.id, hits: [], hole: false, sunk: [foe.id], technique: 'STRAIGHT', powerShot: false };
    g.phase = 'rolling';
    G().simulateUntilRest(g);
    return foe.y;
  })();
  const gap = Math.hypot(foe.x - me.x, foe.y - me.y) - me.r - foe.r;
  assert.ok(gap > C().touchGap, `gap ${gap} at y ${y}`);
});
