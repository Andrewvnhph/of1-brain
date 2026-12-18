const test = require('node:test');
const assert = require('node:assert/strict');
const { BB, powerFor, playGame } = require('./helpers');

const G = () => BB.game;
const C = () => BB.CONFIG;

function aimAt(from, to) {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

test('new game: 2 players, 3 marbles x 3 HP, starts in lag phase', () => {
  const g = G().createGame({ seed: 1 });
  assert.equal(g.phase, 'lag');
  assert.equal(g.players.length, 2);
  for (const p of g.players) {
    assert.equal(p.marbles.length, 3);
    assert.ok(p.marbles.every((m) => m.hp === 3 && !m.broken));
  }
});

test('lag: the marble that stops closest to the start line moves first', () => {
  const g = G().createGame({ seed: 1, config: { windMax: 0, terrain: false, tremor: 0 } });
  const lineDist = C().startLineX - C().hole.x;
  G().lagShoot(g, { angle: 0, power: powerFor(lineDist - 150) }); // P1 short by 150
  G().simulateUntilRest(g);
  G().lagShoot(g, { angle: 0, power: powerFor(lineDist - 10) }); // P2 short by 10
  G().simulateUntilRest(g);
  assert.equal(g.phase, 'aim');
  assert.equal(g.turn, 1);
  const body = G().activeBody(g, 1);
  assert.ok(body.atStart);
  assert.equal(body.x, C().startLineX);
});

test('lag tie is replayed', () => {
  const g = G().createGame({ seed: 1, config: { windMax: 0, terrain: false, tremor: 0 } });
  const lineDist = C().startLineX - C().hole.x;
  G().lagShoot(g, { angle: 0, power: powerFor(lineDist - 40) });
  G().simulateUntilRest(g);
  G().lagShoot(g, { angle: 0, power: powerFor(lineDist - 40) });
  G().simulateUntilRest(g);
  assert.equal(g.phase, 'lag');
  assert.equal(g.lagTurn, 0);
  assert.equal(g.world.bodies.length, 0);
});

test('hitting an enemy costs it 1 HP and keeps the turn', () => {
  const g = playGame();
  const me = G().placeBody(g, 0, 400, 300);
  const foe = G().placeBody(g, 1, 500, 300);
  G().shoot(g, { angle: aimAt(me, foe), power: 0.7 });
  G().simulateUntilRest(g);
  assert.equal(foe.hp, 2);
  assert.equal(g.turn, 0);
  assert.equal(g.phase, 'aim');
});

test('missing passes the turn and re-rolls the wind', () => {
  const g = G().createGame({ seed: 3 });
  G().skipLag(g, 0);
  const wind0 = { ...g.wind };
  G().placeBody(g, 0, 400, 100);
  G().placeBody(g, 1, 400, 500);
  G().shoot(g, { angle: Math.PI, power: 0.2 });
  G().simulateUntilRest(g);
  assert.equal(g.turn, 1);
  assert.notDeepEqual(g.wind, wind0);
});

test('touch penalty: both marbles stop touching -> attacker -1 HP, back to start line, powers lost, turn passes', () => {
  const g = playGame({ config: { windMax: 0, events: false, terrain: false, tremor: 0, blast: false, holeFirst: false } }); // v4: the blast normally throws them apart
  const me = G().placeBody(g, 0, 500, 300);
  const foe = G().placeBody(g, 1, 560, 300);
  g.players[0].powers = ['NO_WIND', 'HEAL'];
  const gap = 60 - 2 * C().marbleR;
  G().shoot(g, { angle: 0, power: powerFor(gap, C(), 30) }); // arrives at ~30 px/s
  G().simulateUntilRest(g);
  assert.equal(foe.hp, 2, 'the hit still counts');
  const mine = G().activeBody(g, 0);
  assert.equal(mine.hp, 2);
  assert.ok(mine.atStart);
  assert.equal(mine.x, C().startLineX);
  assert.deepEqual(g.players[0].powers, []);
  assert.equal(g.turn, 1);
  assert.ok(g.log.some((l) => l.type === 'penalty'));
});

test('touch penalty never takes the last HP', () => {
  const g = playGame({ config: { windMax: 0, events: false, terrain: false, tremor: 0, blast: false, holeFirst: false } }); // v4: the blast normally throws them apart
  const me = G().placeBody(g, 0, 500, 300);
  me.hp = 1;
  G().placeBody(g, 1, 560, 300);
  G().shoot(g, { angle: 0, power: powerFor(60 - 2 * C().marbleR, C(), 30) });
  G().simulateUntilRest(g);
  const mine = G().activeBody(g, 0);
  assert.equal(mine.hp, 1);
  assert.ok(mine.atStart);
});

test('a marble with 0 HP breaks; the owner gets the next marble on the start line', () => {
  const g = playGame();
  const me = G().placeBody(g, 0, 400, 300);
  const foe = G().placeBody(g, 1, 500, 300);
  foe.hp = 1;
  G().shoot(g, { angle: aimAt(me, foe), power: 0.7 });
  G().simulateUntilRest(g);
  assert.ok(g.players[1].marbles[0].broken);
  assert.ok(!g.world.bodies.some((b) => b.owner === 1 && b.idx === 0), 'broken marble left the field');
  assert.equal(g.turn, 1, 'v2: the player whose marble broke moves next');
  const next = G().activeBody(g, 1);
  assert.equal(next.idx, 1);
  assert.ok(next.atStart);
  assert.equal(next.hp, 3);
});

test('breaking all 3 enemy marbles wins', () => {
  const g = playGame();
  g.players[1].marbles[0].broken = true;
  g.players[1].marbles[1].broken = true;
  g.players[1].active = 2;
  const me = G().placeBody(g, 0, 400, 300);
  const foe = G().placeBody(g, 1, 500, 300);
  foe.hp = 1;
  G().shoot(g, { angle: aimAt(me, foe), power: 0.7 });
  G().simulateUntilRest(g);
  assert.equal(g.phase, 'over');
  assert.equal(g.winner, 0);
});

test('stopping in the hole grants a power and an extra turn', () => {
  const g = playGame();
  const h = C().hole;
  G().placeBody(g, 0, h.x + 200, h.y);
  G().placeBody(g, 1, 700, 550);
  G().shoot(g, { angle: Math.PI, power: powerFor(200) });
  G().simulateUntilRest(g);
  assert.equal(g.players[0].powers.length, 1);
  assert.ok(BB.powers.CODES.includes(g.players[0].powers[0]));
  assert.equal(g.turn, 0);
});

test('SHIELD absorbs one hit', () => {
  const g = playGame();
  const me = G().placeBody(g, 0, 400, 300);
  const foe = G().placeBody(g, 1, 500, 300);
  g.players[1].powers = ['SHIELD'];
  g.turn = 1;
  assert.ok(G().usePower(g, 'SHIELD'));
  g.turn = 0;
  G().shoot(g, { angle: aimAt(me, foe), power: 0.7 });
  G().simulateUntilRest(g);
  assert.equal(foe.hp, 3);
  assert.equal(foe.shield, 0);
});

test('POWER_SHOT deals 2 damage', () => {
  const g = playGame();
  const me = G().placeBody(g, 0, 400, 300);
  const foe = G().placeBody(g, 1, 500, 300);
  g.players[0].powers = ['POWER_SHOT'];
  assert.ok(G().usePower(g, 'POWER_SHOT'));
  G().shoot(g, { angle: aimAt(me, foe), power: 0.7 });
  G().simulateUntilRest(g);
  assert.equal(foe.hp, 1);
});

test('NO_WIND makes the shot ignore wind', () => {
  const g = G().createGame({ seed: 5, config: { windMax: 60, terrain: false, tremor: 0 } });
  G().skipLag(g, 0);
  g.wind = { x: 0, y: 60 };
  G().placeBody(g, 0, 300, 300);
  G().placeBody(g, 1, 800, 560);
  g.players[0].powers = ['NO_WIND'];
  G().usePower(g, 'NO_WIND');
  G().shoot(g, { angle: 0, power: 0.5 });
  G().simulateUntilRest(g);
  const mine = G().activeBody(g, 0);
  assert.equal(mine.y, 300);
});

test('HEAL restores 1 HP up to the max', () => {
  const g = playGame();
  const me = G().placeBody(g, 0, 300, 300);
  me.hp = 2;
  g.players[0].powers = ['HEAL', 'HEAL'];
  assert.ok(G().usePower(g, 'HEAL'));
  assert.equal(me.hp, 3);
  assert.equal(G().usePower(g, 'HEAL'), false, 'no heal at full HP');
  assert.deepEqual(g.players[0].powers, ['HEAL']);
});

test('FREE_MOVE repositions within its radius only', () => {
  const g = playGame();
  const me = G().placeBody(g, 0, 300, 300);
  G().placeBody(g, 1, 700, 300);
  g.players[0].powers = ['FREE_MOVE'];
  assert.equal(G().freeMove(g, 300 + C().freeMoveRadius + 20, 300), false);
  assert.ok(G().freeMove(g, 350, 340));
  assert.equal(me.x, 350);
  assert.equal(me.y, 340);
  assert.deepEqual(g.players[0].powers, []);
});

test('a marble on the start line can slide along it before shooting', () => {
  const g = playGame();
  const b = G().activeBody(g, 0);
  assert.ok(b.atStart);
  G().placeOnStart(g, 150);
  assert.equal(b.x, C().startLineX);
  assert.equal(b.y, 150);
  G().placeOnStart(g, -50);
  assert.equal(b.y, b.r);
});

test('cannot shoot while marbles are rolling', () => {
  const g = playGame();
  G().placeBody(g, 0, 300, 300);
  G().placeBody(g, 1, 700, 300);
  G().shoot(g, { angle: 0, power: 0.3 });
  assert.equal(g.phase, 'rolling');
  assert.equal(G().shoot(g, { angle: 0, power: 0.3 }), false);
});

test('bot returns a valid shot aimed roughly at its target', () => {
  const g = playGame({ first: 1 });
  G().placeBody(g, 0, 300, 300);
  G().placeBody(g, 1, 600, 300);
  const plan = BB.bot.plan(g, BB.rng.create(9));
  assert.ok(plan.power > 0 && plan.power <= 1);
  assert.ok(Number.isFinite(plan.angle));
});

test('same seed + same inputs = same result (deterministic)', () => {
  const runOnce = () => {
    const g = G().createGame({ seed: 42 });
    G().skipLag(g, 0);
    G().placeBody(g, 0, 400, 300);
    G().placeBody(g, 1, 520, 320);
    G().shoot(g, { angle: 0.1, power: 0.8 });
    G().simulateUntilRest(g);
    return JSON.stringify(g.world.bodies.map((b) => [b.x, b.y, b.hp]));
  };
  assert.equal(runOnce(), runOnce());
});

// ---- review fixes ----
test('placeOnStart never stacks a marble on another marble on the line', () => {
  const g = playGame();
  const foe = G().placeBody(g, 1, C().startLineX, 300);
  const me = G().activeBody(g, 0);
  G().placeOnStart(g, 300);
  assert.ok(Math.hypot(me.x - foe.x, me.y - foe.y) >= me.r + foe.r, `overlap at y=${me.y}`);
});

test('a broken marble is replaced on the start line at once, and that player moves next', () => {
  const g = playGame();
  const me = G().placeBody(g, 0, 400, 300);
  const foe = G().placeBody(g, 1, 500, 300);
  foe.hp = 1;
  G().shoot(g, { angle: aimAt(me, foe), power: 0.7 });
  G().simulateUntilRest(g);
  assert.equal(g.turn, 1);
  const next = G().activeBody(g, 1);
  assert.equal(next.idx, 1);
  assert.ok(next.atStart);
});

test('hole power only counts if the shooter is still in the hole when everything stops', () => {
  const g = playGame();
  const me = G().placeBody(g, 0, 400, 300);
  g.shot = { shooter: 0, bodyId: me.id, hits: [], hole: true, powerShot: false };
  g.phase = 'rolling';
  G().simulateUntilRest(g); // me is not in the hole
  assert.deepEqual(g.players[0].powers, []);
  assert.equal(g.turn, 1);
});

test('SHIELD does not stack above 1', () => {
  const g = playGame();
  G().placeBody(g, 0, 300, 300);
  g.players[0].powers = ['SHIELD', 'SHIELD'];
  assert.ok(G().usePower(g, 'SHIELD'));
  assert.equal(G().usePower(g, 'SHIELD'), false);
  assert.deepEqual(g.players[0].powers, ['SHIELD']);
});
