## Why

The dev wants a stronger explosion (twice as strong) and harder shooting overall.

## What Changes

- `blastPower` 420 → 840.
- Harder flick: tremor 0.08 → 0.14, a tremor floor so soft taps also stray, power jitter so distance is less exact, and a faster meter (1.1 s → 0.8 s).
- Playtest compares v4 and v5 tuning.

## Impact

- `code/ban-bi/src/config.js`, `src/game.js` (shoot), `index.html` rules text, tests.
