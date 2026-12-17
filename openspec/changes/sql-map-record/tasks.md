# Tasks: sql-map-record

> Implemented 2026-12-16 on `ai/sql-map-record` (`ecf2094`, `3b27f24`), no WP split (8 tasks, backend only). Full suite: 731 core tests, only the 3 pre-existing Geo/Location failures; tms green.

- [x] 1.1 RED `SqlMapRecordTest` (Long→Integer, BigDecimal→Long, missing key, wrong type, compact date, enum, getIds) + `SqlMapRecordJsonTest` → GREEN `SqlMapRecord`
- [x] 1.2 RED: core IT asserts rows are `SqlMapRecord` → GREEN `SqlQueryManager.queryForListCamel`
- [x] 1.3 RED: guarded query still returns `SqlMapRecord`; masked column → `getString` returns the mask, `getLong` throws → GREEN `SqlResultGuard.RowFilter.apply` / `ColumnRules.apply` take `List<? extends Map<String, Object>>` (D6, D7)
- [x] 2.1 Core callers (22 files incl. partner `CompanyLineage`, `CorePartnerService`, `CoreExternalSystemService`; re-counted after the `ai/partner` merge) + `RoleUsage` + 13 test files → `List<SqlMapRecord>`, typed getters; remove `lng`/`bool`/`instant` helpers
- [x] 2.2 tms callers (`GPSConfigLogic`, `TransporterLogic`, `VehicleLogic`, `VehicleOwnerPolicy`, `VehicleOwnerRoleGuard`)
- [x] 3.1 RED guard in `SqlCallPatternGlobalTest.noHandCastOfSqlRows` (no `(Number)` / `(String)` cast or `lng`/`asLong`/`bool`/`instant` helper on a `queryForListCamel` row; a `List<Map<String, Object>>` declaration is now a compile error) → GREEN
- [x] 3.2 Rule `designs/of1-tmsv2/rules/backend.md` §2
- [x] 4.1 Full backend test (baseline: 3 pre-existing Geo/Location failures) + `/code-review`, fix CRITICAL/HIGH
