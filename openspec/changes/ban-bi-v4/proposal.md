## Why

The dev wants a hit to feel explosive and the follow-up (extra) shot after a hit to be harder: today the two marbles stay close, so the second shot is an easy tap (87 % hit rate in playtests).

## What Changes

- The first hit on an enemy marble in a shot creates an explosion at the contact point: every grounded marble within `blastR` is pushed radially away, with linear falloff, scaled by the collision impulse.
- Only one explosion per shot; damage rules unchanged.
- Explosion visuals and sound; the playtest measures the follow-up gap and hit rate.

## Impact

- `code/ban-bi/src/{config,physics,game,render,ui}.js`, `index.html`, tests. The touch penalty becomes rare (kept as a rule).
