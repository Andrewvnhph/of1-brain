# Design: sql-query-params

See `designs/of1-tmsv2/sql-query-params.md` (§2 kept, §3 dropped with reasons, §4 migration).

Key choices:
- One `toParams()` instead of of1-tms `toSqlParameter` + `toNamedQueryParams`; keys stay camelCase (Groovy scripts use `:camelCase` named params).
- Dates only through `rangeFilters` (strict parse) — no guessing from string length in `params`.
- Derived search values (`searchPlate`, `searchNoSpaces`) are computed in the service from `getSearchTerm()`.
- Company tree ordering uses an internal `tree` flag (the `orderBy` key now carries the user's `OrderBy`).
