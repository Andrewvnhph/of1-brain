// Pure 2D top-down marble physics. No DOM, no randomness: world in -> world out + events.
// Ground model: constant rolling resistance (x frictionMul for weather), external pushes on rolling
// marbles (wind, tornado, slope of the terrain) capped below friction so marbles always stop,
// spin for curve shots, impulse collisions with restitution, fence, hole and sinkhole capture.
// Air model (lob / "cẩu"): ballistic flight, only wind acts, no contact until it lands.
(function (BB) {
  function createBody({ id, x, y, r, owner = null, idx = 0 }) {
    return { id, owner, idx, x, y, r, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hp: 0, shield: 0, ready: false, ignoreWind: false, holeImmune: false, inHole: false, atStart: false, justLanded: false };
  }

  const speed = (b) => Math.hypot(b.vx, b.vy);
  const airborne = (b) => b.z > 0 || b.vz > 0;

  function isAtRest(world) {
    return world.bodies.every((b) => b.vx === 0 && b.vy === 0 && !airborne(b));
  }

  // Tornado: swirl + pull toward the centre, strongest at the middle, zero at the rim.
  function tornadoAccel(b, t) {
    const dx = b.x - t.x;
    const dy = b.y - t.y;
    const d = Math.hypot(dx, dy);
    if (d >= t.r || d < 1) return { x: 0, y: 0 };
    const k = t.strength * (1 - d / t.r);
    return { x: k * ((-dy / d) * 0.85 - (dx / d) * 0.5), y: k * ((dx / d) * 0.85 - (dy / d) * 0.5) };
  }

  function fly(b, dt, world, cfg) {
    const k = cfg.lobWindMul ?? 1.5;
    if (!b.ignoreWind && world.wind) {
      b.vx += world.wind.x * k * dt;
      b.vy += world.wind.y * k * dt;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.vz -= cfg.lobGravity * dt;
    b.z += b.vz * dt;
    if (b.z <= 0) {
      b.z = 0;
      b.vz = 0;
      b.vx *= cfg.lobLandKeep;
      b.vy *= cfg.lobLandKeep;
      b.justLanded = true;
    }
  }

  // v6: slope push, capped separately (slopeCap x friction): steeper than friction = the marble cannot stay there
  // Mountains / hills: capped at slopeCap x friction (steeper than friction = the marble cannot stop there).
  // Sinkhole bowls: capped at sinkCap x friction (they bend passing marbles hard, but you may rest on a rim).
  // The fence holds a marble: the part of the push into a fence it touches is cancelled.
  function slopeAccel(b, world, cfg, fric) {
    const none = { x: 0, y: 0, steep: false };
    if (!world.terrain || !world.hole) return none; // no terrain during the lag throw: both lanes stay fair
    const part = (kind, capK) => {
      const gr = BB.terrain.grad(world.terrain, b.x, b.y, kind);
      let x = -cfg.slopeG * gr.x;
      let y = -cfg.slopeG * gr.y;
      const m = Math.hypot(x, y);
      const cap = capK * fric;
      if (m > cap) { x *= cap / m; y *= cap / m; }
      return { x, y };
    };
    const h = part('hills', cfg.slopeCap ?? 0.85);
    const k = part('sinks', cfg.sinkCap ?? 0.85);
    const { w, h: H } = cfg.field;
    const eps = 0.5;
    if ((b.x <= b.r + eps && h.x < 0) || (b.x >= w - b.r - eps && h.x > 0)) h.x = 0;
    if ((b.y <= b.r + eps && h.y < 0) || (b.y >= H - b.r - eps && h.y > 0)) h.y = 0;
    let steep = Math.hypot(h.x, h.y) > fric;
    if (steep) {
      for (const o of world.bodies) {
        if (o === b || airborne(o)) continue;
        const dx = o.x - b.x;
        const dy = o.y - b.y;
        if (Math.hypot(dx, dy) <= b.r + o.r + 0.5 && dx * h.x + dy * h.y > 0) { steep = false; break; }
      }
    }
    return { x: h.x + k.x, y: h.y + k.y, steep, hill: h };
  }

  function roll(b, dt, world, cfg) {
    let s = speed(b);
    const fric = cfg.friction * (world.frictionMul || 1);
    const sl = slopeAccel(b, world, cfg, fric);
    const steep = sl.steep;
    if (s === 0) {
      if (!steep) return;
      // left on a steep flank (teleported there): it starts to slide downhill
      const hm = Math.hypot(sl.hill.x, sl.hill.y) || 1;
      const v = cfg.restSpeed + fric * dt + 1;
      b.vx = (sl.hill.x / hm) * v;
      b.vy = (sl.hill.y / hm) * v;
      s = speed(b);
    }
    // weather pushes (only while rolling): wind + tornadoes, capped below friction
    let ax = 0;
    let ay = 0;
    if (!b.ignoreWind && world.wind) { ax += world.wind.x; ay += world.wind.y; }
    for (const t of world.tornadoes || []) { const p = tornadoAccel(b, t); ax += p.x; ay += p.y; }
    const am = Math.hypot(ax, ay);
    const cap = (cfg.extAccelCap ?? 0.85) * fric;
    if (am > cap) { ax *= cap / am; ay *= cap / am; }
    ax += sl.x;
    ay += sl.y;
    // spin (curve shot): sideways to the motion, so it bends the path without adding speed
    if (b.spin) {
      ax += b.spin * (b.vy / s);
      ay += b.spin * (-b.vx / s);
      b.spin *= Math.exp(-dt / (cfg.curveDecay || 0.9));
      if (Math.abs(b.spin) < 1) b.spin = 0;
    }
    if (ax || ay) {
      b.vx += ax * dt;
      b.vy += ay * dt;
      s = speed(b);
    }
    const drop = fric * dt;
    if (s <= drop || s - drop < cfg.restSpeed) {
      if (steep) {
        // too steep to stop here: it rolls back down the slope, at a speed that keeps growing (never a crawl)
        const hm = Math.hypot(sl.hill.x, sl.hill.y) || 1;
        const v = cfg.restSpeed + drop + 1 + (hm - fric) * dt;
        b.vx = (sl.hill.x / hm) * v;
        b.vy = (sl.hill.y / hm) * v;
      } else {
        b.vx = 0;
        b.vy = 0;
      }
      b.spin = 0;
    } else {
      const k = (s - drop) / s;
      b.vx *= k;
      b.vy *= k;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.inHole = false;
    b.atStart = false; // knocked off the start line (or shot from it)
  }

  function walls(b, cfg) {
    const { w, h } = cfg.field;
    const e = cfg.wallRestitution;
    if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * e; }
    if (b.x > w - b.r) { b.x = w - b.r; b.vx = -Math.abs(b.vx) * e; }
    if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy) * e; }
    if (b.y > h - b.r) { b.y = h - b.r; b.vy = -Math.abs(b.vy) * e; }
  }

  function collide(a, b, cfg, events) {
    if (airborne(a) || airborne(b)) return; // a flying marble passes over everything
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    let dist = Math.hypot(dx, dy);
    const minD = a.r + b.r;
    if (dist >= minD) return;
    if (dist === 0) { dx = 1; dy = 0; dist = 1e-6; } // landed dead centre
    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = (minD - dist) / 2;
    a.x -= nx * overlap; a.y -= ny * overlap;
    b.x += nx * overlap; b.y += ny * overlap;
    const landing = a.justLanded || b.justLanded;
    const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    let j;
    if (rel < 0) j = (-(1 + cfg.restitution) * rel) / 2; // equal masses (m = 1)
    else if (landing) j = cfg.landImpulse || 160; // "bổ": landing on a marble always knocks it
    else return; // already separating
    a.vx -= j * nx; a.vy -= j * ny;
    b.vx += j * nx; b.vy += j * ny;
    a.inHole = b.inHole = false;
    a.spin = b.spin = 0;
    events.push({ type: 'collide', a: a.id, b: b.id, impulse: j, landing });
  }

  function holeCheck(b, hole, events, bodies) {
    const d = Math.hypot(b.x - hole.x, b.y - hole.y);
    if (b.holeImmune) {
      if (d > hole.r + b.r) b.holeImmune = false;
      return;
    }
    if (b.inHole) return;
    // a marble resting on the rim blocks the hole: snapping to the centre would overlap it
    const blocked = bodies.some((o) => o !== b && Math.hypot(o.x - hole.x, o.y - hole.y) < o.r + b.r);
    if (d < hole.r && speed(b) < hole.captureSpeed && !blocked) {
      b.x = hole.x; b.y = hole.y; b.vx = 0; b.vy = 0; b.spin = 0;
      b.inHole = true;
      events.push({ type: 'hole', id: b.id });
    }
  }

  function sinkCheck(b, terrain, cfg, events) {
    for (const s of terrain.sinks) {
      if (Math.hypot(b.x - s.x, b.y - s.y) < s.pit && speed(b) < (cfg.sinkSpeed || 420)) {
        b.x = s.x; b.y = s.y; b.vx = 0; b.vy = 0; b.spin = 0;
        events.push({ type: 'sink', id: b.id });
        return;
      }
    }
  }

  function driftTornado(t, dt, cfg) {
    t.x += t.vx * dt;
    t.y += t.vy * dt;
    const { w, h } = cfg.field;
    if (t.x < 0 || t.x > w) { t.vx = -t.vx; t.x = Math.max(0, Math.min(w, t.x)); }
    if (t.y < 0 || t.y > h) { t.vy = -t.vy; t.y = Math.max(0, Math.min(h, t.y)); }
  }

  function pickupCheck(b, pickups, cfg, events) {
    for (let i = pickups.length - 1; i >= 0; i--) {
      const p = pickups[i];
      if (Math.hypot(b.x - p.x, b.y - p.y) < b.r + (cfg.pickupR || 14)) {
        pickups.splice(i, 1);
        events.push({ type: 'pickup', id: b.id, pickup: p });
      }
    }
  }

  /** Explosion at `at`: radial push, linear falloff to 0 at blastR, scaled by k (0..1). Grounded marbles only. Returns ids pushed. */
  function blast(world, at, cfg, k = 1) {
    const ids = [];
    for (const b of world.bodies) {
      if (airborne(b)) continue;
      let dx = b.x - at.x;
      let dy = b.y - at.y;
      let d = Math.hypot(dx, dy);
      if (d >= cfg.blastR) continue;
      if (d < 1e-6) { dx = 1; dy = 0; d = 1; }
      const f = cfg.blastPower * k * (1 - d / cfg.blastR);
      b.vx += (dx / d) * f;
      b.vy += (dy / d) * f;
      const s = speed(b);
      const cap = cfg.blastMaxSpeed || cfg.maxSpeed;
      if (s > cap) { b.vx *= cap / s; b.vy *= cap / s; }
      b.inHole = false;
      b.spin = 0;
      ids.push(b.id);
    }
    return ids;
  }

  /** Advance one fixed step. Events: collide {a,b,impulse,landing} | hole {id} | sink {id} | pickup {id,pickup}. */
  function stepWorld(world, dt, cfg) {
    const events = [];
    for (const b of world.bodies) {
      b.justLanded = false;
      b.rolled = !airborne(b) && (b.vx !== 0 || b.vy !== 0); // moved on the ground this step
      if (airborne(b)) fly(b, dt, world, cfg);
      else roll(b, dt, world, cfg);
    }
    for (const t of world.tornadoes || []) driftTornado(t, dt, cfg);
    const n = world.bodies.length;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) collide(world.bodies[i], world.bodies[j], cfg, events);
    for (const b of world.bodies) {
      walls(b, cfg);
      if (airborne(b)) continue;
      if (world.hole) holeCheck(b, world.hole, events, world.bodies);
      if (world.terrain && world.hole && (b.rolled || b.justLanded)) sinkCheck(b, world.terrain, cfg, events);
      if (world.pickups && b.rolled) pickupCheck(b, world.pickups, cfg, events);
    }
    return events;
  }

  BB.physics = { createBody, stepWorld, isAtRest, speed, airborne, driftTornado, blast };
})((globalThis.BanBi = globalThis.BanBi || {}));
if (typeof module !== 'undefined') module.exports = globalThis.BanBi;
