// Simple computer opponent: picks hole vs attack, uses powers, aims with wind compensation + noise.
(function (BB) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  /** Spend powers that are always worth it before the shot (mutates game through the public API). */
  function prepare(g, target) {
    const G = BB.game;
    const pl = g.players[g.turn];
    const me = G.activeBody(g, g.turn);
    if (!me) return;
    if (pl.powers.includes('HEAL') && me.hp < g.cfg.maxHp) G.usePower(g, 'HEAL');
    if (pl.powers.includes('SHIELD')) G.usePower(g, 'SHIELD');
    if (pl.powers.includes('NO_WIND')) G.usePower(g, 'NO_WIND');
    // lightning warning on me: spend what I can before it is burnt
    const ev = g.events && g.events.active;
    const doomed = ev && (ev.strikes || []).some((s) => Math.hypot(me.x - s.x, me.y - s.y) <= s.r + me.r);
    if ((doomed || (target && target.kind === 'foe')) && pl.powers.includes('POWER_SHOT')) G.usePower(g, 'POWER_SHOT');
    if (target && pl.powers.includes('FREE_MOVE')) {
      const d = Math.hypot(target.x - me.x, target.y - me.y);
      const step = Math.min(g.cfg.freeMoveRadius * 0.8, Math.max(0, d - 80));
      if (step > 10) G.freeMove(g, me.x + ((target.x - me.x) / d) * step, me.y + ((target.y - me.y) / d) * step);
    }
  }

  function chooseTarget(g, rng) {
    const G = BB.game;
    const me = G.activeBody(g, g.turn);
    const foe = G.activeBody(g, 1 - g.turn);
    const pl = g.players[g.turn];
    // a power token on the field: roll through the nearest one (overshoot so it is collected on the way)
    const tokens = g.world.pickups || [];
    if (tokens.length && rng.next() < 0.7) {
      const near = tokens.reduce((a, b) => (Math.hypot(a.x - me.x, a.y - me.y) <= Math.hypot(b.x - me.x, b.y - me.y) ? a : b));
      return { kind: 'pickup', x: near.x, y: near.y };
    }
    // v6 rule: not been in the hole yet -> the hole is the only useful target
    const mustHole = g.cfg.holeFirst && !me.ready;
    const goHole = !foe || mustHole || (me.atStart && pl.powers.length === 0 && rng.next() < 0.45);
    if (goHole) return { kind: 'hole', x: g.cfg.hole.x, y: g.cfg.hole.y };
    return { kind: 'foe', x: foe.x, y: foe.y };
  }

  /** Is the straight ground path from a to b blocked by a sinkhole pit or a tall hill? */
  function pathBlocked(g, a, b) {
    const t = g.world.terrain;
    if (!t) return false;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const L = Math.hypot(dx, dy) || 1;
    const near = (p, rad) => {
      const u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (L * L)));
      return Math.hypot(a.x + u * dx - p.x, a.y + u * dy - p.y) < rad;
    };
    return t.sinks.some((s) => near(s, 2 * s.s)) || t.hills.some((h) => h.a >= 50 && near(h, h.s));
  }

  /**
   * v6: terrain in the way -> try shots on a copy of the field (no hand tremor) and keep the best one.
   * Straight (stronger), curves left / right aimed wide, and a lob when in range. Score: 0 = hit / in the hole.
   */
  function searchShot(g, me, target) {
    const { cfg } = g;
    const G = BB.game;
    const noWind = g.players[g.turn].armed.NO_WIND;
    const foe = target.kind === 'foe' ? g.world.bodies.find((b) => b.owner !== me.owner && Math.hypot(b.x - target.x, b.y - target.y) < 1) : null;
    const base = Math.atan2(target.y - me.y, target.x - me.x);
    const d = Math.hypot(target.x - me.x, target.y - me.y);
    const tries = [];
    for (const o of [-0.15, 0, 0.15]) for (const p of [0.6, 0.75, 0.9, 1]) tries.push({ angle: base + o, power: p, technique: 'STRAIGHT' });
    for (const technique of ['CURVE_L', 'CURVE_R']) for (let o = -0.8; o <= 0.81; o += 0.2) for (const p of [0.6, 0.75, 0.9]) tries.push({ angle: base + o, power: p, technique });
    if (d < cfg.lobMaxRange * 0.95) {
      const lp = lobPlan(g, me, target, d).power;
      for (const k of [0.92, 1, 1.08]) tries.push({ angle: base, power: Math.min(1, lp * k), technique: 'LOB' });
    }
    let best = null;
    for (const t of tries) {
      let score = trySim(g, me, foe, target, t, noWind);
      // robust only: a promising shot must still work a little weaker (the bot's own hand is not exact)
      for (const v of [{ power: t.power * 0.96 }, { angle: t.angle + 0.025 }, { angle: t.angle - 0.025 }]) {
        if (score >= 40) break;
        score = Math.max(score, trySim(g, me, foe, target, { ...t, ...v }, noWind));
      }
      if (!best || score < best.score) best = { ...t, score };
      if (score === 0) break;
    }
    return best;
  }

  function trySim(g, me, foe, target, t, noWind) {
    const { cfg } = g;
    const bodies = g.world.bodies.map((b) => ({ ...b }));
    const m = bodies.find((b) => b.id === me.id);
    const world = { bodies, wind: noWind ? { x: 0, y: 0 } : g.world.wind, hole: g.world.hole, terrain: g.world.terrain, frictionMul: g.world.frictionMul, tornadoes: (g.world.tornadoes || []).map((x) => ({ ...x })), pickups: [] };
    BB.game.launch(m, t.angle, t.power, t.technique, cfg);
    m.atStart = false;
    m.holeImmune = Math.hypot(m.x - cfg.hole.x, m.y - cfg.hole.y) < cfg.hole.r + m.r;
    let minD = Infinity;
    let sunk = false;
    let hit = false;
    let holed = false;
    for (let i = 0; i < 900; i++) {
      const ev = BB.physics.stepWorld(world, cfg.dt, cfg);
      for (const e of ev) {
        if (!hit && foe && e.type === 'collide' && (e.a === m.id || e.b === m.id) && (e.a === foe.id || e.b === foe.id)) {
          hit = true;
          // the explosion throws both marbles: keep simulating to see where the shooter ends up
          if (cfg.blast) {
            const o = world.bodies.find((b) => b.id === foe.id);
            const k = Math.max(cfg.blastMinK, Math.min(1, e.impulse / cfg.blastRefImpulse));
            BB.physics.blast(world, { x: (m.x + o.x) / 2, y: (m.y + o.y) / 2 }, cfg, k);
          }
        }
        if (target.kind === 'hole' && e.type === 'hole' && e.id === m.id) holed = true;
        if (e.type === 'sink' && e.id === m.id) sunk = true;
      }
      minD = Math.min(minD, Math.hypot(m.x - target.x, m.y - target.y));
      if (sunk || holed || BB.physics.isAtRest(world)) break;
    }
    if (sunk) return 600 + minD;
    if (hit || holed) return 0;
    const end = Math.hypot(m.x - target.x, m.y - target.y);
    return target.kind === 'hole' ? end : minD;
  }

  /** Lob ("cẩu"): land on a marble to strike it ("bổ"), or land short of the hole and roll in. */
  function lobPlan(g, me, target, d) {
    const { cfg } = g;
    const fric = cfg.friction * (g.world.frictionMul || 1);
    // after landing it keeps lobLandKeep of the horizontal speed: extra roll = keep^2 * range * g / (4 * fric)
    const rollPerRange = (cfg.lobLandKeep ** 2 * cfg.lobGravity) / (4 * fric);
    const range = target.kind === 'foe' ? d : d / (1 + rollPerRange);
    return { power: Math.min(1, range / cfg.lobMaxRange), technique: 'LOB' };
  }

  /** Returns {angle, power, target, technique}. Pure w.r.t. the game (only reads it). */
  function plan(g, rng, target) {
    const G = BB.game;
    const { cfg } = g;
    const me = G.activeBody(g, g.turn);
    target = target || chooseTarget(g, rng);
    const dx = target.x - me.x;
    const dy = target.y - me.y;
    const d = Math.max(1, Math.hypot(dx, dy));
    // terrain in the way, or the plain shot would drop my own marble into a sinkhole -> search
    const plain = { angle: Math.atan2(dy, dx), power: clamp(Math.sqrt(2 * cfg.friction * (g.world.frictionMul || 1) * Math.max(1, target.kind === 'foe' ? d - 2 * cfg.marbleR + 140 : target.kind === 'pickup' ? d + 60 : d)) / cfg.maxSpeed, 0.05, 1), technique: 'STRAIGHT' };
    const risky = g.world.terrain && trySim(g, me, target.kind === 'foe' ? g.world.bodies.find((b) => b.owner !== me.owner && Math.hypot(b.x - target.x, b.y - target.y) < 1) : null, target, plain, g.players[g.turn].armed.NO_WIND) >= 600;
    if (risky || pathBlocked(g, me, target)) {
      const s = searchShot(g, me, target);
      if (s) return { angle: s.angle + rng.range(-0.02, 0.02), power: clamp(s.power * rng.range(0.98, 1.02), 0.05, 1), target, technique: s.technique };
    }
    const lob = null;
    const travel = target.kind === 'foe' ? d - 2 * cfg.marbleR + 140 : target.kind === 'pickup' ? d + 60 : d;
    const fric = cfg.friction * (g.world.frictionMul || 1);
    let speed = Math.sqrt(2 * fric * Math.max(travel, 1));
    let angle = Math.atan2(dy, dx);
    // wind compensation: aim against the sideways drift (0.5 * w_perp * t^2) over the travel time
    if (!g.players[g.turn].armed.NO_WIND) {
      const w = g.world.wind;
      const perp = -Math.sin(angle) * w.x + Math.cos(angle) * w.y;
      const along = Math.cos(angle) * w.x + Math.sin(angle) * w.y;
      const t = speed / fric;
      angle -= Math.atan2(0.5 * perp * t * t * 0.6, d);
      speed = Math.sqrt(Math.max(1, speed * speed - 2 * along * d * 0.5));
    }
    angle += rng.range(-0.035, 0.035);
    if (lob) return { angle: Math.atan2(dy, dx) + rng.range(-0.02, 0.02), power: clamp(lob.power * rng.range(0.97, 1.03), 0.05, 1), target, technique: 'LOB' };
    const power = clamp((speed / cfg.maxSpeed) * rng.range(0.96, 1.04), 0.05, 1);
    return { angle, power, target, technique: 'STRAIGHT' };
  }

  /** Full bot turn: choose target, spend powers, return the shot to fire. */
  function takeTurn(g, rng) {
    const me = BB.game.activeBody(g, g.turn);
    if (me && me.atStart) BB.game.placeOnStart(g, me.y + rng.range(-60, 60));
    const target = chooseTarget(g, rng);
    prepare(g, target);
    return plan(g, rng, target);
  }

  /** Lag throw: aim at the start line. */
  function lagPlan(g, rng) {
    const d = g.cfg.startLineX - g.cfg.hole.x;
    const speed = Math.sqrt(2 * g.cfg.friction * d) * rng.range(0.93, 1.03);
    return { angle: rng.range(-0.03, 0.03), power: clamp(speed / g.cfg.maxSpeed, 0.05, 1) };
  }

  BB.bot = { plan, takeTurn, lagPlan, chooseTarget, prepare, pathBlocked, searchShot };
})((globalThis.BanBi = globalThis.BanBi || {}));
if (typeof module !== 'undefined') module.exports = globalThis.BanBi;
