## Context
See `designs/games/ban-bi.md` §v4 (research, A18–A22).

## Decisions
- **D1 Radial velocity impulse with linear falloff** (as Unity AddExplosionForce), not a force over time: it is instant, deterministic and easy to test.
- **D2 Once per shot, on the first enemy hit**: blasts on every chain collision would make outcomes unreadable.
- **D3 Strength scales with the collision impulse** (k ∈ [0.5, 1]): this keeps the v1 rule that the collision force decides how far marbles fly.
- **D4 The blast lives in the game layer** (`collect` → `physics.blast`): physics stays rule-free; the renderer learns about it through a `blast` event.
