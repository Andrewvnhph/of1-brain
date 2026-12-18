## Why

The dev wants several tornadoes and lightning strikes at once, terrain that really shapes the match (mountains that need a very strong shot or a curve), sinkholes that bend paths hard, and a new rule: a marble from the start line must get into the hole before it may attack.

## What Changes

- 2–3 tornadoes per TORNADO event (`world.tornadoes`), 2–3 strike circles per lightning turn (`strikes`).
- Two ridges of tall mountains around a valley that leads to the hole. Steep flanks: a marble cannot rest there and rolls back. The fence holds marbles.
- Deeper, narrower sinkholes with a stronger, separately capped pull; resting on a rim is allowed.
- Stronger curve shots.
- Rule `holeFirst`: a marble that is not `ready` cannot attack. It becomes ready by entering the hole with its own shot, and loses that on returning to the start line.
- The bot searches simulated shots when terrain is in the way and targets the hole while not ready.
- The safety net ends a shot directly.
- **BREAKING (internal)**: `world.tornado` → `world.tornadoes[]`, `events.active.strike` → `strikes[]`.

## Impact

- `code/ban-bi/src/{config,terrain,physics,events,game,bot,render,ui}.js`, `index.html`, tests.
