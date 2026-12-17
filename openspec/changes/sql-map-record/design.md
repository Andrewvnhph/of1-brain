# Design: sql-map-record

Full design (research, getter table, caller list, risks): `designs/of1-tmsv2/sql-map-record.md`.

## Decisions
- D1 Port a lean `SqlMapRecord` into `com.of1.tms.core.sql` (no of1-core dependency). Getters convert via `Number`; no silent `0` default; wrong type → `IllegalStateException`. Dropped from `MapObject`: put*/Excel date/Properties/`get(Class)`/`createMapValues`.
- D2 `queryForListCamel` builds `SqlMapRecord` rows; key/date conversion unchanged.
- D3 Only rows coming from `queryForListCamel` change type; hand-built maps stay `Map` (assumption).
- D4 No zero-arg getters → Jackson emits only map entries; parity test (Jackson behaviour for Map subclasses is `unverified` in docs, so the test is the guard).
- D5 Rule backend §2 + guard test updated.
- D6 (re-check 2026-12-16) `SqlResultGuard.RowFilter.apply` and `ColumnRules.apply` take `List<? extends Map<String, Object>>`; the filter edits rows in place, so guarded rows stay `SqlMapRecord`.
- D7 (re-check 2026-12-16) A masked column holds a `String`; typed numeric getters on it throw `IllegalStateException` (D1 kept). No `internalRead()` change: checked while coding, `Transporter` is the only `@SecuredEntity`, `core_company` is not secured and count columns are expressions, so `CompanyLineage` / `VehicleOwnerRoleGuard` reads are never masked (a red test is impossible). Server-only reads of a secured entity must use `SqlQueryParams.internalRead()` (rule §2 still bans `queryForList`).

## Research (short)
of1-core `SqlMapRecord`/`MapObject` (bugs: `(Integer)` cast of `Long`, no `BigDecimal`); Spring `queryForList` returns plain maps ([doc](https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/jdbc/core/namedparam/NamedParameterJdbcTemplate.html)); jOOQ `Record.get(String, Class)` converts values ([doc](https://www.jooq.org/javadoc/latest/org.jooq/org/jooq/Record.html)). RowMapper/DTO rejected by rule §2.

## Risks
`ai/partner` and the rbac branches are merged (`origin/develop` @ `ae9ad51`); no known open branch edits these callers. `CompanyLineage` / `VehicleOwnerRoleGuard` columns are not securable today (verified, see D7).
