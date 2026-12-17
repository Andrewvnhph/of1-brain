# Proposal: sql-query-params

## Why
Every tmsv2 list has its own `*SearchRequest` DTO and `toParams()`; the frontend sends `{ req: {...} }` with ad-hoc keys. of1-tms uses one generic `SqlQueryParams`. One shared query object removes the per-screen DTOs and lets the of1-tms list UI (search panel, filters) be ported.

## What changes
- Backend `com.of1.tms.core.sql.SqlQueryParams` (+ `SearchFilter`, `OptionFilter`, `RangeFilter`, `OrderBy`), trimmed from of1-tms; `toParams()` feeds `SqlBuilder`.
- `SqlBuilder.ORDER_BY`, storage state from option `storageState`, `MAX_RETURN` clamps ≤0.
- All `search*` RPCs take `SqlQueryParams params`; the 7 `*SearchRequest` classes are removed.
- Frontend `@of1-tms/ui/app/sql` helpers; list plugins, BBRef, CompanyEditor send `{ params }`.

## Impact
- **BREAKING** RPC payload: `{ req }` → `{ params }` for search methods (Unit, Company, Location, Geo, Account, GPSConfig, Transporter, Vehicle). `CoreCompanyService.save` keeps `{ req }`.
- Design: `designs/of1-tmsv2/sql-query-params.md`.
