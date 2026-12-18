## Context
See `designs/games/ban-bi.md` §v6 (research, A26–A31).

## Decisions
- **D1 Separate slope caps.** The hill slope may exceed friction (up to slopeCap 3.5×), so mountains block. The sink pull is capped at sinkCap 2.5×. Weather stays under 0.85×. Termination: the slope field is conservative and friction dissipates energy; weather is capped below friction.
- **D2 "Steep" only for hills.** Steep flanks forbid resting (the marble rolls back). Sink rims allow resting, otherwise every marble that stops near a sinkhole would fall in.
- **D3 A valley to the hole.** With the hole-first rule the hole must stay reachable, so the mountains form two ridges and no sinkhole sits on the valley floor.
- **D4 The safety net resolves directly.** A tick could restart a marble on a steep flank, so the shot would never end.
- **D5 The bot searches by simulation** (blast included) only when terrain blocks the way or the plain shot would sink it. Only robust shots are kept.
- **D6 Hole-first via a per-marble `ready` flag**, set only in resolveShot's own-shot hole branch, so a blast, a free move or the opponent pushing it in does not count.
