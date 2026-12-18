// v2: bigger map, turn after a break, random events + extreme weather.
const test = require('node:test');
const assert = require('node:assert/strict');
const { BB, powerFor, playGame } = require('./helpers');

const P = () => BB.physics;
const G = () => BB.game;
const E = () => BB.events;
const C = () => BB.CONFIG;

function roll(world, c, maxSteps = 120 * 60) {
  const ev = [];
  for (let i = 0; i < maxSteps; i++) {
    ev.push(...P().stepWorld(world, c.dt, c));
    if (P().isAtRest(world)) return { ev, steps: i };
  }
  return { ev, steps: maxSteps };
}

// ---------- map ----------
test('map is at least 1600 x 1000 and the hole is far from the start line', () => {
  assert.ok(C().field.w >= 1600 && C().field.h >= 1000);
  assert.ok(C().startLineX - C().hole.x >= 1100);
});

test('the hardest shot still reaches the start line from the hole, without tunneling', () => {
  const reach = (C().maxSpeed ** 2) / (2 * C().friction);
  assert.ok(reach > C().startLineX - C().hole.x + 100);
  assert.ok(C().maxSpeed * C().dt < C().marbleR);
});

// ---------- turn after a break ----------
test('breaking a marble gives the turn to its owner, even after a hit', () => {
  const g = playGame();
  const me = G().placeBody(g, 0, 400, 300);
  const foe = G().placeBody(g, 1, 500, 300);
  foe.hp = 1;
  G().shoot(g, { angle: 0, power: 0.7 });
  G().simulateUntilRest(g);
  assert.ok(g.players[1].marbles[0].broken);
  assert.equal(g.turn, 1);
  assert.ok(G().activeBody(g, 1).atStart);
});

// ---------- physics: weather ----------
test('frictionMul scales the rolling distance (sand shorter, rain longer)', () => {
  const c = { ...C(), windMax: 0 };
  const dist = (mul) => {
    const b = P().createBody({ id: 'a', x: 100, y: 500, r: c.marbleR });
    b.vx = 400;
    roll({ bodies: [b], wind: { x: 0, y: 0 }, frictionMul: mul }, c);
    return b.x - 100;
  };
  const base = dist(1);
  assert.ok(Math.abs(dist(C().sandFrictionMul) - base / C().sandFrictionMul) / base < 0.05);
  assert.ok(Math.abs(dist(C().rainFrictionMul) - base / C().rainFrictionMul) / base < 0.05);
});

test('a tornado bends the path of a marble rolling through it but not one far away', () => {
  const c = { ...C(), windMax: 0 };
  const t = () => ({ x: 600, y: 500, r: 120, vx: 0, vy: 0, strength: C().tornado.strength });
  const a = P().createBody({ id: 'a', x: 300, y: 520, r: c.marbleR });
  const b = P().createBody({ id: 'b', x: 300, y: 900, r: c.marbleR });
  a.vx = b.vx = 700;
  roll({ bodies: [a], wind: { x: 0, y: 0 }, tornadoes: [t()] }, c);
  roll({ bodies: [b], wind: { x: 0, y: 0 }, tornadoes: [t()] }, c);
  assert.ok(Math.abs(a.y - 520) > 5, `a should be deflected, y=${a.y}`);
  assert.equal(b.y, 900);
});

test('marbles always come to rest, even in rain + max wind + tornado', () => {
  const c = { ...C() };
  const a = P().createBody({ id: 'a', x: 500, y: 500, r: c.marbleR });
  a.vx = c.maxSpeed;
  const w = { bodies: [a], wind: { x: c.windMax, y: 0 }, frictionMul: c.rainFrictionMul, tornadoes: [{ x: 600, y: 500, r: 200, vx: 0, vy: 0, strength: 5000 }, { x: 900, y: 500, r: 200, vx: 0, vy: 0, strength: 5000 }] };
  const { steps } = roll(w, c, 120 * 120);
  assert.ok(steps < 120 * 120, 'never stopped');
});

