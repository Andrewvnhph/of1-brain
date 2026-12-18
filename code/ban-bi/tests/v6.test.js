// v6: several tornadoes / lightning strikes at once; mountains that really block (strong shot, curve or lob);
// sinkholes that bend passing marbles hard; a bot that searches shots when the terrain is in the way.
const test = require('node:test');
const assert = require('node:assert/strict');
const { BB, playGame } = require('./helpers');

const P = () => BB.physics;
const G = () => BB.game;
const E = () => BB.events;
const T = () => BB.terrain;
const C = () => BB.CONFIG;
const HOLE = { x: 1500, y: 950, r: 20, captureSpeed: 260 }; // hole in play (= normal turns), far from the test area

function roll(world, c = C(), maxSteps = 120 * 60) {
  const ev = [];
  for (let i = 0; i < maxSteps; i++) {
    ev.push(...P().stepWorld(world, c.dt, c));
    if (P().isAtRest(world)) return { ev, steps: i };
  }
  return { ev, steps: maxSteps };
}
const body = (x, y, vx = 0, vy = 0) => Object.assign(P().createBody({ id: 'm', x, y, r: C().marbleR }), { vx, vy });
// the lowest, widest (= easiest) mountain the generator can make
const mountain = (x = 700, y = 500) => ({ hills: [{ x, y, a: C().terrainGen.mountainA[0], s: C().terrainGen.mountainS[1] }], sinks: [] });

// ---------- 1. several tornadoes / strikes ----------
function eventGame(seed = 5) {
  const g = playGame({ seed });
  G().placeBody(g, 0, 300, 200);
  G().placeBody(g, 1, 300, 800);
  return g;
}

test('TORNADO brings 2-3 separate tornadoes, each drifting on its own; all gone at the end', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const g = eventGame(seed);
    E().begin(g, 'TORNADO');
    const ts = g.world.tornadoes;
    assert.ok(ts.length >= 2 && ts.length <= 3, `seed ${seed}: ${ts.length}`);
    for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) assert.ok(Math.hypot(ts[i].x - ts[j].x, ts[i].y - ts[j].y) > ts[i].r, 'apart');
    const headings = new Set(ts.map((t) => Math.atan2(t.vy, t.vx).toFixed(3)));
    assert.equal(headings.size, ts.length, 'own heading');
    E().end(g);
    assert.deepEqual(g.world.tornadoes, []);
  }
});

test('a marble is pushed by whichever tornado it rolls through', () => {
  const t = (x) => ({ x, y: 500, r: 120, vx: 0, vy: 0, strength: C().tornado.strength });
  const a = body(300, 520, 700);
  roll({ bodies: [a], wind: { x: 0, y: 0 }, tornadoes: [t(-500), t(700)] });
  assert.ok(Math.abs(a.y - 520) > 5, 'the second tornado bent it');
});

test('LIGHTNING warns 2-3 separate strike circles every turn', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const g = eventGame(seed);
    E().begin(g, 'LIGHTNING');
    const ss = g.events.active.strikes;
    assert.ok(ss.length >= 2 && ss.length <= 3, `seed ${seed}: ${ss.length}`);
    for (let i = 0; i < ss.length; i++) for (let j = i + 1; j < ss.length; j++) assert.ok(Math.hypot(ss[i].x - ss[j].x, ss[i].y - ss[j].y) > ss[i].r, 'apart');
  }
});

test('every strike circle counts: a marble under the second circle is hit, each strike is logged', () => {
  const g = eventGame();
  const foe = G().activeBody(g, 1);
  g.players[1].powers = ['HEAL'];
  E().begin(g, 'LIGHTNING');
  g.events.active.strikes = [{ x: 1200, y: 100, r: 90 }, { x: foe.x, y: foe.y, r: 90 }];
  G().shoot(g, { angle: 0, power: 0.05 });
  G().simulateUntilRest(g);
  assert.deepEqual(g.players[1].powers, []);
  const logs = g.log.filter((l) => (l.type === 'lightning' || l.type === 'lightningMiss') && l.at);
  assert.equal(logs.length, 2);
});

// ---------- 2. mountains ----------
test('generated maps have tall mountains between the hole and the start line, with passes between them', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const t = T().generate(C(), BB.rng.create(seed));
    const big = t.hills.filter((h) => h.a >= C().terrainGen.mountainA[0]);
    assert.ok(big.length >= 3, `seed ${seed}: ${big.length} mountains`);
    for (const h of big) {
      assert.ok(h.x > C().hole.x + 2 * h.s && h.x < C().startLineX - 2 * h.s, `seed ${seed}: mountain clear of hole and line`);
    }
    // a valley along the hole's row leads from the start line to the hole: no mountain base reaches into it
    for (const h of big) assert.ok(Math.abs(h.y - C().hole.y) > h.s + C().terrainGen.valley, `seed ${seed}: valley kept clear`);
    assert.ok(big.some((h) => h.y < C().hole.y) && big.some((h) => h.y > C().hole.y), 'ridges on both sides of the valley');
  }
});

