// Load every logic module (browser order) into globalThis.BanBi for Node tests.
require('../src/config.js');
require('../src/rng.js');
require('../src/physics.js');
require('../src/powers.js');
require('../src/terrain.js');
require('../src/events.js');
require('../src/game.js');
require('../src/bot.js');

const BB = globalThis.BanBi;

/** Launch power (0..1) that makes a marble roll `d` px and stop (no wind, no collisions). */
function powerFor(d, cfg = BB.CONFIG, arrive = 0) {
  return Math.sqrt(arrive * arrive + 2 * cfg.friction * d) / cfg.maxSpeed;
}

/** Game with no wind and the lag phase skipped: player `first` to move. */
function playGame(opts = {}) {
  const g = BB.game.createGame({ seed: 7, config: { windMax: 0, events: false, terrain: false, tremor: 0, holeFirst: false }, ...opts });
  BB.game.skipLag(g, opts.first ?? 0);
  return g;
}

module.exports = { BB, powerFor, playGame };
