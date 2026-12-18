// Tuning numbers for the whole game, in one place. Units: px, px/s, px/s^2.
(function (BB) {
  BB.CONFIG = Object.freeze({
    field: { w: 1600, h: 1000 }, // v2: bigger yard (was 960x600) — longer, harder shots
    marbleR: 11,
    hole: { x: 260, y: 500, r: 20, captureSpeed: 260 },
    startLineX: 1380,
    // Lag throw origin: each player stands level with the hole (x = hole.x).
    lagOriginsY: [420, 580],
    friction: 260, // rolling resistance as constant deceleration (a = mu * g)
    maxSpeed: 900, // reach v^2/2a ~ 1560px; 900/120 = 7.5px per step < r
    windMax: 60, // max wind acceleration; always < friction so marbles still stop
    restitution: 0.92, // marble-marble, glass ~0.92-0.98
    wallRestitution: 0.5,
    restSpeed: 4, // below this a marble snaps to rest
    dt: 1 / 120, // fixed physics step (max travel/step 6px < radius => no tunneling)
    maxHp: 3,
    marblesPerPlayer: 3,
    touchGap: 4, // centre distance <= 2r + touchGap counts as "touching"
    freeMoveRadius: 110,
    lagTieEps: 0.5,
    view: { w: 960, h: 600 }, // camera viewport (canvas size)
    // ---- v2 random events + extreme weather ----
    events: true,
    eventGap: [3, 5], // turns between events
    eventTurns: 3, // how long an event lasts
    sandFrictionMul: 1.8, // desert sand: marbles bog down
    rainFrictionMul: 0.55, // rain: slippery mud
    tornado: { r: 130, speed: 90, strength: 600, hop: 1.5, count: [2, 3] }, // v6: 2-3 tornadoes per event // hop = seconds of drift between turns
    lightningR: 90,
    lightningCount: [2, 3], // v6: strike circles warned per turn
    pickupR: 22, // generous: a token is easier to roll over than a hole
    pickupCount: 2,
    extAccelCap: 0.85, // wind + tornado + slope never exceed 85% of effective friction => always stops
    // ---- v3 terrain ----
    terrain: true,
    slopeG: 600, // accel = -slopeG * grad(height)
    sinkCap: 2.5, // v6: sinkhole bowls pull up to 2.5x friction (bend passing marbles, rest on the rim is allowed)
    slopeCap: 3.5, // v6: slope push may reach 3.5x friction: steeper than 1x friction = cannot stop there, rolls back
    // v6: tall mountains between the hole and the start line (a strong shot, a curve or a lob gets past), a few low hills,
    // wide deep sinkholes that bend passing marbles
    terrainGen: { valley: 70, mountains: 4, mountainA: [260, 330], mountainS: [100, 130], hills: 3, hillA: [30, 60], hillS: [90, 150], sinks: 2, sinkA: 160, sinkS: 65, pit: 20 },
    sinkSpeed: 420, // faster than this the marble jumps the pit
    // ---- v3 traditional flick + hand techniques ----
    tremor: 0.14, // v5 (harder): max angle error (rad) ~ tremor * (tremorFloor + power^2) * technique factor
    tremorFloor: 0.15, // v5: even a soft tap shakes a little
    lobJitter: 0.5, // lob range x (1 +/- tremor * power * technique * lobJitter)
    powerJitter: 0.35, // v5: launch speed x (1 +/- tremor * power * powerJitter) -> distance control is harder too
    curveSpin: 800, // v6 (was 280): sideways accel of a curve shot (px/s^2), strong enough to bend around a mountain
    curveDecay: 2.5, // v6 (was 0.9): spin fades slowly (s)
    lobMaxRange: 650, // flight distance at full power (45 deg launch)
    lobGravity: 1800,
    lobLandKeep: 0.35, // share of horizontal speed kept when it lands
    lobWindMul: 1.5, // wind pushes a flying marble harder
    landImpulse: 160, // "bổ": push given to a marble landed on
    // v6 rule: a marble that starts on the start line must get into the hole (with its own shot) before it may attack
    holeFirst: true,
    // v4: the first hit of a shot explodes and throws nearby marbles apart -> the extra shot is a long one
    blast: true,
    blastR: 170, // px: radius of the explosion
    blastMaxSpeed: 1300, // v5 review: blasted marbles may exceed maxSpeed; 2 * 1300 / 120 < 2r -> still no tunneling
    blastPower: 420, // v7 (dev): half of v5 (840) -> softer bounce after a hit. px/s added at the centre, falling off linearly to 0 at blastR
    blastRefImpulse: 300, // collision impulse that gives a full-size blast
    blastMinK: 0.5, // even a soft hit makes half a blast
    flickPeriod: 0.8, // v5: faster than v4 (1.1). seconds for the flick meter to go 0 -> 1 (then back down)
  });
})((globalThis.BanBi = globalThis.BanBi || {}));
if (typeof module !== 'undefined') module.exports = globalThis.BanBi;
