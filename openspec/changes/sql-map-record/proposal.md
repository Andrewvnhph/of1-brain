# Proposal: sql-map-record

## Why
`SqlQueryManager.queryForListCamel` returns plain `List<Map<String, Object>>`, so 27 caller files (re-counted 2026-12-16 after the `ai/partner` merge) cast by hand (`(String) r.get(..)`, `((Number) ..).longValue()`) and duplicate helpers (`lng`, `bool`, `instant`). Old of1-tms returned `SqlMapRecord extends MapObject` with typed getters; tmsv2 has no of1-core dependency to reuse it.

## What changes
- New `com.of1.tms.core.sql.SqlMapRecord extends LinkedHashMap<String, Object>` with null-safe typed getters (`getString/getLong/getInteger/getDouble/getBigDecimal/getBoolean/getDate/getInstant/getEnum`) reading through `Number`, plus `getIds/getIdSet`.
- `queryForListCamel` returns `List<SqlMapRecord>` (same keys, same date strings).
- Callers (core + tms fleet) switch to `List<SqlMapRecord>` and typed getters; duplicated helpers removed.
- Rule backend §2 + `SqlCallPatternGlobalTest` forbid casting SQL rows by hand.

## Impact
- Java signatures of ~20 public service methods change `List<Map<String, Object>>` → `List<SqlMapRecord>` (source-level only).
- RPC JSON unchanged (guarded by a test).
- Implementation deferred (dev 2026-12-15). Design: `designs/of1-tmsv2/sql-map-record.md`.
