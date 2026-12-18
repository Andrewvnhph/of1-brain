// Rules / turn state machine. Pure logic, no DOM. Phases:
//   lag -> lagRolling -> (lag | aim)      : decide who moves first
//   aim -> rolling -> (aim | over)        : the match
(function (BB) {
  const PLAYER_COLORS = ['#e8553f', '#2f7de1'];

  function createGame(opts = {}) {
    const cfg = { ...BB.CONFIG, ...(opts.config || {}) };
    const names = opts.names || ['Người chơi 1', 'Người chơi 2'];
    const g = {
      cfg,
      seed: opts.seed ?? Date.now(),
      rng: null,
      phase: 'lag',
      players: [0, 1].map((id) => ({
        id,
        name: names[id],
        color: PLAYER_COLORS[id],
        isBot: !!(opts.bots && opts.bots[id]),
        marbles: Array.from({ length: cfg.marblesPerPlayer }, () => ({ hp: cfg.maxHp, broken: false })),
        active: 0,
        powers: [],
        armed: { NO_WIND: false, POWER_SHOT: false },
      })),
      world: { bodies: [], wind: { x: 0, y: 0 }, hole: null },
      turn: 0,
      lagTurn: 0,
      lagResults: [],
      shot: null,
      log: [],
      winner: null,
      shotCount: 0,
    };
    g.rng = BB.rng.create(g.seed);
    rollWind(g);
    BB.events.init(g);
    // own rng stream so the layout never shifts wind / power rolls
    g.world.terrain = cfg.terrain ? BB.terrain.generate(cfg, BB.rng.create((g.seed ^ 0x5bd1e995) >>> 0)) : null;
    return g;
  }

  function log(g, type, text, extra = {}) {
    g.log.push({ type, text, shot: g.shotCount, ...extra });
  }

  function rollWind(g) {
    const ang = g.rng.range(0, Math.PI * 2);
    const str = g.rng.range(0, g.cfg.windMax);
    g.world.wind = { x: Math.cos(ang) * str, y: Math.sin(ang) * str };
  }

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function activeBody(g, p) {
    const pl = g.players[p];
    return g.world.bodies.find((b) => b.owner === p && b.idx === pl.active) || null;
  }

  function freeStartY(g, preferY, self) {
    const { cfg } = g;
    const r = cfg.marbleR;
    for (let k = 0; k < 40; k++) {
      const off = Math.ceil(k / 2) * (2 * r + 4) * (k % 2 ? 1 : -1);
      const y = clamp(preferY + off, r, cfg.field.h - r);
      const p = { x: cfg.startLineX, y };
      if (g.world.bodies.every((b) => b === self || dist(b, p) >= b.r + r + cfg.touchGap + 1)) return y;
    }
    return clamp(preferY, r, cfg.field.h - r);
  }

  function spawn(g, p) {
    const pl = g.players[p];
    const m = pl.marbles[pl.active];
    const body = BB.physics.createBody({ id: `p${p}m${pl.active}`, owner: p, idx: pl.active, x: g.cfg.startLineX, y: 0, r: g.cfg.marbleR });
    body.hp = m.hp;
    body.atStart = true;
    body.ready = false; // v6: must get into the hole before attacking
    body.y = freeStartY(g, g.cfg.field.h / 2 + (p ? 40 : -40), body);
    g.world.bodies.push(body);
    return body;
  }

  function sendToStart(g, body) {
    body.vx = body.vy = 0;
    body.x = g.cfg.startLineX;
    body.atStart = true;
    body.inHole = false;
    body.ready = false; // back on the line: the hole first, again
    body.y = freeStartY(g, body.y, body);
  }

  function startTurn(g) {
    if (g.phase === 'over') return;
    rollWind(g);
    const pl = g.players[g.turn];
    if (!activeBody(g, g.turn) && !pl.marbles[pl.active].broken) spawn(g, g.turn);
    log(g, 'turn', `Lượt ${pl.name}`, { player: g.turn });
    BB.events.onTurnStart(g);
  }

  function skipLag(g, first = 0) {
    g.world.bodies = [];
    g.world.hole = g.cfg.hole;
    g.turn = first;
    g.phase = 'aim';
    startTurn(g);
  }

  function velocity(angle, power, cfg) {
    const v = clamp(power, 0, 1) * cfg.maxSpeed;
    return { vx: Math.cos(angle) * v, vy: Math.sin(angle) * v };
  }

  // ---------- lag (ném bi tới vạch để giành quyền đi trước) ----------
  function lagShoot(g, { angle, power }) {
    if (g.phase !== 'lag') return false;
    const p = g.lagTurn;
    const b = BB.physics.createBody({ id: `lag${p}`, owner: p, x: g.cfg.hole.x, y: g.cfg.lagOriginsY[p], r: g.cfg.marbleR });
    Object.assign(b, velocity(angle, power, g.cfg));
    g.world.hole = null;
    g.world.bodies.push(b);
    g.phase = 'lagRolling';
    g.rollSteps = 0;
    return true;
  }

  function resolveLag(g) {
    g.lagTurn++;
    if (g.lagTurn < 2) {
      rollWind(g);
      g.phase = 'lag';
      return;
    }
    const d = [0, 1].map((p) => {
      const b = g.world.bodies.find((x) => x.id === `lag${p}`);
      return Math.abs(b.x - g.cfg.startLineX);
    });
    g.lagResults = d;
    g.world.bodies = [];
    g.lagTurn = 0;
    if (Math.abs(d[0] - d[1]) < g.cfg.lagTieEps) {
      log(g, 'lagTie', 'Hai bi cách vạch bằng nhau — ném lại');
      rollWind(g);
      g.phase = 'lag';
      return;
    }
    const first = d[0] < d[1] ? 0 : 1;
    log(g, 'lagWin', `${g.players[first].name} gần vạch hơn — đi trước`, { player: first });
    skipLag(g, first);
  }

  // ---------- play ----------
  function placeBody(g, p, x, y) {
    let b = activeBody(g, p);
    if (!b) b = spawn(g, p);
    Object.assign(b, { x, y, vx: 0, vy: 0, atStart: false, inHole: false });
    return b;
  }

  function placeOnStart(g, y) {
    const b = activeBody(g, g.turn);
    if (g.phase !== 'aim' || !b || !b.atStart) return false;
    b.y = freeStartY(g, clamp(y, b.r, g.cfg.field.h - b.r), b);
    return true;
  }

  function takePower(pl, code) {
    const i = pl.powers.indexOf(code);
    if (i < 0) return false;
    pl.powers.splice(i, 1);
    return true;
  }

  function usePower(g, code) {
    if (g.phase !== 'aim') return false;
    const pl = g.players[g.turn];
    const b = activeBody(g, g.turn);
    if (!b || !pl.powers.includes(code)) return false;
    switch (code) {
      case 'HEAL':
        if (b.hp >= g.cfg.maxHp) return false;
        b.hp++;
        break;
      case 'SHIELD':
        if (b.shield >= 1) return false;
        b.shield = 1;
        break;
      case 'NO_WIND':
      case 'POWER_SHOT':
        if (pl.armed[code]) return false;
        pl.armed[code] = true;
        break;
      default:
        return false; // FREE_MOVE goes through freeMove()
    }
    takePower(pl, code);
    syncMarbles(g);
    log(g, 'power', `${pl.name} dùng ${BB.powers.byCode(code).name}`, { player: g.turn, code });
    return true;
  }

  function inSink(g, p, margin = 0) {
    const t = g.world.terrain;
    return !!t && t.sinks.some((s) => dist(s, p) < s.pit + margin);
  }

  function freeMove(g, x, y) {
    if (g.phase !== 'aim') return false;
    const pl = g.players[g.turn];
    const b = activeBody(g, g.turn);
    if (!b || !pl.powers.includes('FREE_MOVE')) return false;
    const { cfg } = g;
    if (dist(b, { x, y }) > cfg.freeMoveRadius) return false;
    if (x < b.r || y < b.r || x > cfg.field.w - b.r || y > cfg.field.h - b.r) return false;
    if (g.world.bodies.some((o) => o !== b && dist(o, { x, y }) < o.r + b.r)) return false;
    if (inSink(g, { x, y }, b.r)) return false;
    Object.assign(b, { x, y, atStart: false, inHole: false });
    // moving into the hole by hand never earns a power
    b.holeImmune = dist(b, cfg.hole) < cfg.hole.r + b.r;
    takePower(pl, 'FREE_MOVE');
    log(g, 'power', `${pl.name} dời bi`, { player: g.turn, code: 'FREE_MOVE' });
    return true;
  }

  // Hand techniques ("thế tay"). tremor = how much this hand position amplifies the shake.
  const TECHNIQUES = {
    STRAIGHT: { name: 'Thẳng', tremor: 1 },
    CURVE_L: { name: 'Vòng trái', tremor: 1.3 },
    CURVE_R: { name: 'Vòng phải', tremor: 1.3 },
    LOB: { name: 'Cẩu', tremor: 1.5 },
  };

  /** Set a body's launch velocity for a technique (no tremor here: shoot() adds it; the bot reuses this to try shots). */
  function launch(b, angle, power, technique, cfg, powerMul = 1, rangeMul = 1) {
    if (technique === 'LOB') {
      const range = clamp(power, 0, 1) * cfg.lobMaxRange * rangeMul;
      const s0 = Math.sqrt(Math.max(1, range) * cfg.lobGravity);
      Object.assign(b, { vx: (Math.cos(angle) * s0) / Math.SQRT2, vy: (Math.sin(angle) * s0) / Math.SQRT2, vz: s0 / Math.SQRT2, z: 0, spin: 0 });
    } else {
      const v0 = velocity(angle, power, cfg);
      Object.assign(b, { vx: v0.vx * powerMul, vy: v0.vy * powerMul, spin: technique === 'CURVE_L' ? cfg.curveSpin : technique === 'CURVE_R' ? -cfg.curveSpin : 0 });
    }
  }

  function shoot(g, { angle, power, technique = 'STRAIGHT' }) {
    if (g.phase !== 'aim') return false;
    const pl = g.players[g.turn];
    const b = activeBody(g, g.turn);
    if (!b) return false;
    const { cfg } = g;
    const tech = TECHNIQUES[technique] ? technique : 'STRAIGHT';
    const T = TECHNIQUES[tech];
    // hand tremor: the harder the flick, the more the hand shakes (seeded, so replays match)
    const shake = g.rng.range(-1, 1) * cfg.tremor * ((cfg.tremorFloor || 0) + power * power) * T.tremor;
    const shake2 = g.rng.range(-1, 1) * cfg.tremor * power * T.tremor;
    angle += shake;
    // power jitter is applied after the 0..1 clamp so a full-power flick can go long as well as short
    launch(b, angle, power, tech, cfg, 1 + shake2 * (cfg.powerJitter || 0), 1 + shake2 * (cfg.lobJitter ?? 0.5));
    b.ignoreWind = pl.armed.NO_WIND;
    b.holeImmune = b.holeImmune || dist(b, g.cfg.hole) < g.cfg.hole.r + b.r;
    b.atStart = false;
    b.inHole = false;
    g.shot = { shooter: g.turn, bodyId: b.id, hits: [], hole: false, sunk: [], technique: tech, powerShot: pl.armed.POWER_SHOT };
    g.rollSteps = 0;
    pl.armed = { NO_WIND: false, POWER_SHOT: false };
    g.shotCount++;
    g.phase = 'rolling';
    return true;
  }

  function collect(g, events) {
    const s = g.shot;
    for (const e of events) {
      // a hole reached only because its own blast threw it there earns nothing (review v4 M1)
      if (e.type === 'hole' && e.id === s.bodyId && !s.blasted) s.hole = true;
      if (e.type === 'sink' && !s.sunk.includes(e.id)) s.sunk.push(e.id);
      if (e.type === 'pickup') {
        const b = g.world.bodies.find((x) => x.id === e.id);
        if (b && b.owner != null) {
          g.players[b.owner].powers.push(e.pickup.code);
          log(g, 'pickup', `${g.players[b.owner].name} nhặt được "${BB.powers.byCode(e.pickup.code).name}"`, { player: b.owner, code: e.pickup.code });
        }
      }
      if (e.type === 'collide' && (e.a === s.bodyId || e.b === s.bodyId)) {
        const other = e.a === s.bodyId ? e.b : e.a;
        const ob = g.world.bodies.find((b) => b.id === other);
        const me = g.world.bodies.find((b) => b.id === s.bodyId);
        if (ob && ob.owner !== s.shooter && g.cfg.holeFirst && me && !me.ready) {
          // v6: not been in the hole yet -> the touch does not count as an attack
          if (!s.notReady) log(g, 'notReady', `Bi của ${g.players[s.shooter].name} chưa vào lỗ — chưa được tấn công`, { player: s.shooter });
          s.notReady = true;
          continue;
        }
        if (ob && ob.owner !== s.shooter && !s.hits.includes(other)) s.hits.push(other);
        if (ob && ob.owner !== s.shooter && !s.blasted && g.cfg.blast) explode(g, e, ob, events);
      }
    }
  }

  // v4: the first hit of a shot explodes; harder hits make bigger blasts (k), nearby marbles are thrown too
  function explode(g, e, ob, events) {
    const { cfg } = g;
    const me = g.world.bodies.find((b) => b.id === g.shot.bodyId);
    const at = { x: (me.x + ob.x) / 2, y: (me.y + ob.y) / 2 };
    const k = clamp(e.impulse / cfg.blastRefImpulse, cfg.blastMinK, 1);
    BB.physics.blast(g.world, at, cfg, k);
    g.shot.blasted = true;
    events.push({ type: "blast", x: at.x, y: at.y, r: cfg.blastR, k });
    log(g, "blast", `BÙM! Va chạm nổ tung, bi văng ra xa`, { player: g.shot.shooter, k });
  }

  function breakMarble(g, body) {
    const pl = g.players[body.owner];
    pl.marbles[body.idx].hp = 0;
    pl.marbles[body.idx].broken = true;
    g.world.bodies = g.world.bodies.filter((b) => b !== body);
    log(g, 'break', `Bi ${body.idx + 1} của ${pl.name} vỡ!`, { player: body.owner });
    const next = pl.marbles.findIndex((m) => !m.broken);
    if (next >= 0) {
      pl.active = next;
      spawn(g, body.owner); // next marble waits on the start line right away (target for the extra turn)
    }
  }

  function syncMarbles(g) {
    for (const b of g.world.bodies) if (b.owner !== null && !String(b.id).startsWith('lag')) g.players[b.owner].marbles[b.idx].hp = b.hp;
  }

  function resolveShot(g) {
    const s = g.shot;
    const { cfg } = g;
    const pl = g.players[s.shooter];
    const me = g.world.bodies.find((b) => b.id === s.bodyId);
    me.ignoreWind = false;
    // lightning first: it strikes where the marbles came to rest, before a break spawns a new marble on the line
    BB.events.strike(g);
    let extra = false;
    let brokeOwner = null;
    const dmg = s.powerShot ? 2 : 1;

    for (const id of s.hits) {
      const e = g.world.bodies.find((b) => b.id === id);
      if (!e) continue;
      extra = true;
      if (e.shield > 0) {
        e.shield--;
        log(g, 'shield', `Khiên của ${g.players[e.owner].name} đỡ cú bắn`, { player: e.owner });
        continue;
      }
      e.hp -= dmg;
      log(g, 'hit', `${pl.name} ${s.technique === 'LOB' ? 'cẩu bổ trúng' : 'bắn trúng'}! -${dmg} máu`, { player: s.shooter, dmg, technique: s.technique });
      if (e.hp <= 0) {
        brokeOwner = e.owner;
        breakMarble(g, e);
      }
    }

    // sinkholes: -1 HP and back to the start line (or break at 0 HP)
    let meSunk = false;
    for (const id of s.sunk || []) {
      const b = g.world.bodies.find((x) => x.id === id);
      if (!b) continue;
      if (b === me) {
        meSunk = true;
        extra = false;
      }
      b.hp -= 1;
      log(g, 'sink', `Bi của ${g.players[b.owner].name} rơi xuống hố sụt! -1 máu`, { player: b.owner });
      if (b.hp <= 0) {
        brokeOwner = b.owner;
        breakMarble(g, b);
      } else sendToStart(g, b);
    }
    const meAlive = g.world.bodies.includes(me);

    let penalized = false;
    for (const id of meSunk || !meAlive ? [] : s.hits) {
      const e = g.world.bodies.find((b) => b.id === id);
      if (e && dist(me, e) <= me.r + e.r + cfg.touchGap) {
        penalized = true;
        if (me.hp > 1) me.hp--;
        pl.powers = [];
        pl.armed = { NO_WIND: false, POWER_SHOT: false };
        me.shield = 0;
        sendToStart(g, me);
        extra = false;
        log(g, 'penalty', `Hai bi dính nhau — ${pl.name} bị phạt, về vạch`, { player: s.shooter });
        break;
      }
    }

    // must still be in the hole at rest (an enemy may have knocked it out after capture)
    if (s.hole && meAlive && !meSunk && me.inHole && !penalized) {
      const code = BB.powers.roll(g.rng);
      pl.powers.push(code);
      extra = true;
      log(g, 'holePower', `${pl.name} lọt lỗ! Nhận "${BB.powers.byCode(code).name}" + thêm lượt`, { player: s.shooter, code });
      if (g.cfg.holeFirst && !me.ready) log(g, 'ready', `Bi của ${pl.name} đã vào lỗ — được phép tấn công`, { player: s.shooter });
      me.ready = true;
    }

    syncMarbles(g);
    g.shot = null;

    for (const p of [1 - s.shooter, s.shooter]) {
      // a player can now also lose on their own shot (last marble into a sinkhole)
      if (g.players[p].marbles.every((m) => m.broken)) {
        g.phase = 'over';
        g.winner = 1 - p;
        log(g, 'win', `${g.players[1 - p].name} thắng!`, { player: 1 - p });
        return;
      }
    }
    if (meSunk) {
      // the shooter fell into a sinkhole: the turn always passes, even if an enemy marble broke too
      g.turn = 1 - s.shooter;
    } else if (brokeOwner !== null) {
      // v2: the player whose marble just broke moves next (with the new marble on the start line)
      g.turn = brokeOwner;
    } else if (!extra) g.turn = 1 - g.turn;
    else log(g, 'extra', `${pl.name} được đi tiếp`, { player: s.shooter });
    g.phase = 'aim';
    startTurn(g);
  }

  /** Advance the simulation by one fixed step; returns the physics events of that step. */
  function tick(g, dt = g.cfg.dt) {
    if (g.phase !== 'rolling' && g.phase !== 'lagRolling') return [];
    g.rollSteps = (g.rollSteps || 0) + 1;
    if (g.rollSteps > (g.cfg.maxShotSteps || 120 * 60)) {
      settle(g); // safety net: a shot always ends, in the browser too
      return [];
    }
    const events = BB.physics.stepWorld(g.world, dt, g.cfg);
    if (g.phase === 'rolling') collect(g, events);
    if (BB.physics.isAtRest(g.world)) {
      if (g.phase === 'lagRolling') resolveLag(g);
      else resolveShot(g);
    }
    return events;
  }

  // stop everything and resolve now (a tick could restart a marble left on a steep flank)
  function settle(g) {
    for (const b of g.world.bodies) { b.vx = b.vy = 0; b.z = b.vz = 0; b.spin = 0; }
    if (g.phase === 'lagRolling') resolveLag(g);
    else if (g.phase === 'rolling') resolveShot(g);
  }

  function simulateUntilRest(g, maxSteps = 120 * 60) {
    for (let i = 0; i < maxSteps && (g.phase === 'rolling' || g.phase === 'lagRolling'); i++) tick(g);
    if (g.phase === 'rolling' || g.phase === 'lagRolling') settle(g);
  }

  BB.game = {
    createGame, skipLag, lagShoot, shoot, tick, simulateUntilRest,
    activeBody, placeBody, placeOnStart, usePower, freeMove, TECHNIQUES, inSink, launch,
  };
})((globalThis.BanBi = globalThis.BanBi || {}));
if (typeof module !== 'undefined') module.exports = globalThis.BanBi;