test('a medium straight shot into a mountain rolls back down; it never rests on the steep side', () => {
  const m = body(300, 500, 0.7 * C().maxSpeed);
  const r = roll({ bodies: [m], wind: { x: 0, y: 0 }, hole: HOLE, terrain: mountain() });
  assert.ok(r.steps < 120 * 60, 'comes to rest');
  assert.ok(m.x < 700 - 120, `stayed on the near side (x ${m.x})`);
  const gr = T().grad(mountain(), m.x, m.y);
  assert.ok(C().slopeG * Math.hypot(gr.x, gr.y) <= C().friction, 'rests only where the slope is gentle');
});

test('only a very strong shot gets over a mountain', () => {
  const end = (power) => {
    const m = body(300, 500, power * C().maxSpeed);
    roll({ bodies: [m], wind: { x: 0, y: 0 }, hole: HOLE, terrain: mountain() });
    return m.x;
  };
  assert.ok(end(0.75) < 700, `0.75 does not cross (${end(0.75)})`);
  assert.ok(end(1) > 700 + 120, `full power crosses (${end(1)})`);
});

test('a marble left on a steep slope slides down instead of resting there', () => {
  const m = body(700 - 120, 500); // on the flank, at rest
  roll({ bodies: [m], wind: { x: 0, y: 0 }, hole: HOLE, terrain: mountain() });
  assert.ok(m.x < 700 - 200, `slid down (x ${m.x})`);
});

test('a curve shot goes around a mountain to a target a straight shot cannot reach', () => {
  const target = { x: 1050, y: 500 };
  const best = (technique) => {
    let d = Infinity;
    for (let a = -0.9; a <= 0.9; a += 0.05) {
      for (const power of [0.6, 0.7, 0.8, 0.9]) {
        const g = playGame();
        g.world.terrain = mountain();
        const me = G().placeBody(g, 0, 300, 500);
        G().placeBody(g, 1, 300, 950);
        G().shoot(g, { angle: a, power, technique });
        G().simulateUntilRest(g);
        d = Math.min(d, Math.hypot(me.x - target.x, me.y - target.y));
      }
    }
    return d;
  };
  const straight = best('STRAIGHT');
  const curve = Math.min(best('CURVE_L'), best('CURVE_R'));
  assert.ok(curve < 130, `curve reaches (${curve})`);
  assert.ok(straight > curve + 100, `straight ${straight} vs curve ${curve}`);
});

// ---------- 3. sinkholes bend paths ----------
test('a fast marble passing beside a sinkhole is pulled hard off its line (but jumps the pit)', () => {
  const s = { x: 700, y: 500, a: -C().terrainGen.sinkA, s: C().terrainGen.sinkS, pit: C().terrainGen.pit };
  const m = body(300, 500 - 90, 750);
  const { ev } = roll({ bodies: [m], wind: { x: 0, y: 0 }, hole: HOLE, terrain: { hills: [], sinks: [s] } });
  const dev = Math.abs(Math.atan2(m.y - 410, m.x - 300));
  assert.ok(!ev.some((e) => e.type === 'sink'), 'fast enough to jump the pit');
  assert.ok(dev > 0.2, `deflected ${dev} rad`);
});

// ---------- 4. bot copes with terrain ----------
test('bot: when a mountain blocks the way it searches for a shot that gets around it', () => {
  const g = playGame();
  g.world.terrain = mountain();
  const me = G().placeBody(g, 0, 300, 500);
  const foe = G().placeBody(g, 1, 1050, 500);
  const plan = BB.bot.plan(g, BB.rng.create(3), { kind: 'foe', x: foe.x, y: foe.y });
  const direct = Math.atan2(foe.y - me.y, foe.x - me.x);
  // not the naive shot straight at the target: a curve, a lob, a full-power push, or aimed wide so the slope bends it in
  assert.ok(plan.technique !== 'STRAIGHT' || plan.power >= 0.85 || Math.abs(plan.angle - direct) > 0.08, `chose ${plan.technique} @ ${plan.power}, angle ${plan.angle}`);
  G().shoot(g, plan);
  G().simulateUntilRest(g);
  assert.ok(g.log.some((l) => l.type === 'hit') || Math.hypot(me.x - foe.x, me.y - foe.y) < 250, 'got to the other side');
});

