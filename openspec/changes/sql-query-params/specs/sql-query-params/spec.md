## ADDED Requirements

### Requirement: Search RPCs take SqlQueryParams
Every list `search*` RPC SHALL accept one `SqlQueryParams params` (JSON `{ params: { params, filters, optionFilters, rangeFilters, orderBy, maxReturn } }`, of1-tms field names, unknown fields ignored).

#### Scenario: of1-tms shaped JSON
- **WHEN** the client sends `filters:[{name:"search",filterValue:"29A"}]`, `optionFilters:[{name:"types",selectOptions:["COMPANY","BRANCH"]}]`, `maxReturn:200`
- **THEN** `toParams()` yields `search="29A"`, `types=["COMPANY","BRANCH"]`, `limit=200`

### Requirement: Flatten for SqlBuilder
`toParams()` SHALL map text filters to trimmed values (`*`→`%`, blank dropped), option filters to `List<String>` (empty/`all`/`none` dropped), range filters to `<name>_from`/`<name>_to` timestamps (date-only upper bound = end of day; invalid date → `IllegalArgumentException`), free params as-is (blank string → null), `maxReturn` → `limit`.

#### Scenario: invalid range date
- **WHEN** a range filter value is `2026-12-01`
- **THEN** `toParams()` throws `IllegalArgumentException` naming the filter

### Requirement: Safe ORDER BY
`SqlBuilder.ORDER_BY(params, default)` SHALL convert camelCase fields to snake_case, accept only SQL identifiers and `ASC`/`DESC`, and fall back to the default order.

#### Scenario: injection attempt
- **WHEN** `orderBy.selectFields = ["label; DROP TABLE x"]`
- **THEN** `ORDER_BY` throws `IllegalArgumentException`

### Requirement: Storage state option
`FILTER_BY_STORAGE_STATE` SHALL read option `storageState` (one or many values) and default to `ACTIVE`.

#### Scenario: default
- **WHEN** no `storageState` option is sent
- **THEN** the clause is `storage_state IN (:storageState)` with `["ACTIVE"]`
