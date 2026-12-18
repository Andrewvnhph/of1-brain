// Headless bot-vs-bot playtest: `node tests/playtest.js [matches]` prints balance metrics.
const { BB } = require('./helpers');

function playMatch(seed, maxShots = 600, config = {}) {
  const g = BB.game.createGame({ seed, bots: [true, true], config });
  const rng = BB.rng.create(seed * 31 + 7);
  let guard = 0;
  while (g.phase === 'lag' && guard++ < 20) {
    BB.game.lagShoot(g, BB.bot.lagPlan(g, rng));
    BB.game.simulateUntilRest(g);
  }
  if (g.phase === 'lag') BB.game.skipLag(g, 0);
  const first = g.turn;
  let lobs = 0;
  // follow-up = the extra shot right after a hit: how far is the nearest enemy, and does it hit again?
  let followUps = 0;
  let followUpHits = 0;
  let followUpGap = 0;
  let lastHitBy = null;
  const hitCount = () => g.log.filter((l) => l.type === 'hit').length;
  while (g.phase === 'aim' && g.shotCount < maxShots) {
    const shooter = g.turn;
    const isFollowUp = lastHitBy === shooter;
    if (isFollowUp) {
      const me = BB.game.activeBody(g, shooter);
      const foes = g.world.bodies.filter((b) => b.owner === 1 - shooter);
      if (me && foes.length) {
        followUps++;
        followUpGap += Math.min(...foes.map((f) => Math.hypot(f.x - me.x, f.y - me.y)));
      }
    }
    const before = hitCount();
    const plan = BB.bot.takeTurn(g, rng);
    if (plan.technique === 'LOB') lobs++;
    BB.game.shoot(g, plan);
    BB.game.simulateUntilRest(g);
    const hit = hitCount() > before;
    if (isFollowUp && hit) followUpHits++;
    lastHitBy = hit ? shooter : null;
  }
  const count = (t) => g.log.filter((l) => l.type === t).length;
  return { over: g.phase === 'over', winner: g.winner, first, shots: g.shotCount, hits: count('hit'), penalties: count('penalty'), holes: count('holePower'), breaks: count('break'), events: count('event'), pickups: count('pickup'), lightning: count('lightning'), sinks: count('sink'), lobHits: g.log.filter((l) => l.type === 'hit' && l.technique === 'LOB').length, lobs: lobs, followUps, followUpHits, followUpGap };
}

function run(n = 200, config = {}) {
  const res = Array.from({ length: n }, (_, i) => playMatch(i + 1, 600, config));
  const sum = (k) => done.reduce((s2, r) => s2 + r[k], 0);
  const done = res.filter((r) => r.over);
  const avg = (k) => (done.reduce((s, r) => s + r[k], 0) / Math.max(1, done.length)).toFixed(1);
  return {
    matches: n,
    finished: done.length,
    firstPlayerWinRate: (done.filter((r) => r.winner === r.first).length / Math.max(1, done.length)).toFixed(2),
    avgShots: avg('shots'),
    avgHits: avg('hits'),
    avgPenalties: avg('penalties'),
    avgHolePowers: avg('holes'),
    avgEvents: avg('events'),
    avgPickups: avg('pickups'),
    avgLightningHits: avg('lightning'),
    avgSinks: avg('sinks'),
    avgLobs: avg('lobs'),
    avgLobHits: avg('lobHits'),
    followUpGap: (sum('followUpGap') / Math.max(1, sum('followUps'))).toFixed(0),
    followUpHitRate: (sum('followUpHits') / Math.max(1, sum('followUps'))).toFixed(2),
  };
}

module.exports = { playMatch, run };
if (require.main === module) {
  const n = Number(process.argv[2]) || 200;
  if (process.argv[3] === 'compare') console.table({ blast: run(n), noBlast: run(n, { blast: false }) });
  else console.table(run(n));
}
