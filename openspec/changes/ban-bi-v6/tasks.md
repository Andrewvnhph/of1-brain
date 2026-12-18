## 1. Tests first (RED)
- [x] 1.1 `tests/v6.test.js`: events, mountains, sinks, bot, hole-first rule, playtest; v2 tests migrated to arrays

## 2. Hazards
- [x] 2.1 events.js multi tornadoes / strikes; physics tornado loop; render + minimap; ui forced event

## 3. Terrain + physics
- [x] 3.1 terrain.generate ridges + valley; grad by kind
- [x] 3.2 slopeAccel caps, steep rule, fence support; safety net resolves directly; curve tuning

## 4. Rule + bot
- [x] 4.1 holeFirst: ready flag, collect/resolveShot, spawn/sendToStart
- [x] 4.2 bot searchShot/trySim (blast, robustness), hole target while not ready

## 5. UI + docs
- [x] 5.1 Badges ◌/⚔, "VÀO LỖ TRƯỚC" label, HUD, rules text, contour spacing

## 6. Review
- [x] 6.1 Full tests + playtest + independent review; fix CRITICAL/HIGH
