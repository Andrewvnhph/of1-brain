// Canvas renderer (browser only). Reads game state + ui state, draws one frame. Never mutates the game.
// World layer is drawn through the camera (ui.cam = {x, y, zoom}); HUD layer (wind, minimap, weather) in screen space.
(function (BB) {
  let groundCache = null;

  function ground(cfg, terrain) {
    const key = JSON.stringify([cfg.field, terrain]);
    if (groundCache && groundCache.key === key) return groundCache.canvas;
    const c = document.createElement('canvas');
    c.width = cfg.field.w;
    c.height = cfg.field.h;
    const x = c.getContext('2d');
    const grad = x.createRadialGradient(cfg.field.w / 2, cfg.field.h / 2, 80, cfg.field.w / 2, cfg.field.h / 2, cfg.field.w * 0.7);
    grad.addColorStop(0, '#c9a46b');
    grad.addColorStop(1, '#a37f4a');
    x.fillStyle = grad;
    x.fillRect(0, 0, c.width, c.height);
    // dirt speckles + pebbles + grass tufts (fixed seed so the yard looks the same every game)
    const r = BB.rng.create(2024);
    const area = (c.width * c.height) / (960 * 600);
    for (let i = 0; i < 2600 * area; i++) {
      x.fillStyle = `rgba(${r.next() < 0.5 ? '70,48,20' : '235,215,170'},${r.range(0.05, 0.18)})`;
      x.fillRect(r.range(0, c.width), r.range(0, c.height), r.range(1, 3), r.range(1, 3));
    }
    for (let i = 0; i < 40 * area; i++) {
      x.fillStyle = `rgba(110,90,60,${r.range(0.25, 0.5)})`;
      x.beginPath();
      x.ellipse(r.range(0, c.width), r.range(0, c.height), r.range(2, 5), r.range(1.5, 4), r.range(0, 3), 0, Math.PI * 2);
      x.fill();
    }
    for (let i = 0; i < 30; i++) {
      const gx = r.next() < 0.5 ? r.range(0, 60) : r.range(c.width - 60, c.width);
      const gy = r.range(0, c.height);
      x.strokeStyle = `rgba(80,110,40,${r.range(0.4, 0.7)})`;
      x.lineWidth = 1.5;
      for (let k = 0; k < 6; k++) {
        x.beginPath();
        x.moveTo(gx + k * 2, gy);
        x.lineTo(gx + k * 2 + r.range(-4, 4), gy - r.range(6, 14));
        x.stroke();
      }
    }
    x.strokeStyle = 'rgba(60,40,15,0.35)';
    x.lineWidth = 10;
    x.strokeRect(5, 5, c.width - 10, c.height - 10);
    if (terrain) bakeTerrain(x, cfg, terrain);
    groundCache = { key, canvas: c };
    return c;
  }

  // Hillshade (light from the top-left) + contour lines at quarter resolution, then sinkholes on top.
  function bakeTerrain(x, cfg, t) {
    const q = 4;
    const W = Math.ceil(cfg.field.w / q);
    const H = Math.ceil(cfg.field.h / q);
    const sc = document.createElement('canvas');
    sc.width = W;
    sc.height = H;
    const sx = sc.getContext('2d');
    const img = sx.createImageData(W, H);
    const L = { x: -0.6, y: -0.6, z: 0.53 };
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const px = i * q;
        const py = j * q;
        const gr = BB.terrain.grad(t, px, py);
        const nx = -gr.x * 3;
        const ny = -gr.y * 3;
        const nl = Math.hypot(nx, ny, 1);
        const lit = (nx * L.x + ny * L.y + L.z) / nl - L.z; // 0 on flat ground
        const h = BB.terrain.height(t, px, py);
        const contour = Math.abs(h) > 6 && Math.abs((h % 50) + 50) % 50 < 2.2; // v6: every 50 units (mountains are tall now)
        const k = (j * W + i) * 4;
        if (lit > 0) { img.data[k] = 255; img.data[k + 1] = 245; img.data[k + 2] = 210; img.data[k + 3] = Math.min(150, lit * 420); }
        else { img.data[k] = 60; img.data[k + 1] = 38; img.data[k + 2] = 15; img.data[k + 3] = Math.min(170, -lit * 420); }
        if (contour) { img.data[k] = 90; img.data[k + 1] = 60; img.data[k + 2] = 25; img.data[k + 3] = 90; }
      }
    }
    sx.putImageData(img, 0, 0);
    x.imageSmoothingEnabled = true;
    x.drawImage(sc, 0, 0, cfg.field.w, cfg.field.h);
    for (const k of t.sinks) {
      const gr = x.createRadialGradient(k.x, k.y, 2, k.x, k.y, k.s * 1.6);
      gr.addColorStop(0, 'rgba(25,15,5,0.95)');
      gr.addColorStop(0.25, 'rgba(60,38,18,0.75)');
      gr.addColorStop(1, 'rgba(90,60,30,0)');
      x.fillStyle = gr;
      x.beginPath();
      x.arc(k.x, k.y, k.s * 1.6, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = '#0d0702';
      x.beginPath();
      x.arc(k.x, k.y, k.pit, 0, Math.PI * 2);
      x.fill();
      const r = BB.rng.create(k.x * 31 + k.y);
      for (let n = 0; n < 14; n++) {
        const a = r.range(0, Math.PI * 2);
        const d = k.pit + r.range(2, 12);
        x.fillStyle = 'rgba(120,95,65,0.8)';
        x.beginPath();
        x.ellipse(k.x + Math.cos(a) * d, k.y + Math.sin(a) * d, r.range(2, 4), r.range(1.5, 3), a, 0, Math.PI * 2);
        x.fill();
      }
      label(x, 'HỐ SỤT', k.x, k.y - k.s * 1.1, 'rgba(255,220,190,0.9)', 12);
    }
  }

  function drawHole(ctx, h) {
    const g = ctx.createRadialGradient(h.x, h.y, 2, h.x, h.y, h.r + 6);
    g.addColorStop(0, '#1b1008');
    g.addColorStop(0.7, '#3a2512');
    g.addColorStop(1, 'rgba(90,60,30,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(h.x, h.y, h.r + 6, 0, Math.PI * 2);
    ctx.fill();
    label(ctx, 'LỖ BI', h.x, h.y - h.r - 12, 'rgba(255,240,200,0.95)', 13);
  }

  function label(ctx, text, x, y, color, size = 12, align = 'center') {
    ctx.font = `bold ${size}px system-ui, sans-serif`;
    ctx.textAlign = align;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(40,25,10,0.55)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  function drawStartLine(ctx, cfg) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,250,0.85)';
    ctx.lineWidth = 4;
    ctx.setLineDash([14, 8]);
    ctx.beginPath();
    ctx.moveTo(cfg.startLineX, 14);
    ctx.lineTo(cfg.startLineX, cfg.field.h - 14);
    ctx.stroke();
    ctx.restore();
    for (const y of [cfg.field.h * 0.25, cfg.field.h * 0.75]) {
      ctx.save();
      ctx.translate(cfg.startLineX + 22, y);
      ctx.rotate(Math.PI / 2);
      label(ctx, 'VẠCH XUẤT PHÁT', 0, 0, 'rgba(255,255,250,0.9)', 13);
      ctx.restore();
    }
  }

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f));
    return `rgb(${c.join(',')})`;
  }

  function drawMarble(ctx, b0, color, opts = {}) {
    ctx.save();
    const z = b0.z || 0;
    ctx.fillStyle = `rgba(40,25,10,${0.35 / (1 + z / 60)})`;
    ctx.beginPath();
    ctx.ellipse(b0.x + 3 + z * 0.15, b0.y + 4 + z * 0.15, b0.r, b0.r * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    const b = z > 0 ? { ...b0, y: b0.y - z * 0.6, r: b0.r * (1 + z / 260) } : b0;
    const g = ctx.createRadialGradient(b.x - b.r * 0.4, b.y - b.r * 0.4, 1, b.x, b.y, b.r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.25, 'rgba(255,255,255,0.75)');
    g.addColorStop(0.6, color);
    g.addColorStop(1, shade(color, -0.45));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(b.x + 1, b.y + 1, b.r * 0.5, 0.3, 2.4);
    ctx.stroke();
    if (opts.active) {
      ctx.strokeStyle = '#fff6c8';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (opts.notReady) {
      // v6: not been in the hole yet -> a small dark "hole" badge: it cannot attack
      ctx.fillStyle = 'rgba(20,12,4,0.9)';
      ctx.strokeStyle = 'rgba(255,230,170,0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(b.x + b.r * 0.85, b.y + b.r * 0.85, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (b.shield > 0) {
      ctx.strokeStyle = 'rgba(120,220,255,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (opts.hp != null) {
      for (let i = 0; i < opts.maxHp; i++) {
        ctx.fillStyle = i < opts.hp ? '#ff4d4d' : 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.arc(b.x - 8 + i * 8, b.y - b.r - 8, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ---------- weather (world layer) ----------
  function drawTornado(ctx, t, time) {
    ctx.save();
    const g = ctx.createRadialGradient(t.x, t.y, 4, t.x, t.y, t.r);
    g.addColorStop(0, 'rgba(90,90,100,0.55)');
    g.addColorStop(0.6, 'rgba(120,115,110,0.25)');
    g.addColorStop(1, 'rgba(140,130,120,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    for (let k = 0; k < 5; k++) {
      const rr = t.r * (0.25 + k * 0.17);
      const a0 = time * (4 - k * 0.5) + k * 1.3;
      ctx.strokeStyle = `rgba(235,230,220,${0.55 - k * 0.08})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, rr, a0, a0 + 1.9);
      ctx.stroke();
    }
    // heading arrow
    const a = Math.atan2(t.vy, t.vx);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(t.x, t.y);
    ctx.lineTo(t.x + Math.cos(a) * (t.r + 40), t.y + Math.sin(a) * (t.r + 40));
    ctx.stroke();
    ctx.restore();
    label(ctx, 'LỐC XOÁY', t.x, t.y - t.r - 8, '#eef', 13);
  }

  function drawStrike(ctx, s, time) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 6);
    ctx.save();
    ctx.fillStyle = `rgba(255,230,80,${0.08 + 0.08 * pulse})`;
    ctx.strokeStyle = `rgba(255,230,80,${0.6 + 0.4 * pulse})`;
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    label(ctx, '⚡ SÉT SẮP ĐÁNH', s.x, s.y - s.r - 8, '#ffe866', 13);
  }

  function drawBolt(ctx, at, life) {
    ctx.save();
    ctx.strokeStyle = `rgba(255,255,220,${life})`;
    ctx.shadowColor = '#fff6a0';
    ctx.shadowBlur = 20;
    ctx.lineWidth = 5;
    ctx.beginPath();
    let x = at.x + 60;
    let y = at.y - 500;
    ctx.moveTo(x, y);
    const r = BB.rng.create(Math.floor(at.x * 7 + at.y));
    while (y < at.y) {
      y += 50;
      x += r.range(-35, 35) - (x - at.x) * 0.25;
      ctx.lineTo(x, Math.min(y, at.y));
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawPickup(ctx, p, time) {
    const bob = Math.sin(time * 3 + p.x) * 3;
    const pw = BB.powers.byCode(p.code);
    ctx.save();
    ctx.shadowColor = '#fff2a0';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#ffd54a';
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#8a5a00';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = '15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#4a2a00';
    ctx.fillText(pw ? pw.icon : '?', p.x, p.y + bob + 1);
    ctx.restore();
    label(ctx, pw ? pw.name : '', p.x, p.y + bob + 30, '#fff3b0', 11);
  }

  function drawFlick(ctx, from, aim, cfg) {
    const a = aim.angle;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    const col = `hsl(${120 - aim.power * 120}, 90%, 55%)`;
    ctx.save();
    // hand: knuckle on the ground behind the marble, finger tensioned
    const hx = from.x - c * 26;
    const hy = from.y - sn * 26;
    ctx.translate(hx, hy);
    ctx.rotate(a);
    ctx.fillStyle = 'rgba(240,200,160,0.95)';
    ctx.strokeStyle = 'rgba(120,70,40,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(-6, 0, 14, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const bend = 4 + aim.power * 10; // finger pulled back = tension
    ctx.beginPath();
    ctx.moveTo(6, -3);
    ctx.quadraticCurveTo(14 - bend, -10, 12, 2);
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(240,200,160,1)';
    ctx.stroke();
    ctx.restore();
    // tension ring around the marble
    ctx.save();
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.arc(from.x, from.y, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.beginPath();
    ctx.arc(from.x, from.y, 20, -Math.PI / 2, -Math.PI / 2 + aim.power * Math.PI * 2);
    ctx.stroke();
    // short heading only (no long guide: you judge the distance yourself)
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    if (aim.technique === 'CURVE_L' || aim.technique === 'CURVE_R') {
      const side = aim.technique === 'CURVE_L' ? -1 : 1;
      ctx.moveTo(from.x + c * 24, from.y + sn * 24);
      ctx.quadraticCurveTo(from.x + c * 70, from.y + sn * 70, from.x + c * 100 - sn * side * 22, from.y + sn * 100 + c * side * 22);
    } else {
      ctx.moveTo(from.x + c * 24, from.y + sn * 24);
      ctx.lineTo(from.x + c * 90, from.y + sn * 90);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    if (aim.technique === 'LOB' && cfg) {
      // landing reticle: where the throw comes down (before wind and hand shake)
      const range = aim.power * cfg.lobMaxRange;
      const lx = from.x + c * range;
      const ly = from.y + sn * range;
      const spread = 6 + cfg.tremor * 1.5 * aim.power * range * 0.5;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lx, ly, spread, 0, Math.PI * 2);
      ctx.moveTo(lx - 8, ly);
      ctx.lineTo(lx + 8, ly);
      ctx.moveTo(lx, ly - 8);
      ctx.lineTo(lx, ly + 8);
      ctx.stroke();
      ctx.setLineDash([3, 6]);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.quadraticCurveTo((from.x + lx) / 2, (from.y + ly) / 2 - range * 0.35, lx, ly);
      ctx.stroke();
    }
    ctx.restore();
    const names = { STRAIGHT: 'THẲNG', CURVE_L: 'VÒNG TRÁI', CURVE_R: 'VÒNG PHẢI', LOB: 'CẨU' };
    label(ctx, `${names[aim.technique] || 'THẲNG'} · ${Math.round(aim.power * 100)}%`, from.x, from.y + 40, '#fff', 12);
  }

  function drawAim(ctx, from, aim) {
    const len = 60 + aim.power * 260;
    const ex = from.x + Math.cos(aim.angle) * len;
    const ey = from.y + Math.sin(aim.angle) * len;
    ctx.save();
    ctx.strokeStyle = `hsl(${120 - aim.power * 120}, 90%, 60%)`;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(aim.pull.x, aim.pull.y);
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(from.x - 30, from.y + 22, 60, 8);
    ctx.fillStyle = `hsl(${120 - aim.power * 120}, 90%, 55%)`;
    ctx.fillRect(from.x - 30, from.y + 22, 60 * aim.power, 8);
    ctx.restore();
  }

  // ---------- screen layer ----------
  function drawWind(ctx, view, wind, windMax) {
    const s = Math.hypot(wind.x, wind.y);
    const cx = view.w / 2;
    const cy = 34;
    ctx.save();
    ctx.fillStyle = 'rgba(30,20,10,0.55)';
    roundRect(ctx, cx - 90, cy - 22, 180, 44, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`GIÓ ${(s / 6).toFixed(1)}`, cx - 78, cy + 5);
    if (s > 0.5) {
      const len = 10 + (s / windMax) * 22;
      const a = Math.atan2(wind.y, wind.x);
      ctx.translate(cx + 40, cy);
      ctx.rotate(a);
      ctx.strokeStyle = '#bff0ff';
      ctx.fillStyle = '#bff0ff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-len / 2, 0);
      ctx.lineTo(len / 2 - 6, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(len / 2 + 4, 0);
      ctx.lineTo(len / 2 - 8, -8);
      ctx.lineTo(len / 2 - 8, 8);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWeatherOverlay(ctx, view, type, time) {
    ctx.save();
    if (type === 'RAIN') {
      ctx.fillStyle = 'rgba(30,50,90,0.28)';
      ctx.fillRect(0, 0, view.w, view.h);
      ctx.strokeStyle = 'rgba(190,215,255,0.55)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 140; i++) {
        const x = ((i * 97.3 + time * 120) % (view.w + 60)) - 30;
        const y = ((i * 53.7 + time * 900) % (view.h + 40)) - 20;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 6, y + 18);
        ctx.stroke();
      }
    } else if (type === 'SANDSTORM') {
      ctx.fillStyle = 'rgba(214,150,60,0.32)';
      ctx.fillRect(0, 0, view.w, view.h);
      for (let i = 0; i < 220; i++) {
        const x = ((i * 131.7 + time * 420) % (view.w + 80)) - 40;
        const y = (i * 37.1 + Math.sin(time * 2 + i) * 14) % view.h;
        ctx.fillStyle = `rgba(250,215,150,${0.25 + (i % 5) * 0.08})`;
        ctx.fillRect(x, y, 10 + (i % 4) * 6, 2);
      }
    } else if (type === 'LIGHTNING') {
      ctx.fillStyle = 'rgba(20,20,55,0.3)';
      ctx.fillRect(0, 0, view.w, view.h);
    } else if (type === 'TORNADO') {
      ctx.fillStyle = 'rgba(70,70,80,0.15)';
      ctx.fillRect(0, 0, view.w, view.h);
    }
    ctx.restore();
  }

  function drawMinimap(ctx, g, cam, view) {
    const { cfg } = g;
    const w = 240;
    const h = (w * cfg.field.h) / cfg.field.w;
    const x0 = view.w - w - 12;
    const y0 = 12;
    const s = w / cfg.field.w;
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = 'rgba(60,40,20,0.85)';
    roundRect(ctx, x0 - 4, y0 - 4, w + 8, h + 8, 8);
    ctx.fill();
    ctx.drawImage(ground(cfg, g.world.terrain), x0, y0, w, h);
    ctx.fillStyle = '#1b1008';
    ctx.beginPath();
    ctx.arc(x0 + cfg.hole.x * s, y0 + cfg.hole.y * s, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x0 + cfg.startLineX * s, y0 + 2);
    ctx.lineTo(x0 + cfg.startLineX * s, y0 + h - 2);
    ctx.stroke();
    const ev = g.events && g.events.active;
    for (const t of g.world.tornadoes || []) {
      ctx.fillStyle = 'rgba(80,80,90,0.6)';
      ctx.beginPath();
      ctx.arc(x0 + t.x * s, y0 + t.y * s, t.r * s, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const st of (ev && ev.strikes) || []) {
      ctx.strokeStyle = '#ffe866';
      ctx.beginPath();
      ctx.arc(x0 + st.x * s, y0 + st.y * s, st.r * s, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const p of g.world.pickups || []) {
      ctx.fillStyle = '#ffd54a';
      ctx.fillRect(x0 + p.x * s - 3, y0 + p.y * s - 3, 6, 6);
    }
    for (const b of g.world.bodies) {
      ctx.fillStyle = g.players[b.owner].color;
      ctx.beginPath();
      ctx.arc(x0 + b.x * s, y0 + b.y * s, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x0 + cam.x * s, y0 + cam.y * s, (view.w / cam.zoom) * s, (view.h / cam.zoom) * s);
    ctx.restore();
    label(ctx, 'Bấm / kéo bản đồ để nhìn', x0 + w / 2, y0 + h + 16, 'rgba(255,240,210,0.85)', 11);
  }

  // v4 explosion: flash core + expanding shockwave ring out to the blast radius
  function drawBlast(ctx, x) {
    const t = 1 - x.life; // 0 -> 1
    ctx.save();
    const core = x.r * 0.45 * (1 - t);
    if (core > 1) {
      const gr = ctx.createRadialGradient(x.x, x.y, 0, x.x, x.y, core);
      gr.addColorStop(0, `rgba(255,255,220,${0.95 * x.life})`);
      gr.addColorStop(0.5, `rgba(255,170,60,${0.8 * x.life})`);
      gr.addColorStop(1, "rgba(200,60,20,0)");
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(x.x, x.y, core, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = `rgba(255,220,150,${x.life})`;
    ctx.lineWidth = 2 + 6 * x.life;
    ctx.beginPath();
    ctx.arc(x.x, x.y, x.r * (0.2 + 0.8 * t), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function frame(ctx, g, ui) {
    const { cfg } = g;
    const view = cfg.view;
    const cam = ui.cam || { x: 0, y: 0, zoom: Math.min(view.w / cfg.field.w, view.h / cfg.field.h) };
    const time = ui.time || 0;
    const ev = g.events && g.events.active;

    ctx.save();
    ctx.fillStyle = '#2a1d10';
    ctx.fillRect(0, 0, view.w, view.h);
    if (ui.shake > 0) ctx.translate((Math.random() - 0.5) * ui.shake, (Math.random() - 0.5) * ui.shake);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    ctx.drawImage(ground(cfg, g.world.terrain), 0, 0);
    drawHole(ctx, cfg.hole);
    drawStartLine(ctx, cfg);

    if (g.phase === 'lag' || g.phase === 'lagRolling') {
      cfg.lagOriginsY.forEach((y, p) => {
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.fillRect(cfg.hole.x - 14, y - 1, 28, 2);
        label(ctx, g.players[p].name, cfg.hole.x - 22, y + 4, g.players[p].color, 12, 'right');
      });
      if (g.phase === 'lag') {
        const p = g.lagTurn;
        drawMarble(ctx, { x: cfg.hole.x, y: cfg.lagOriginsY[p], r: cfg.marbleR, shield: 0 }, g.players[p].color, { active: true });
      }
    }

    for (const t of ui.trails || []) {
      ctx.fillStyle = `rgba(80,55,25,${t.a * 0.25})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const p of g.world.pickups || []) drawPickup(ctx, p, time);
    for (const t of g.world.tornadoes || []) drawTornado(ctx, t, time);
    for (const st of (ev && ev.strikes) || []) drawStrike(ctx, st, time);

    const active = g.phase === 'aim' ? BB.game.activeBody(g, g.turn) : null;
    if (active && ui.mode === 'move') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,200,0.8)';
      ctx.fillStyle = 'rgba(255,255,200,0.12)';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(active.x, active.y, cfg.freeMoveRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    for (const b of g.world.bodies) {
      const isLag = String(b.id).startsWith('lag');
      drawMarble(ctx, b, g.players[b.owner].color, { active: b === active, hp: isLag ? null : b.hp, maxHp: cfg.maxHp, notReady: !isLag && cfg.holeFirst && !b.ready });
      if (!isLag && cfg.holeFirst && !b.ready && b === active && g.phase === 'aim') label(ctx, 'VÀO LỖ TRƯỚC', b.x, b.y + b.r + 18, '#ffe6a8', 11);
    }

    for (const p of ui.particles || []) {
      ctx.fillStyle = `rgba(${p.c},${p.life})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.s, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const x of ui.blasts || []) drawBlast(ctx, x);
    for (const bolt of ui.bolts || []) if (bolt.life > 0) drawBolt(ctx, bolt, bolt.life);
    if (ui.aim && ui.aimFrom) drawFlick(ctx, ui.aimFrom, ui.aim, cfg);

    for (const f of ui.floats || []) {
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = `rgba(0,0,0,${f.life * 0.6})`;
      ctx.lineWidth = 3;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = `rgba(${f.c},${Math.min(1, f.life)})`;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.restore();

    // ---- screen layer ----
    if (ev) drawWeatherOverlay(ctx, view, ev.type, time);
    if (ui.flash > 0) {
      ctx.fillStyle = `rgba(255,255,240,${ui.flash})`;
      ctx.fillRect(0, 0, view.w, view.h);
    }
    drawWind(ctx, view, g.world.wind, cfg.windMax);
    drawMinimap(ctx, g, cam, view);
    if (ev) {
      const d = BB.events.byType(ev.type);
      ctx.save();
      ctx.fillStyle = 'rgba(30,20,10,0.6)';
      roundRect(ctx, 12, 12, 250, 34, 10);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${d.icon} ${d.name} · còn ${ev.turnsLeft} lượt`, 24, 34);
      ctx.restore();
    }
  }

  BB.render = { frame };
})((globalThis.BanBi = globalThis.BanBi || {}));