// ---------- playtest finds (RED first) ----------
test('a mountain pushing a marble into the fence: the fence holds it, so it comes to rest', () => {
  const t = { hills: [{ x: 700, y: 120, a: C().terrainGen.mountainA[1], s: 110 }], sinks: [] };
  const m = body(700, C().marbleR, 0); // on the fence, the mountain right below pushes it up into the fence
  m.x = 700 - 90;
  m.vx = 50;
  const r = roll({ bodies: [m], wind: { x: 0, y: 0 }, hole: HOLE, terrain: t });
  assert.ok(r.steps < 120 * 60, 'came to rest');
});

test('the safety net always ends a shot, even on a steep slope', () => {
  const g = playGame();
  g.world.terrain = mountain();
  const me = G().placeBody(g, 0, 300, 500);
  G().placeBody(g, 1, 300, 950);
  G().shoot(g, { angle: 0, power: 0.3 });
  me.x = 700 - 120; // teleport onto the flank mid-shot
  G().simulateUntilRest(g, 5);
  assert.equal(g.phase, 'aim');
});

test('a marble can rest on the gentle rim of a sinkhole bowl (only mountains forbid resting on slopes)', () => {
  const s = { x: 700, y: 500, a: -C().terrainGen.sinkA, s: C().terrainGen.sinkS, pit: C().terrainGen.pit };
  const m = body(700 - 1.3 * s.s, 500, 0);
  const r = roll({ bodies: [m], wind: { x: 0, y: 0 }, hole: HOLE, terrain: { hills: [], sinks: [s] } });
  assert.equal(r.steps, 0, 'stays put');
});

// ---------- 5. rule: a marble from the start line must get into the hole before it may attack ----------
function ruleGame() {
  const g = G().createGame({ seed: 7, config: { windMax: 0, events: false, terrain: false, tremor: 0, holeFirst: true } });
  G().skipLag(g, 0);
  return g;
}

test('rule: marbles start on the line not yet allowed to attack', () => {
  const g = ruleGame();
  assert.equal(G().activeBody(g, 0).ready, false);
  assert.equal(G().placeBody(g, 1, 900, 300).ready, false, 'the other player\'s marble too (it spawns on the line)');
});

test('rule: a marble that has not been in the hole hits the enemy for nothing (no damage, no blast, no extra turn)', () => {
  const g = ruleGame();
  const me = G().placeBody(g, 0, 500, 300);
  const foe = G().placeBody(g, 1, 600, 300);
  me.ready = false;
  G().shoot(g, { angle: 0, power: 0.5 });
  G().simulateUntilRest(g);
  assert.equal(foe.hp, 3);
  assert.ok(!g.log.some((l) => l.type === 'hit' || l.type === 'blast'));
  assert.ok(g.log.some((l) => l.type === 'notReady'));
  assert.equal(g.turn, 1);
});

test('rule: getting into the hole with its own shot makes the marble ready; then hits count', () => {
  const g = ruleGame();
  const h = C().hole;
  const me = G().placeBody(g, 0, h.x + 150, h.y);
  me.ready = false;
  G().shoot(g, { angle: Math.PI, power: Math.sqrt(2 * C().friction * 150) / C().maxSpeed });
  G().simulateUntilRest(g);
  assert.ok(g.log.some((l) => l.type === 'holePower'), 'in the hole');
  assert.equal(me.ready, true);
  assert.equal(g.turn, 0, 'extra turn from the hole');
  const foe = G().placeBody(g, 1, me.x + 120, me.y);
  G().shoot(g, { angle: 0, power: 0.5 });
  G().simulateUntilRest(g);
  assert.ok(foe.hp < 3 || G().activeBody(g, 1).hp < 3, 'hit counts now');
});

test('rule: being sent back to the start line (sinkhole) means going for the hole again', () => {
  const g = ruleGame();
  g.world.terrain = { hills: [], sinks: [{ x: 600, y: 300, s: 50, a: -60, pit: 18 }] };
  const me = G().placeBody(g, 0, 520, 300);
  me.ready = true;
  G().placeBody(g, 1, 300, 900);
  G().shoot(g, { angle: 0, power: Math.sqrt(2 * C().friction * 90) / C().maxSpeed });
  G().simulateUntilRest(g);
  assert.ok(g.log.some((l) => l.type === 'sink'));
  assert.equal(me.atStart, true);
  assert.equal(me.ready, false);
});

test('rule: a new marble after a break starts not ready', () => {
  const g = ruleGame();
  const me = G().placeBody(g, 0, 500, 300);
  const foe = G().placeBody(g, 1, 600, 300);
  me.ready = true;
  foe.hp = 1;
  G().shoot(g, { angle: 0, power: 0.5 });
  G().simulateUntilRest(g);
  assert.ok(g.players[1].marbles[0].broken);
  assert.equal(G().activeBody(g, 1).ready, false);
});

