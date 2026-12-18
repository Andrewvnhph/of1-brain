## Context
See `designs/games/ban-bi.md` §v5.

## Decisions
- **D1 Tuning, not new mechanics**: the dev asked for "stronger" and "harder"; constants plus a tremor floor and power jitter change the feel without new UI.
- **D2 The tremor floor** (`tremorFloor`) removes the "perfect soft tap" that made follow-up shots trivial.
- **D3 Power jitter** applies only to ground shots; lobs already jitter their range.
- **D4 The bot shares the same tremor**, so difficulty stays symmetric.
