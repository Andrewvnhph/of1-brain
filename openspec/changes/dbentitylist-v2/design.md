See `designs/of1-tmsv2/dbentitylist-v2.md` (approach, file boundary, data model, assumptions).

Key decisions:
- Promise-based `IGridBackend` instead of callback `server.*` → plugin is pure and unit-testable.
- New files under `entity/v2/`, imported via `@of1-tms/ui/entity/v2` → legacy `entity/index.ts` untouched.
- `writeCap` prop instead of adding `PageContext.hasUserWriteCapability()`.
