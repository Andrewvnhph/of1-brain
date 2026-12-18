## Why

The dev found the v2 controls too much like billiards (pull back a cue) and the camera wandering ahead of the marble. The flat map also made every shot a straight roll. They asked for a camera locked on the marble (look elsewhere only through the minimap), a traditional Vietnamese flick, hills and sinkholes, and hand techniques: straight, curve and lob ("cẩu") over terrain.

## What Changes

- Camera locked on the shooter's marble (follows the rolling marble). The v2 aim look-ahead and the overview toggle (M) are removed; the minimap is clicked or dragged to look around, and "Về bi" or Space returns.
- Flick input replaces the slingshot. Press toward the target and hold: a tension meter ping-pongs 0→100→0 %. Release to flick. Hand tremor scales with power².
- Seeded terrain: Gaussian hills push rolling marbles downhill. A slow marble that rolls into a sinkhole falls in: −1 HP and back to the start line, or it breaks at 0 HP.
- Hand techniques: STRAIGHT, CURVE_L, CURVE_R (sideways spin) and LOB (ballistic, passes over everything, a landing on a marble counts as a hit).
- The bot lobs when a sinkhole or tall hill blocks the straight path. Playtest tracks sinks and lobs.
- Supersedes the camera clause of `ban-bi-v2` ("look ahead … overview").

## Impact

- `code/ban-bi/src/{terrain(new),physics,game,bot,render,ui,config}.js`, `index.html`, tests.