test('a tornado drifts while marbles roll', () => {
  const c = C();
  const a = P().createBody({ id: 'a', x: 100, y: 100, r: c.marbleR });
  a.vx = 300;
  const tor = { x: 800, y: 500, r: 120, vx: 80, vy: 0, strength: 200 };
  P().stepWorld({ bodies: [a], wind: { x: 0, y: 0 }, tornadoes: [tor] }, 0.5, c);
  assert.equal(tor.x, 840);
});

test('a rolling marble picks up a power token on its path', () => {
  const c = { ...C(), windMax: 0 };
  const a = P().createBody({ id: 'a', x: 300, y: 500, r: c.marbleR });
  a.vx = 500;
  const w = { bodies: [a], wind: { x: 0, y: 0 }, pickups: [{ id: 'k1', x: 400, y: 505, code: 'HEAL' }] };
  const { ev } = roll(w, c);
  assert.ok(ev.some((e) => e.type === 'pickup' && e.id === 'a' && e.pickup.code === 'HEAL'));
  assert.equal(w.pickups.length, 0);
});

// ---------- events ----------
function eventGame(seed = 3) {
  const g = G().createGame({ seed, config: { windMax: 0, terrain: false, tremor: 0 } });
  G().skipLag(g, 0);
  return g;
}
function passTurn(g) {
  // a harmless shot that hits nothing: straight up from wherever the marble is
  const b = G().activeBody(g, g.turn);
  G().shoot(g, { angle: b.y > 500 ? -Math.PI / 2 : Math.PI / 2, power: 0.05 });
  G().simulateUntilRest(g);
}

test('an event starts after 3-5 turns and lasts eventTurns turns, then world effects reset', () => {
  const g = eventGame();
  let started = -1;
  for (let i = 0; i < 6 && started < 0; i++) {
    if (g.events.active) started = i;
    else passTurn(g);
  }
  if (started < 0 && g.events.active) started = 6;
  assert.ok(started >= 2 && started <= 6, `event started after ${started} passes`);
  const type = g.events.active.type;
  for (let i = 0; i < C().eventTurns; i++) passTurn(g);
  assert.ok(!g.events.active || g.events.active.type !== type || g.events.active.turnsLeft === C().eventTurns, 'event ended');
  assert.ok(E().TYPES.includes(type));
});

test('SANDSTORM and RAIN change friction while active and reset after', () => {
  const g = playGame();
  E().begin(g, 'SANDSTORM');
  assert.equal(g.world.frictionMul, C().sandFrictionMul);
  E().end(g);
  assert.equal(g.world.frictionMul, 1);
  E().begin(g, 'RAIN');
  assert.equal(g.world.frictionMul, C().rainFrictionMul);
  E().end(g);
  assert.equal(g.world.frictionMul, 1);
});

test('TORNADO appears on the field and moves between turns', () => {
  const g = playGame();
  G().placeBody(g, 0, 300, 200);
  G().placeBody(g, 1, 300, 800);
  E().begin(g, 'TORNADO');
  const t = g.world.tornadoes[0];
  assert.ok(t && t.x >= 0 && t.x <= C().field.w);
  const before = { x: t.x, y: t.y };
  passTurn(g);
  assert.notDeepEqual({ x: g.world.tornadoes[0].x, y: g.world.tornadoes[0].y }, before);
  E().end(g);
  assert.deepEqual(g.world.tornadoes, []);
});