test('rule: the bot goes for the hole while its marble is not ready', () => {
  const g = ruleGame();
  const me = G().activeBody(g, 0);
  me.ready = false;
  for (let i = 0; i < 20; i++) {
    const t = BB.bot.chooseTarget(g, BB.rng.create(i));
    assert.notEqual(t.kind, 'foe');
  }
});

test('the valley to the hole has no sinkhole on the hole\'s row', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const t = T().generate(C(), BB.rng.create(seed));
    for (const s of t.sinks) assert.ok(Math.abs(s.y - C().hole.y) > 1.2 * s.s, `seed ${seed}`);
  }
});

test('playtest v6: matches still end and stay fair with mountains, multi-hazards and the hole-first rule', () => {
  const { run } = require('./playtest');
  const r = run(40);
  assert.equal(r.finished, 40);
  const fp = Number(r.firstPlayerWinRate);
  assert.ok(fp >= 0.3 && fp <= 0.7, `first player ${fp}`);
  assert.ok(Number(r.avgShots) < 120, `shots ${r.avgShots}`);
  assert.ok(Number(r.avgHolePowers) >= 1, `players get into the hole (${r.avgHolePowers})`);
});

// ---------- review v6 (RED first) ----------
test('review C1: the step cap lives in tick(), so the browser loop also always ends a shot', () => {
  const g = G().createGame({ seed: 7, config: { windMax: 0, events: false, terrain: false, tremor: 0, holeFirst: false, maxShotSteps: 200 } });
  G().skipLag(g, 0);
  const me = G().placeBody(g, 0, 300, 500);
  G().placeBody(g, 1, 300, 950);
  G().shoot(g, { angle: 0, power: 1 }); // a long roll: far more than 200 steps
  let i = 0;
  while (g.phase === 'rolling' && i < 400) { G().tick(g); i++; }
  assert.equal(g.phase, 'aim');
  assert.ok(i <= 201, `ended by the cap after ${i} ticks`);
  assert.ok(me);
});

test('review C1: a marble on a steep flank pressing another marble against the fence comes to rest', () => {
  const t = { hills: [{ x: 700, y: 260, a: C().terrainGen.mountainA[0], s: 110 }], sinks: [] }; // the flank falls toward the top fence
  const r = C().marbleR;
  const low = body(700, r, 0);
  low.id = 'low';
  const up = body(700, 3 * r + 0.2, 0);
  up.id = 'up';
  const res = roll({ bodies: [low, up], wind: { x: 0, y: 0 }, hole: HOLE, terrain: t }, C(), 120 * 20);
  assert.ok(res.steps < 120 * 20, 'pinned pair rests');
});

test('review C1: a marble on a slope just steeper than friction leaves it quickly (does not crawl)', () => {
  // slope ~1.2x friction at the start point
  const t = { hills: [{ x: 700, y: 500, a: 120, s: 130 }], sinks: [] };
  const m = body(700 - 60, 500, 0);
  const res = roll({ bodies: [m], wind: { x: 0, y: 0 }, hole: HOLE, terrain: t }, C(), 120 * 20);
  assert.ok(res.steps < 120 * 4, `left the slope in ${res.steps} steps`);
});

test('review M1/M2: the start line and the valley floor are never steep', () => {
  const fric = C().friction;
  for (let seed = 1; seed <= 40; seed++) {
    const t = T().generate(C(), BB.rng.create(seed));
    const steep = (x, y) => { const g = T().grad(t, x, y, 'hills'); return C().slopeG * Math.hypot(g.x, g.y) > fric; };
    for (let y = 20; y <= C().field.h - 20; y += 20) assert.ok(!steep(C().startLineX, y), `seed ${seed}: start line steep at y ${y}`);
    for (let x = C().hole.x; x <= C().startLineX; x += 20) assert.ok(!steep(x, C().hole.y), `seed ${seed}: valley steep at x ${x}`);
  }
});

test('review L4: a penalty back to the start line also clears "ready"', () => {
  const g = G().createGame({ seed: 7, config: { windMax: 0, events: false, terrain: false, tremor: 0, holeFirst: true, blast: false } });
  G().skipLag(g, 0);
  const me = G().placeBody(g, 0, 500, 300);
  G().placeBody(g, 1, 560, 300);
  me.ready = true;
  G().shoot(g, { angle: 0, power: Math.sqrt(2 * C().friction * 40) / C().maxSpeed }); // soft hit: they stay touching
  G().simulateUntilRest(g);
  assert.ok(g.log.some((l) => l.type === 'penalty'), 'penalty');
  assert.equal(me.ready, false);
});
