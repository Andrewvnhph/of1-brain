// Renderer smoke test: draw every phase of a full bot match on a mock 2D context — must never throw.
const test = require('node:test');
const assert = require('node:assert/strict');
const { BB } = require('./helpers');

function mockCtx() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  return new Proxy({}, {
    get: (t, k) => (k in t ? t[k] : k === 'createImageData' ? (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }) : k.startsWith('create') ? () => grad : noop),
    set: (t, k, v) => ((t[k] = v), true),
  });
}

test('render.frame draws lag, aim, rolling and over without throwing', () => {
  globalThis.document = { createElement: () => ({ getContext: () => mockCtx() }) };
  require('../src/render.js');
  const ctx = mockCtx();
  const ui = { aim: { angle: 0.3, power: 0.6, pull: { x: 0, y: 0 } }, aimFrom: { x: 10, y: 10 }, mode: 'move', shake: 3, trails: [{ x: 1, y: 1, a: 1 }], particles: [{ x: 1, y: 1, s: 2, life: 1, c: '1,1,1' }], floats: [{ x: 1, y: 1, text: 'x', life: 1, c: '1,1,1' }] };
  const g = BB.game.createGame({ seed: 11, bots: [true, true] });
  const rng = BB.rng.create(5);
  const phases = new Set();
  BB.render.frame(ctx, g, ui);
  while (g.phase === 'lag') {
    BB.game.lagShoot(g, BB.bot.lagPlan(g, rng));
    for (let i = 0; i < 5; i++) BB.game.tick(g);
    BB.render.frame(ctx, g, ui);
    BB.game.simulateUntilRest(g);
  }
  while (g.phase === 'aim' && g.shotCount < 400) {
    phases.add(g.phase);
    BB.render.frame(ctx, g, ui);
    BB.game.shoot(g, BB.bot.takeTurn(g, rng));
    phases.add(g.phase);
    for (let i = 0; i < 10; i++) BB.game.tick(g);
    BB.render.frame(ctx, g, ui);
    BB.game.simulateUntilRest(g);
  }
  BB.render.frame(ctx, g, ui);
  assert.equal(g.phase, 'over');
  assert.ok(phases.has('rolling'));
  delete globalThis.document;
});

test('render.frame draws every weather event, the camera and the lightning bolt', () => {
  globalThis.document = { createElement: () => ({ getContext: () => mockCtx() }) };
  require('../src/render.js');
  const ctx = mockCtx();
  const g = BB.game.createGame({ seed: 4 });
  BB.game.skipLag(g, 0);
  for (const type of BB.events.TYPES) {
    BB.events.begin(g, type);
    for (const cam of [undefined, { x: 300, y: 200, zoom: 1 }, { x: 0, y: 0, zoom: 0.6 }]) {
      BB.render.frame(ctx, g, { cam, time: 1.2, flash: 0.5, bolt: { x: 500, y: 400, life: 0.7 }, trails: [], particles: [], floats: [] });
    }
  }
});

test('render.frame draws terrain, an airborne marble and every flick technique', () => {
  globalThis.document = { createElement: () => ({ getContext: () => mockCtx() }) };
  require('../src/render.js');
  const ctx = mockCtx();
  const g = BB.game.createGame({ seed: 8 });
  BB.game.skipLag(g, 0);
  assert.ok(g.world.terrain.sinks.length > 0);
  BB.game.placeBody(g, 1, 900, 300);
  const me = BB.game.activeBody(g, 0);
  for (const technique of Object.keys(BB.game.TECHNIQUES)) {
    BB.render.frame(ctx, g, { cam: { x: 600, y: 200, zoom: 1 }, time: 2, aim: { angle: 3, power: 0.6, technique }, aimFrom: { x: me.x, y: me.y }, trails: [], particles: [], floats: [] });
  }
  BB.game.shoot(g, { angle: Math.PI, power: 0.6, technique: 'LOB' });
  for (let i = 0; i < 20; i++) BB.game.tick(g);
  assert.ok(me.z > 0);
  BB.render.frame(ctx, g, { cam: { x: 600, y: 200, zoom: 1 }, time: 2, trails: [], particles: [], floats: [], blasts: [{ x: 700, y: 300, r: 170, life: 0.6 }, { x: 700, y: 300, r: 170, life: 0.01 }] });
  delete globalThis.document;
});
