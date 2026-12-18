## 1. Tests first (RED)
- [x] 1.1 `tests/v3.test.js`: terrain, slope, sinkholes, tremor, curve, lob (16 tests), failing before the code

## 2. Terrain + physics
- [x] 2.1 `src/terrain.js` generate/height/grad + config constants
- [x] 2.2 `physics.js`: slope, spin, flight, landing impulse, sinkCheck

## 3. Rules
- [x] 3.1 `game.js`: TECHNIQUES, tremor, lob launch, terrain in createGame, sinkhole resolution, two-sided win check

## 4. Bot + playtest
- [x] 4.1 `bot.js` pathBlocked + lobPlan; playtest metrics sinks/lobs + thresholds

## 5. Render
- [x] 5.1 Hillshade/contours/sinkholes, airborne marble, flick hand + tension ring, lob reticle, terrain minimap; smoke test

## 6. UI
- [x] 6.1 Camera lock, minimap drag-to-look, back-to-marble; flick input; technique bar + keys 1–4; rules text

## 7. Review
- [x] 7.1 Full tests + playtest + screenshot + independent review; fix CRITICAL/HIGH
