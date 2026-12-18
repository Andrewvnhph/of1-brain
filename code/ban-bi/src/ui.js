// Browser glue: game loop (fixed timestep), camera locked on the marble + minimap free-look,
// traditional flick input (aim at the target, hold to tension the finger, release to flick),
// hand techniques, HUD, bot turns, effects, sound.
(function (BB) {
  const G = BB.game;
  const $ = (s) => document.querySelector(s);

  let g = null;
  let ctx = null;
  let canvas = null;
  let botRng = null;
  let botTimer = null;
  let winTimer = null;
  let toastTimer = null;
  let logSeen = 0;
  let mode = 'bot';
  const ui = {
    aim: null, aimFrom: null, charging: null, mode: null, technique: 'STRAIGHT',
    shake: 0, trails: [], particles: [], floats: [], time: 0, flash: 0, bolts: [],
    cam: { x: 0, y: 0, zoom: 1 }, blasts: [], freeLook: null, miniDrag: false, forcedEvent: null,
  };
  const TECH_KEYS = { 1: 'STRAIGHT', 2: 'CURVE_L', 3: 'CURVE_R', 4: 'LOB' };

  // ---------- sound (WebAudio, no assets) ----------
  let audio = null;
  function beep(freq, dur, vol = 0.15, type = 'triangle') {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator();
      const v = audio.createGain();
      o.type = type;
      o.frequency.value = freq;
      v.gain.setValueAtTime(vol, audio.currentTime);
      v.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
      o.connect(v).connect(audio.destination);
      o.start();
      o.stop(audio.currentTime + dur);
    } catch (_) { /* audio optional */ }
  }

  // ---------- setup ----------
  // mode: 'bot' (người vs máy) | 'pvp' (2 người chung máy) | 'watch' (máy vs máy)
  function newGame(m) {
    mode = m;
    clearTimeout(botTimer);
    clearTimeout(winTimer);
    g = G.createGame({
      seed: Date.now() >>> 0,
      names: m === 'bot' ? ['Bạn', 'Máy'] : m === 'watch' ? ['Máy Đỏ', 'Máy Xanh'] : ['Người chơi 1', 'Người chơi 2'],
      bots: [m === 'watch', m !== 'pvp'],
    });
    botRng = BB.rng.create((g.seed ^ 0x9e3779b9) >>> 0);
    logSeen = 0;
    Object.assign(ui, { aim: null, aimFrom: null, charging: null, mode: null, trails: [], particles: [], floats: [], blasts: [], flash: 0, bolts: [], miniDrag: false });
    backToMarble();
    $('#log').innerHTML = '';
    $('#overlay').classList.add('hidden');
    toast('Búng bi tới VẠCH XUẤT PHÁT — ai gần vạch hơn đi trước!');
    // demo / check hook: ?event=RAIN|SANDSTORM|TORNADO|LIGHTNING|POWER_DROP starts that event when the match starts
    const forced = new URLSearchParams(location.search).get('event');
    ui.forcedEvent = BB.events.TYPES.includes(forced) ? forced : null;
    snapCamera();
    refreshHud();
    scheduleBot();
  }

  function init() {
    canvas = $('#field');
    ctx = canvas.getContext('2d');
    canvas.width = BB.CONFIG.view.w;
    canvas.height = BB.CONFIG.view.h;
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); cancelAim(); });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', () => { ui.miniDrag = false; cancelAim(); });
    window.addEventListener('keydown', onKey);
    $('#btn-pvp').onclick = () => newGame('pvp');
    $('#btn-bot').onclick = () => newGame('bot');
    $('#btn-watch').onclick = () => newGame('watch');
    $('#btn-again').onclick = () => newGame(mode);
    $('#btn-home').onclick = backToMarble;
    $('#btn-rules').onclick = () => $('#rules').classList.toggle('hidden');
    document.querySelectorAll('[data-tech]').forEach((b) => (b.onclick = () => setTechnique(b.dataset.tech)));
    const m = new URLSearchParams(location.search).get('mode');
    newGame(['bot', 'pvp', 'watch'].includes(m) ? m : 'bot');
    requestAnimationFrame(loop);
  }

  // ---------- loop ----------
  let last = 0;
  let acc = 0;
  function loop(t) {
    const dt = Math.min(0.1, (t - last) / 1000 || 0);
    last = t;
    acc += dt;
    const step = g.cfg.dt;
    while (acc >= step) {
      const rolling = g.phase === 'rolling' || g.phase === 'lagRolling';
      const events = G.tick(g, step);
      if (rolling) {
        handleEvents(events);
        for (const b of g.world.bodies) if ((b.vx || b.vy) && !BB.physics.airborne(b)) ui.trails.push({ x: b.x, y: b.y, a: 1 });
        if (!(g.phase === 'rolling' || g.phase === 'lagRolling')) onRest();
      }
      acc -= step;
    }
    fx(dt);
    updateCharge();
    updateCamera(dt);
    BB.render.frame(ctx, g, ui);
    requestAnimationFrame(loop);
  }

  // ---------- camera: locked on the marble; the minimap is the only way to look elsewhere ----------
  function focusPoint() {
    if (ui.freeLook) return ui.freeLook;
    if (g.phase === 'rolling' || g.phase === 'lagRolling') {
      const moving = g.world.bodies.filter((b) => b.vx || b.vy || BB.physics.airborne(b));
      const shooter = g.shot && moving.find((b) => b.id === g.shot.bodyId);
      const pick = shooter || moving.sort((a, b) => Math.hypot(b.vx, b.vy) - Math.hypot(a.vx, a.vy))[0];
      if (pick) return { x: pick.x, y: pick.y };
    }
    return shooterPos() || { x: g.cfg.field.w / 2, y: g.cfg.field.h / 2 };
  }

  function cameraTarget() {
    const { view, field } = g.cfg;
    const f = focusPoint();
    const clampC = (v, size, span) => (span >= size ? (size - span) / 2 : Math.max(0, Math.min(size - span, v)));
    return { x: clampC(f.x - view.w / 2, field.w, view.w), y: clampC(f.y - view.h / 2, field.h, view.h) };
  }

  function updateCamera(dt) {
    const t = cameraTarget();
    const k = ui.freeLook ? 1 : Math.min(1, dt * 6);
    ui.cam.x += (t.x - ui.cam.x) * k;
    ui.cam.y += (t.y - ui.cam.y) * k;
  }

  function snapCamera() {
    if (g) Object.assign(ui.cam, cameraTarget(), { zoom: 1 });
  }

  function backToMarble() {
    ui.freeLook = null;
    $('#btn-home').classList.add('hidden');
  }

  // minimap rectangle in screen (canvas) pixels — must match render.js
  function miniRect() {
    const { view, field } = g.cfg;
    const w = 240;
    return { x: view.w - w - 12, y: 12, w, h: (w * field.h) / field.w, s: w / field.w };
  }

  function lookAtMini(sp) {
    const r = miniRect();
    ui.freeLook = {
      x: Math.max(0, Math.min(g.cfg.field.w, (sp.x - r.x) / r.s)),
      y: Math.max(0, Math.min(g.cfg.field.h, (sp.y - r.y) / r.s)),
    };
    $('#btn-home').classList.remove('hidden');
  }

  // ---------- effects ----------
  function fx(dt) {
    ui.time += dt;
    ui.flash = Math.max(0, ui.flash - dt * 2.5);
    for (const b of ui.bolts) b.life -= dt * 1.5;
    ui.bolts = ui.bolts.filter((b) => b.life > 0);
    ui.shake = Math.max(0, ui.shake - dt * 40);
    for (const t of ui.trails) t.a -= dt * 0.8;
    ui.trails = ui.trails.filter((t) => t.a > 0).slice(-600);
    for (const p of ui.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt * 1.6;
    }
    ui.particles = ui.particles.filter((p) => p.life > 0);
    for (const f of ui.floats) {
      f.y -= dt * 30;
      f.life -= dt * 0.7;
    }
    ui.floats = ui.floats.filter((f) => f.life > 0);
    for (const x of ui.blasts) x.life -= dt * 1.8;
    ui.blasts = ui.blasts.filter((x) => x.life > 0);
  }

  function burst(x, y, n, sp, c) {
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const v = 40 + Math.random() * sp;
      ui.particles.push({ x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, life: 1, s: 1.5 + Math.random() * 2, c });
    }
  }

  function handleEvents(events) {
    for (const e of events) {
      if (e.type === 'collide') {
        const a = g.world.bodies.find((b) => b.id === e.a);
        const b = g.world.bodies.find((x) => x.id === e.b);
        if (!a || !b) continue;
        const k = Math.min(1, e.impulse / 400);
        beep(1400 + k * 900, 0.06, 0.1 + k * 0.25, 'square');
        ui.shake = Math.max(ui.shake, e.landing ? 10 : 2 + k * 8);
        burst((a.x + b.x) / 2, (a.y + b.y) / 2, e.landing ? 24 : 6 + k * 14, 160 * (0.4 + k), '255,240,190');
      }
      if (e.type === 'blast') {
        ui.blasts.push({ x: e.x, y: e.y, r: e.r, life: 1 });
        burst(e.x, e.y, 40, 260 * e.k, '255,170,70');
        burst(e.x, e.y, 20, 120, '90,80,70');
        ui.shake = Math.max(ui.shake, 10 + 10 * e.k);
        ui.flash = Math.max(ui.flash, 0.25);
        beep(70, 0.5, 0.35, 'sawtooth');
        beep(140, 0.25, 0.2, 'square');
      }
      if (e.type === 'hole') beep(220, 0.25, 0.25, 'sine');
      if (e.type === 'sink') {
        const b = g.world.bodies.find((x) => x.id === e.id);
        if (b) burst(b.x, b.y, 20, 120, '120,90,50');
        beep(110, 0.45, 0.3, 'sine');
      }
    }
    // dust puff when a lobbed marble lands
    for (const b of g.world.bodies) if (b.justLanded) { burst(b.x, b.y, 12, 90, '200,170,120'); beep(300, 0.08, 0.15, 'square'); }
  }

  function onRest() {
    applyForcedEvent();
    backToMarble();
    flushLog();
    refreshHud();
    scheduleBot();
  }

  function applyForcedEvent() {
    if (!ui.forcedEvent || g.phase !== 'aim') return;
    BB.events.begin(g, ui.forcedEvent);
    if (ui.forcedEvent === 'LIGHTNING') {
      const b = G.activeBody(g, g.turn);
      g.events.active.strikes = [{ x: b.x - 150, y: b.y, r: g.cfg.lightningR }, ...g.events.active.strikes.slice(1)];
    }
    ui.forcedEvent = null;
  }

  function flushLog() {
    const colors = { hit: '255,90,80', break: '255,60,60', penalty: '255,200,60', holePower: '120,255,160', shield: '140,220,255', win: '255,230,120', pickup: '255,220,90', lightning: '255,240,120', sink: '200,150,90', blast: '255,170,70', notReady: '200,200,200', ready: '140,255,170' };
    const toastTypes = ['hit', 'break', 'penalty', 'holePower', 'shield', 'lagWin', 'lagTie', 'win', 'event', 'eventEnd', 'pickup', 'lightning', 'lightningMiss', 'sink', 'blast', 'notReady', 'ready'];
    for (; logSeen < g.log.length; logSeen++) {
      const l = g.log[logSeen];
      const li = document.createElement('li');
      li.textContent = l.text;
      li.className = `log-${l.type}`;
      $('#log').prepend(li);
      if (toastTypes.includes(l.type)) toast(l.text);
      const anchor = l.player != null ? G.activeBody(g, l.player) : null;
      if (colors[l.type] && anchor) ui.floats.push({ x: anchor.x, y: anchor.y - 26, text: floatText(l), life: 1.4, c: colors[l.type] });
      if (l.type === 'break') { beep(160, 0.4, 0.3, 'sawtooth'); ui.shake = 14; }
      if (l.type === 'penalty') beep(120, 0.35, 0.25, 'sawtooth');
      if (l.type === 'holePower') beep(880, 0.3, 0.2, 'sine');
      if (l.type === 'win') showWin();
      if ((l.type === 'lightning' || l.type === 'lightningMiss') && l.at) {
        ui.flash = 0.8;
        ui.bolts.push({ x: l.at.x, y: l.at.y, life: 1 });
        ui.shake = 10;
        beep(90, 0.6, 0.3, 'sawtooth');
      }
      if (l.type === 'event') beep(330, 0.4, 0.15, 'sine');
      if (l.type === 'pickup') beep(990, 0.2, 0.18, 'sine');
    }
  }

  function floatText(l) {
    if (l.type === 'hit') return `-${l.dmg} ❤`;
    if (l.type === 'penalty') return 'PHẠT!';
    if (l.type === 'holePower' || l.type === 'pickup') return `+${BB.powers.byCode(l.code).icon}`;
    if (l.type === 'lightning') return '⚡';
    if (l.type === 'shield') return '🛡 ĐỠ';
    if (l.type === 'break') return 'VỠ!';
    if (l.type === 'sink') return 'RƠI HỐ!';
    if (l.type === 'blast') return 'BÙM!';
    if (l.type === 'notReady') return 'CHƯA VÀO LỖ';
    if (l.type === 'ready') return '⚔ ĐƯỢC ĐÁNH';
    return '';
  }

  // ---------- input: traditional flick ----------
  function toScreen(ev) {
    const r = canvas.getBoundingClientRect();
    return { x: ((ev.clientX - r.left) / r.width) * canvas.width, y: ((ev.clientY - r.top) / r.height) * canvas.height };
  }

  function toField(sp) {
    return { x: ui.cam.x + sp.x / ui.cam.zoom, y: ui.cam.y + sp.y / ui.cam.zoom };
  }

  function inMini(sp) {
    const r = miniRect();
    return sp.x >= r.x && sp.x <= r.x + r.w && sp.y >= r.y && sp.y <= r.y + r.h;
  }

  function humanTurn() {
    if (g.phase === 'lag') return !g.players[g.lagTurn].isBot;
    if (g.phase === 'aim') return !g.players[g.turn].isBot;
    return false;
  }

  function shooterPos() {
    if (g.phase === 'lag') return { x: g.cfg.hole.x, y: g.cfg.lagOriginsY[g.lagTurn] };
    if (g.phase === 'lagRolling') return null;
    const b = G.activeBody(g, g.turn);
    return b ? { x: b.x, y: b.y } : null;
  }

  // flick meter: tension rises then falls back (ping-pong) while the finger is held — release at the right moment
  function meter(t) {
    const p = (t / g.cfg.flickPeriod) % 2;
    return Math.max(0.03, p < 1 ? p : 2 - p);
  }

  function updateCharge() {
    if (ui.charging && ui.aim) ui.aim.power = meter(ui.time - ui.charging.t0);
  }

  function setAimToward(p) {
    const from = ui.aimFrom;
    ui.aim.angle = Math.atan2(p.y - from.y, p.x - from.x);
  }

  function onDown(ev) {
    const sp = toScreen(ev);
    if (inMini(sp)) {
      // the minimap ("màn hình con") is how you look around: click / drag to move the view
      ui.miniDrag = true;
      canvas.setPointerCapture(ev.pointerId);
      lookAtMini(sp);
      return;
    }
    if (ev.button === 2 || !humanTurn()) return;
    const p = toField(sp);
    if (ui.mode === 'move') {
      if (G.freeMove(g, p.x, p.y)) { ui.mode = null; flushLog(); refreshHud(); }
      else toast('Chỉ dời được trong vòng tròn, không đè lên bi khác');
      return;
    }
    const from = shooterPos();
    if (!from) return;
    const b = g.phase === 'aim' ? G.activeBody(g, g.turn) : null;
    if (b && b.atStart && Math.abs(p.x - g.cfg.startLineX) < 18 && Math.abs(p.y - from.y) > 40) {
      G.placeOnStart(g, p.y);
      toast('Đổi chỗ đứng trên vạch');
      return;
    }
    if (Math.hypot(p.x - from.x, p.y - from.y) < 14) {
      toast('Bấm vào phía mục tiêu (hướng muốn bắn), giữ để nén ngón tay, thả để búng');
      return;
    }
    backToMarble();
    ui.aimFrom = from;
    ui.aim = { angle: 0, power: 0.03, technique: g.phase === 'lag' ? 'STRAIGHT' : ui.technique };
    setAimToward(p);
    ui.charging = { t0: ui.time };
    canvas.setPointerCapture(ev.pointerId);
    beep(240, 0.05, 0.06);
  }

  function onMove(ev) {
    const sp = toScreen(ev);
    if (ui.miniDrag) { lookAtMini(sp); return; }
    if (ui.charging && ui.aim) setAimToward(toField(sp));
  }

  function onUp() {
    if (ui.miniDrag) { ui.miniDrag = false; return; }
    if (!ui.charging || !ui.aim) return;
    const aim = { angle: ui.aim.angle, power: ui.aim.power, technique: ui.aim.technique };
    ui.charging = null;
    ui.aim = null;
    ui.aimFrom = null;
    fire(aim);
  }

  function cancelAim() {
    if (!ui.charging) return; // the bot's hand animation is not cancellable
    toast('Huỷ cú búng');
    ui.charging = null;
    ui.aim = null;
    ui.aimFrom = null;
  }

  function onKey(ev) {
    if (ev.key === 'Escape') { ui.mode = null; cancelAim(); }
    if (ev.key === ' ') { backToMarble(); ev.preventDefault(); }
    if (TECH_KEYS[ev.key]) setTechnique(TECH_KEYS[ev.key]);
    if (!humanTurn() || g.phase !== 'aim') return;
    const b = G.activeBody(g, g.turn);
    if (b && b.atStart && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown')) {
      G.placeOnStart(g, b.y + (ev.key === 'ArrowUp' ? -10 : 10));
      ev.preventDefault();
    }
  }

  function setTechnique(t) {
    ui.technique = t;
    if (ui.charging && ui.aim && g.phase !== 'lag') ui.aim.technique = t;
    document.querySelectorAll('[data-tech]').forEach((b) => b.classList.toggle('on', b.dataset.tech === t));
  }

  function fire(aim) {
    backToMarble(); // every shot brings the view back to the marble
    beep(500, 0.05, 0.12);
    if (g.phase === 'lag') G.lagShoot(g, aim);
    else G.shoot(g, aim);
    refreshHud();
  }

  // ---------- bot ----------
  function scheduleBot() {
    clearTimeout(botTimer);
    if (g.phase === 'over') return;
    const who = g.phase === 'lag' ? g.lagTurn : g.phase === 'aim' ? g.turn : null;
    if (who == null || !g.players[who].isBot) return;
    botTimer = setTimeout(() => {
      if (g.phase === 'lag') fireBot({ ...BB.bot.lagPlan(g, botRng), technique: 'STRAIGHT' });
      else if (g.phase === 'aim') {
        const plan = BB.bot.takeTurn(g, botRng);
        flushLog();
        refreshHud();
        fireBot(plan);
      }
    }, 900);
  }

  function fireBot(plan) {
    // show the bot's hand tensioning up to its power so the human can read the shot
    ui.aimFrom = shooterPos();
    ui.aim = { angle: plan.angle, power: 0.03, technique: plan.technique || 'STRAIGHT' };
    const t0 = ui.time;
    const grow = () => {
      if (!ui.aim) return;
      ui.aim.power = Math.min(plan.power, 0.03 + (ui.time - t0) / g.cfg.flickPeriod);
      if (ui.aim.power < plan.power) botTimer = setTimeout(grow, 30);
      else botTimer = setTimeout(() => { ui.aim = null; ui.aimFrom = null; fire(plan); }, 250);
    };
    grow();
  }

  // ---------- HUD ----------
  function refreshHud() {
    const turnText =
      g.phase === 'lag' || g.phase === 'lagRolling'
        ? `Giành quyền đi trước — ${g.players[g.lagTurn].name} búng tới vạch`
        : g.phase === 'over'
          ? `${g.players[g.winner].name} thắng!`
          : `Lượt: ${g.players[g.turn].name}`;
    $('#turn').textContent = turnText;
    $('#turn').style.color = g.players[g.phase.startsWith('lag') ? g.lagTurn : g.turn]?.color || '#fff';
    const ev = g.events && g.events.active;
    if (ev) {
      const d = BB.events.byType(ev.type);
      $('#event').innerHTML = '';
      const b = document.createElement('b');
      b.textContent = `${d.icon} ${d.name}`;
      const small = document.createElement('small');
      small.textContent = d.desc;
      $('#event').append(b, ` — còn ${ev.turnsLeft} lượt`, document.createElement('br'), small);
    } else {
      $('#event').textContent = g.phase.startsWith('lag') ? 'Trời yên.' : `Trời yên. Sự kiện kế tiếp sau ~${Math.max(1, g.events.nextIn)} lượt.`;
    }
    $('#players').innerHTML = '';
    g.players.forEach((pl, i) => {
      const card = document.createElement('div');
      const isTurn = !g.phase.startsWith('lag') && g.turn === i && g.phase !== 'over';
      card.className = 'card' + (isTurn ? ' turn' : '');
      card.style.borderColor = pl.color;
      const marbles = pl.marbles
        .map((m, k) => {
          const hearts = '❤'.repeat(Math.max(0, m.hp)) + '♡'.repeat(Math.max(0, g.cfg.maxHp - Math.max(0, m.hp)));
          const cls = m.broken ? 'broken' : k === pl.active ? 'cur' : '';
          const body = k === pl.active ? g.world.bodies.find((b) => b.owner === i && b.idx === k) : null;
          const tag = !m.broken && body && g.cfg.holeFirst ? (body.ready ? ' <b title="Đã vào lỗ — được tấn công">⚔</b>' : ' <b title="Chưa vào lỗ — chưa được tấn công">◌</b>') : '';
          return `<span class="mb ${cls}" title="Bi ${k + 1}"><i style="background:${pl.color}"></i>${m.broken ? 'vỡ' : hearts}${tag}</span>`;
        })
        .join('');
      const armed = Object.entries(pl.armed).filter(([, v]) => v).map(([k]) => `<span class="armed">${BB.powers.byCode(k).icon} sẵn sàng</span>`).join('');
      const counts = {};
      pl.powers.forEach((c) => (counts[c] = (counts[c] || 0) + 1));
      const canUse = isTurn && !pl.isBot && g.phase === 'aim';
      const powers = Object.entries(counts)
        .map(([c, n]) => {
          const p = BB.powers.byCode(c);
          return `<button class="pw" data-code="${c}" ${canUse ? '' : 'disabled'} title="${p.desc}">${p.icon} ${p.name}${n > 1 ? ' ×' + n : ''}</button>`;
        })
        .join('');
      card.innerHTML = `<h3 style="color:${pl.color}">${pl.name}${pl.isBot ? ' 🤖' : ''}</h3><div class="mbs">${marbles}</div>
        <div class="pws">${powers || '<em>Chưa có chức năng — bắn lọt lỗ để nhận</em>'}${armed}</div>`;
      $('#players').appendChild(card);
    });
    document.querySelectorAll('.pw').forEach((btn) => (btn.onclick = () => onPower(btn.dataset.code)));
    setTechnique(ui.technique);
  }

  function onPower(code) {
    if (code === 'FREE_MOVE') {
      ui.mode = ui.mode === 'move' ? null : 'move';
      toast(ui.mode ? 'Bấm vào vị trí mới trong vòng tròn để dời bi (Esc để huỷ)' : 'Huỷ dời bi');
      return;
    }
    if (!G.usePower(g, code)) toast('Không dùng được chức năng này lúc này');
    flushLog();
    refreshHud();
  }

  function toast(text) {
    const t = $('#toast');
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  function showWin() {
    $('#win-text').textContent = `🏆 ${g.players[g.winner].name} thắng!`;
    clearTimeout(winTimer);
    winTimer = setTimeout(() => $('#overlay').classList.remove('hidden'), 700);
  }

  BB.ui = { init };
  window.addEventListener('DOMContentLoaded', init);
})((globalThis.BanBi = globalThis.BanBi || {}));
