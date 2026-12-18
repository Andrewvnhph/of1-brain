## Context
Detailed design: `designs/games/ban-bi.md` §v3 (research, assumptions A12–A17).

## Decisions
- **D1 Terrain as a height field** (sum of Gaussians) with an analytic gradient. The slope acceleration is `−slopeG·∇h`, and it shares the external-push cap with wind and tornado, so marbles always stop. Alternative rejected: a tile/heightmap image, which is heavier and harder to test.
- **D2 Terrain RNG is a separate stream** (`seed ^ const`), so adding terrain does not shift wind or power rolls.
- **D3 Lob is 2.5D**: `z, vz` with gravity; ground interactions are off while airborne; landing keeps `lobLandKeep` of the speed. A landing on a marble applies at least `landImpulse` ("bổ").
- **D4 Curve = decaying sideways acceleration** perpendicular to the velocity. It never adds speed.
- **D5 Tremor** is drawn from the game RNG at the moment of shooting: deterministic and replayable.
- **D6 Sinkhole resolution** runs before the touch penalty. A shooter who sinks loses the extra turn; the win check covers both players.
- **D7 Camera lock + minimap free-look** only in the UI layer; the logic stays camera-free.
