// v3 terrain: a height field made of Gaussian hills (a > 0) and sinkhole bowls (a < 0) with a pit.
// Pure + seeded. Physics turns the gradient into a slope acceleration: accel = -slopeG * grad(h).
(function (BB) {
  // h(x, y) = sum a * exp(-d^2 / (2 s^2))
  function bumps(t) {
    return t.hills.concat(t.sinks);
  }

  function height(t, x, y) {
    let h = 0;
    for (const b of bumps(t)) {
      const d2 = (x - b.x) ** 2 + (y - b.y) ** 2;
      h += b.a * Math.exp(-d2 / (2 * b.s * b.s));
    }
    return h;
  }

  /** Gradient of the height field; `kind` = 'hills' | 'sinks' limits it to one kind of bump. */
  function grad(t, x, y, kind) {
    let gx = 0;
    let gy = 0;
    for (const b of kind === 'hills' ? t.hills : kind === 'sinks' ? t.sinks : bumps(t)) {
      const dx = x - b.x;
      const dy = y - b.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 16 * b.s * b.s) continue; // negligible beyond 4 sigma
      const k = (-b.a * Math.exp(-d2 / (2 * b.s * b.s))) / (b.s * b.s);
      gx += k * dx;
      gy += k * dy;
    }
    return { x: gx, y: gy };
  }

  /**
   * Seeded layout (v6).
   * - Mountains: tall, between the hole and the start line, with passes between them (a strong shot, a curve or a lob gets past).
   * - Low hills: anywhere clear of the hole and the start line.
   * - Sinkholes: wide, deep bowls clear of the hole, the start line and the mountains.
   */
  function generate(cfg, rng) {
    const tc = cfg.terrainGen;
    const { w, h } = cfg.field;
    const hills = [];
    const sinks = [];
    const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
    const round = (o) => ({ ...o, x: Math.round(o.x), y: Math.round(o.y), a: Math.round(o.a), s: Math.round(o.s) });
    // mountains
    for (let k = 0; k < 800 && hills.length < (tc.mountains || 0); k++) {
      const s = rng.range(tc.mountainS[0], tc.mountainS[1]);
      const lo = cfg.hole.x + 2.1 * s;
      const hi = cfg.startLineX - 3.2 * s; // the start line stays gentle (marbles wait there)
      if (hi <= lo) break;
      // two ridges, one above and one below a valley that runs along the hole's row to the start line
      const top = hills.length % 2 === 0;
      const edge = cfg.hole.y + (top ? -1 : 1) * Math.max(s + (tc.valley || 0), 2.6 * s); // the valley floor stays gentle
      const y = top ? rng.range(Math.min(90, edge), edge) : rng.range(edge, Math.max(h - 90, edge));
      const p = { x: rng.range(lo, hi), y, s, a: rng.range(tc.mountainA[0], tc.mountainA[1]) };
      // a pass between two mountains: their bases (1 sigma) leave a gap of ~ one marble run
      // same ridge: the ridge is narrow now (valley + start line kept gentle), so only the bases must not merge
      if (!hills.every((q) => dist(p, q) > p.s + q.s + ((q.y < cfg.hole.y) === top ? 20 : 110))) continue;
      hills.push(round(p));
    }
    const mountains = hills.slice();
    // low hills
    for (let k = 0; k < 400 && hills.length < mountains.length + (tc.hills || 0); k++) {
      const s = rng.range(tc.hillS[0], tc.hillS[1]);
      const p = { x: rng.range(120, w - 120), y: rng.range(100, h - 100), s, a: rng.range(tc.hillA[0], tc.hillA[1]) };
      if (dist(p, cfg.hole) < 1.6 * s + 60) continue;
      if (Math.abs(p.x - cfg.startLineX) < 1.6 * s) continue;
      if (!hills.every((q) => dist(p, q) > p.s + q.s)) continue;
      hills.push(round(p));
    }
    // sinkholes
    const S = tc.sinkS;
    for (let k = 0; k < 800 && sinks.length < tc.sinks; k++) {
      const p = { x: rng.range(150, w - 150), y: rng.range(100, h - 100) };
      if (dist(p, cfg.hole) <= 2.6 * S + cfg.hole.r) continue;
      if (Math.abs(p.x - cfg.startLineX) <= 2.6 * S) continue;
      if (Math.abs(p.y - cfg.hole.y) <= 1.2 * S + 2) continue; // keep the valley's floor (the way to the hole) open
      if (!sinks.every((q) => dist(p, q) > 4 * S)) continue;
      if (!mountains.every((q) => dist(p, q) > q.s * 1.3 + 2 * S)) continue;
      sinks.push({ x: Math.round(p.x), y: Math.round(p.y), a: -tc.sinkA, s: S, pit: tc.pit });
    }
    return { hills, sinks };
  }

  BB.terrain = { generate, height, grad };
})((globalThis.BanBi = globalThis.BanBi || {}));
if (typeof module !== 'undefined') module.exports = globalThis.BanBi;
