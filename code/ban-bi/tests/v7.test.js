// v7: the bounce after a hit (the blast knock-back) is halved: blastPower 840 -> 420.
const test = require('node:test');
const assert = require('node:assert/strict');
const { BB } = require('./helpers');

const P = () => BB.physics;
const G = () => BB.game;
const C = () => BB.CONFIG;

test('the blast knock-back is half of v5 (840 -> 420 px/s at the centre)', () => {
  const kick = (cfg) => {
    const b = P().createBody({ id: 'n', x: 501, y: 500, r: C().marbleR });
    P().blast({ bodies: [b] }, { x: 500, y: 500 }, cfg, 1);
    return Math.hypot(b.vx, b.vy);
  };
  const v7 = kick(C());
  const v5 = kick({ ...C(), blastPower: 840 });
  assert.ok(Math.abs(v7 / v5 - 0.5) < 0.02, `v7 ${v7} vs v5 ${v5}`);
});

test('right after a hit the marbles fly apart with about half the extra speed of v5', () => {
  // separation speed just after the blast (rest distances are muddied by fence bounces)
  const sep = (cfg) => {
    const g = G().createGame({ seed: 3, config: { windMax: 0, events: false, terrain: false, tremor: 0, holeFirst: false, ...cfg } });
    G().skipLag(g, 0);
    const me = G().placeBody(g, 0, 600, 500);
    const foe = G().placeBody(g, 1, 700, 500);
    G().shoot(g, { angle: 0, power: 0.6 });
    for (let i = 0; i < 400 && Math.hypot(foe.vx, foe.vy) === 0; i++) G().tick(g);
    G().tick(g);
    return Math.hypot(foe.vx - me.vx, foe.vy - me.vy);
  };
  const none = sep({ blast: false });
  const v5 = sep({ blastPower: 840 });
  const v7 = sep({});
  const r = (v7 - none) / (v5 - none);
  assert.ok(r > 0.4 && r < 0.6, `extra separation v7 ${(v7 - none).toFixed(0)} vs v5 ${(v5 - none).toFixed(0)} (ratio ${r.toFixed(2)})`);
});

test('playtest v7: matches end and stay fair with the softer blast', () => {
  const { run } = require('./playtest');
  const r = run(40);
  assert.equal(r.finished, 40);
  const fp = Number(r.firstPlayerWinRate);
  assert.ok(fp >= 0.3 && fp <= 0.7, `first player ${fp}`);
});
