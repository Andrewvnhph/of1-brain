## Why

The dev finds marbles bounce too far apart after a hit and asks to halve it.

## What Changes

- `blastPower` 840 -> 420: the explosion knock-back on the first enemy hit is halved. Restitution is unchanged.

## Impact

- `code/ban-bi/src/config.js`, `tests/v7.test.js`, `tests/v5.test.js` (historical tests pin 840).
