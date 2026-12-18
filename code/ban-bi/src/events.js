// v2 random events + extreme weather. Pure logic driven by the game's seeded rng.
// Every few turns one event starts and lasts cfg.eventTurns turns. Effects live on g.world
// (frictionMul, tornadoes, pickups) so physics applies them; lightning strikes are resolved by game.js.
(function (BB) {
  const LIST = [
    { type: 'POWER_DROP', icon: '🎁', name: 'Mưa chức năng', desc: 'Rơi chức năng xuống sân — bi lăn qua thì nhặt được' },
    { type: 'SANDSTORM', icon: '🌵', name: 'Bão cát', desc: 'Cát sa mạc phủ sân: ma sát tăng, bi lăn rất ngắn' },
    { type: 'TORNADO', icon: '🌪', name: 'Lốc xoáy', desc: '2–3 cơn lốc xoáy, mỗi cơn trôi một hướng: bi lăn qua bị cuốn lệch' },
    { type: 'LIGHTNING', icon: '⚡', name: 'Sấm sét', desc: '2–3 vòng cảnh báo mỗi lượt: cuối cú bắn sét đánh, bi trong vòng làm chủ mất hết chức năng' },
    { type: 'RAIN', icon: '🌧', name: 'Mưa', desc: 'Sân trơn trượt: ma sát giảm, bi lăn rất xa' },
  ];
  const TYPES = LIST.map((e) => e.type);
  const byType = (t) => LIST.find((e) => e.type === t);

  const gap = (g) => Math.floor(g.rng.range(g.cfg.eventGap[0], g.cfg.eventGap[1] + 1));

  function init(g) {
    g.events = { nextIn: gap(g), active: null, count: 0 };
    g.world.frictionMul = 1;
    g.world.tornadoes = [];
    g.world.pickups = [];
  }

  /** Random free spot: inside the field margin, away from the hole, the start line and every marble. */
  function freeSpot(g, margin = 80) {
    const { cfg } = g;
    for (let k = 0; k < 60; k++) {
      const p = { x: g.rng.range(margin, cfg.field.w - margin), y: g.rng.range(margin, cfg.field.h - margin) };
      const okHole = Math.hypot(p.x - cfg.hole.x, p.y - cfg.hole.y) > cfg.hole.r + 60;
      const okLine = Math.abs(p.x - cfg.startLineX) > 40;
      const okBodies = g.world.bodies.every((b) => Math.hypot(p.x - b.x, p.y - b.y) > b.r + 40);
      const t = g.world.terrain;
      const okSink = !t || t.sinks.every((s) => Math.hypot(p.x - s.x, p.y - s.y) > s.pit + 40);
      if (okHole && okLine && okBodies && okSink) return p;
    }
    return { x: cfg.field.w / 2, y: cfg.field.h / 2 };
  }

  const count = (g, [lo, hi]) => lo + Math.floor(g.rng.next() * (hi - lo + 1));
  // n spots, each at least `apart` from the others (falls back to whatever it found after many tries)
  function spread(g, n, pick, apart) {
    const out = [];
    for (let k = 0; k < 80 && out.length < n; k++) {
      const p = pick();
      if (out.every((q) => Math.hypot(p.x - q.x, p.y - q.y) > apart)) out.push(p);
    }
    return out;
  }

  function chooseStrikes(g) {
    const { cfg } = g;
    return spread(g, count(g, cfg.lightningCount || [1, 1]), () => chooseStrike(g), cfg.lightningR * 2.2);
  }

  function chooseStrike(g) {
    const { cfg } = g;
    // lightning likes marbles: 60% aimed near a random marble, otherwise anywhere
    const bodies = g.world.bodies;
    let p;
    if (bodies.length && g.rng.next() < 0.6) {
      const b = g.rng.pick(bodies);
      p = { x: b.x + g.rng.range(-40, 40), y: b.y + g.rng.range(-40, 40) };
    } else p = freeSpot(g, 60);
    return { x: p.x, y: p.y, r: cfg.lightningR };
  }

  function begin(g, type) {
    if (g.events.active) end(g);
    const { cfg } = g;
    const ev = { type, turnsLeft: cfg.eventTurns };
    g.events.active = ev;
    g.events.count++;
    if (type === 'SANDSTORM') g.world.frictionMul = cfg.sandFrictionMul;
    if (type === 'RAIN') g.world.frictionMul = cfg.rainFrictionMul;
    if (type === 'TORNADO') {
      const spots = spread(g, count(g, cfg.tornado.count || [1, 1]), () => freeSpot(g, cfg.tornado.r), cfg.tornado.r * 2);
      g.world.tornadoes = spots.map((p) => {
        const a = g.rng.range(0, Math.PI * 2); // each tornado wanders its own way
        return { x: p.x, y: p.y, r: cfg.tornado.r, vx: Math.cos(a) * cfg.tornado.speed, vy: Math.sin(a) * cfg.tornado.speed, strength: cfg.tornado.strength };
      });
    }
    if (type === 'LIGHTNING') ev.strikes = chooseStrikes(g);
    if (type === 'POWER_DROP') {
      g.world.pickups = Array.from({ length: cfg.pickupCount }, (_, i) => ({ id: `k${g.events.count}-${i}`, ...freeSpot(g), code: BB.powers.roll(g.rng) }));
    }
    const d = byType(type);
    g.log.push({ type: 'event', text: `${d.icon} Sự kiện: ${d.name} — ${d.desc} (${cfg.eventTurns} lượt)`, event: type, shot: g.shotCount });
  }

  function end(g) {
    const ev = g.events.active;
    if (!ev) return;
    g.world.frictionMul = 1;
    g.world.tornadoes = [];
    g.world.pickups = [];
    g.events.active = null;
    g.events.nextIn = gap(g);
    g.log.push({ type: 'eventEnd', text: `${byType(ev.type).name} đã qua`, event: ev.type, shot: g.shotCount });
  }

  /** Called at the start of every turn (after the wind roll). */
  function onTurnStart(g) {
    const ev = g.events.active;
    if (ev) {
      ev.turnsLeft--;
      if (ev.turnsLeft <= 0) end(g);
      else {
        if (ev.type === 'TORNADO') {
          for (const t of g.world.tornadoes) {
            // drift between turns and wobble its heading a little
            const a = Math.atan2(t.vy, t.vx) + g.rng.range(-0.6, 0.6);
            const sp = g.cfg.tornado.speed;
            t.vx = Math.cos(a) * sp;
            t.vy = Math.sin(a) * sp;
            BB.physics.driftTornado(t, g.cfg.tornado.hop, g.cfg);
          }
        }
        if (ev.type === 'LIGHTNING') ev.strikes = chooseStrikes(g);
      }
      return;
    }
    if (!g.cfg.events) return;
    g.events.nextIn--;
    if (g.events.nextIn <= 0) begin(g, g.rng.pick(TYPES));
  }

  /** End of a shot: resolve the lightning warned at the start of the turn. */
  function strike(g) {
    const ev = g.events.active;
    if (!ev || ev.type !== 'LIGHTNING' || !ev.strikes || !ev.strikes.length) return;
    const burnt = new Set();
    for (const s of ev.strikes) {
      const hit = new Set();
      for (const b of g.world.bodies) if (Math.hypot(b.x - s.x, b.y - s.y) <= s.r + b.r) hit.add(b.owner);
      for (const p of hit) {
        const pl = g.players[p];
        const lost = pl.powers.length + (pl.armed.NO_WIND ? 1 : 0) + (pl.armed.POWER_SHOT ? 1 : 0);
        pl.powers = [];
        pl.armed = { NO_WIND: false, POWER_SHOT: false };
        for (const b of g.world.bodies) if (b.owner === p) b.shield = 0;
        const again = burnt.has(p);
        burnt.add(p);
        g.log.push({ type: 'lightning', text: `⚡ Sét đánh trúng bi của ${pl.name}${again ? ' lần nữa' : ''} — ${lost ? 'mất hết chức năng' : 'may mà chưa có chức năng'}`, player: p, shot: g.shotCount, at: { x: s.x, y: s.y } });
      }
      if (!hit.size) g.log.push({ type: 'lightningMiss', text: '⚡ Sét đánh xuống đất trống', shot: g.shotCount, at: { x: s.x, y: s.y } });
    }
    ev.strikes = [];
  }

  BB.events = { LIST, TYPES, byType, init, begin, end, onTurnStart, strike };
})((globalThis.BanBi = globalThis.BanBi || {}));
if (typeof module !== 'undefined') module.exports = globalThis.BanBi;
