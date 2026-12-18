// v5: blast twice as strong; shooting is harder (more hand tremor, a tremor floor even on soft taps, power jitter, faster meter).
const test = require('node:test');
const assert = require('node:assert/strict');
const { BB } = require('./helpers');

const P = () => BB.physics;
const G = () => BB.game;
const C = () => BB.CONFIG;

test('the blast is twice as strong as v4 (420 -> 840 px/s at the centre)', () => {
  const b = P().createBody({ id: 'n', x: 501, y: 500, r: C().marbleR });
  P().blast({ bodies: [b] }, { x: 500, y: 500 }, { ...C(), blastPower: 840 }, 1); // v5 value (v7 halved it)
  assert.ok(Math.hypot(b.vx, b.vy) > 800, `${Math.hypot(b.vx, b.vy)}`);
});

// launch many seeded shots, measure the angle error and the launch speed
function sample(power, n = 60, cfg = {}) {
  const errs = [];
  const speeds = [];
  for (let s = 1; s <= n; s++) {
    const g = G().createGame({ seed: s, config: { windMax: 0, events: false, terrain: false, ...cfg } });
    G().skipLag(g, 0);
    const me = G().placeBody(g, 0, 300, 500);
    G().placeBody(g, 1, 1200, 900);
    G().shoot(g, { angle: 0, power });
    errs.push(Math.abs(Math.atan2(me.vy, me.vx)));
    speeds.push(Math.hypot(me.vx, me.vy));
  }
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const m = mean(speeds);
  return { err: mean(errs), speedMean: m, speedSd: Math.sqrt(mean(speeds.map((v) => (v - m) ** 2))) };
}

test('a mid-power flick strays clearly more than in v4', () => {
  const v4 = sample(0.6, 60, { tremor: 0.08, tremorFloor: 0, powerJitter: 0 }).err;
  const v5 = sample(0.6).err;
  assert.ok(v5 > 1.6 * v4, `v5 ${v5} vs v4 ${v4}`);
});

test('even a soft tap is not perfectly straight (tremor floor)', () => {
  assert.ok(sample(0.2).err > 0.008, `${sample(0.2).err}`);
});

test('hand tremor also shakes the power: the same flick does not always go the same distance', () => {
  const r = sample(0.8);
  assert.ok(r.speedSd / r.speedMean > 0.02, `sd ${r.speedSd} / mean ${r.speedMean}`);
  assert.ok(r.speedSd / r.speedMean < 0.08, 'still controllable');
});

test('the flick meter runs faster', () => {
  assert.ok(C().flickPeriod <= 0.8);
});

test('playtest: v5 shooting is harder than v4 (lower hit rate, much harder follow-up) and still fair', () => {
  const { run } = require('./playtest');
  const v4 = run(80, { blastPower: 420, tremor: 0.08, tremorFloor: 0, powerJitter: 0 });
  const v5 = run(80, { blastPower: 840 }); // v5 as shipped (v7 halved the blast)
  const rate = (r) => Number(r.avgHits) / Number(r.avgShots);
  assert.equal(v5.finished, 80);
  assert.ok(rate(v5) < rate(v4) - 0.05, `hit rate ${rate(v5)} vs ${rate(v4)}`);
  assert.ok(Number(v5.followUpHitRate) < Number(v4.followUpHitRate) - 0.15, `follow-up ${v5.followUpHitRate} vs ${v4.followUpHitRate}`);
  const fp = Number(v5.firstPlayerWinRate);
  assert.ok(fp >= 0.3 && fp <= 0.7, `first player ${fp}`);
  assert.ok(Number(v5.avgShots) < 150);
});

test('review M2: the doubled blast is not flattened by the speed cap — a hard hit still blasts harder than a soft one', () => {
  const at = { x: 500, y: 500 };
  const mk = () => Object.assign(P().createBody({ id: 'n', x: 520, y: 500, r: C().marbleR }), { vx: 500 }); // already knocked by the collision
  const soft = mk();
  const hard = mk();
  const v5 = { ...C(), blastPower: 840 }; // v5 value (v7 halved it)
  P().blast({ bodies: [soft] }, at, v5, 0.5);
  P().blast({ bodies: [hard] }, at, v5, 1);
  const v = (b) => Math.hypot(b.vx, b.vy);
  assert.ok(v(hard) > v(soft) + 200, `hard ${v(hard)} vs soft ${v(soft)}`);
  assert.ok(v(hard) > C().maxSpeed, 'above the shot cap');
  assert.ok(v(hard) <= C().blastMaxSpeed && C().blastMaxSpeed * C().dt * 2 < 2 * C().marbleR, 'still tunnel-safe');
});

test('review L4: power jitter works both ways even at full power', () => {
  const speeds = [];
  for (let s = 1; s <= 60; s++) {
    const g = G().createGame({ seed: s, config: { windMax: 0, events: false, terrain: false } });
    G().skipLag(g, 0);
    const me = G().placeBody(g, 0, 300, 500);
    G().placeBody(g, 1, 1200, 900);
    G().shoot(g, { angle: 0, power: 1 });
    speeds.push(Math.hypot(me.vx, me.vy));
  }
  assert.ok(Math.max(...speeds) > C().maxSpeed * 1.01 && Math.min(...speeds) < C().maxSpeed * 0.99);
});

test('review L5: lob range jitter is its own knob', () => {
  assert.equal(typeof C().lobJitter, 'number');
});