test('LIGHTNING: marbles inside the warned circle lose their owner\'s powers at the end of the shot', () => {
  const g = playGame();
  const me = G().placeBody(g, 0, 300, 200);
  const foe = G().placeBody(g, 1, 1000, 800);
  g.players[0].powers = ['HEAL', 'SHIELD'];
  g.players[1].powers = ['NO_WIND'];
  E().begin(g, 'LIGHTNING');
  g.events.active.strikes = [{ x: me.x, y: me.y, r: C().lightningR }];
  G().shoot(g, { angle: Math.PI / 2, power: 0.05 }); // stays inside
  G().simulateUntilRest(g);
  assert.deepEqual(g.players[0].powers, []);
  assert.deepEqual(g.players[1].powers, ['NO_WIND']);
  assert.ok(g.log.some((l) => l.type === 'lightning'));
});

test('LIGHTNING: escaping the circle keeps the powers; a new warning is set for the next turn', () => {
  const g = playGame();
  const me = G().placeBody(g, 0, 300, 300);
  G().placeBody(g, 1, 1000, 800);
  g.players[0].powers = ['HEAL'];
  E().begin(g, 'LIGHTNING');
  g.events.active.strikes = [{ x: 300, y: 300, r: C().lightningR }];
  G().shoot(g, { angle: Math.PI / 2, power: powerFor(300) });
  G().simulateUntilRest(g);
  assert.deepEqual(g.players[0].powers, ['HEAL']);
  assert.ok(g.events.active.strikes.length >= 2, 'next warnings');
});

test('POWER_DROP spawns tokens; rolling over one gives its power to the marble\'s owner; leftovers vanish at the end', () => {
  const g = playGame();
  G().placeBody(g, 0, 300, 300);
  G().placeBody(g, 1, 1000, 800);
  E().begin(g, 'POWER_DROP');
  assert.equal(g.world.pickups.length, C().pickupCount);
  g.world.pickups[0].x = 500;
  g.world.pickups[0].y = 300;
  const code = g.world.pickups[0].code;
  G().shoot(g, { angle: 0, power: powerFor(400) });
  G().simulateUntilRest(g);
  assert.ok(g.players[0].powers.includes(code));
  assert.equal(g.world.pickups.length, C().pickupCount - 1);
  E().end(g);
  assert.equal(g.world.pickups.length, 0);
});

test('events are deterministic for a seed', () => {
  const run = () => {
    const g = eventGame(21);
    for (let i = 0; i < 10; i++) passTurn(g);
    return JSON.stringify([g.events, g.world.frictionMul, g.world.tornadoes, g.world.pickups]);
  };
  assert.equal(run(), run());
});

// ---- review v2 fixes ----
test('lightning ignores the marble that only spawned because of a break in the same shot', () => {
  const g = playGame();
  G().placeBody(g, 0, 400, 600);
  const foe = G().placeBody(g, 1, 400, 500);
  foe.hp = 1;
  g.players[1].powers = ['HEAL', 'SHIELD'];
  E().begin(g, 'LIGHTNING');
  g.events.active.strikes = [{ x: C().startLineX, y: 500, r: 200 }]; // covers the start line only; the fight is far left
  G().shoot(g, { angle: -Math.PI / 2, power: 0.5 });
  G().simulateUntilRest(g);
  assert.ok(g.players[1].marbles[0].broken);
  assert.deepEqual(g.players[1].powers, ['HEAL', 'SHIELD']);
});

test('the hole does not capture a marble onto another marble already sitting there', () => {
  const c = { ...C(), windMax: 0 };
  const h = c.hole;
  // resting on the rim (just outside the capture radius), another marble rolls slowly into the hole
  const sitting = P().createBody({ id: 's', x: h.x + h.r + 1, y: h.y, r: c.marbleR });
  const rolling = P().createBody({ id: 'r', x: h.x - 80, y: h.y, r: c.marbleR });
  rolling.vx = Math.sqrt(2 * c.friction * 70); // reaches the hole slowly, stops before the rim marble
  const w = { bodies: [sitting, rolling], wind: { x: 0, y: 0 }, hole: h };
  roll(w, c);
  assert.ok(Math.hypot(sitting.x - rolling.x, sitting.y - rolling.y) >= 2 * c.marbleR - 0.01, 'marbles overlap');
});
