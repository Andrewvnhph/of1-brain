## ADDED Requirements

### Requirement: Typed row getters
`SqlMapRecord` SHALL extend `LinkedHashMap<String, Object>` and provide getters that convert through `Number` (never a direct `(Integer)`/`(Long)` cast), return `null` for a missing or null key (blank string → `null` for numeric getters), and offer `def` overloads for defaults.

#### Scenario: Long column read as Integer
- **WHEN** a row holds `count = 5L` and the caller calls `getInteger("count")`
- **THEN** it returns `5` without `ClassCastException`

#### Scenario: BigDecimal column read as Long
- **WHEN** a row holds `id = new BigDecimal("12")`
- **THEN** `getLong("id")` returns `12L`

#### Scenario: Missing key
- **WHEN** the key is absent
- **THEN** `getLong(key)` returns `null` and `getLong(key, 0L)` returns `0`

#### Scenario: Wrong type
- **WHEN** `getLong("code")` is called on value `"abc"`
- **THEN** it throws `IllegalStateException` naming the key and value

#### Scenario: Compact date string
- **WHEN** a row holds the compact string produced by `queryForListCamel` for a timestamp
- **THEN** `getDate` / `getInstant` return that moment

#### Scenario: Enum
- **WHEN** a row holds `level = "WRITE"`
- **THEN** `getEnum("level", FieldLevel.class)` returns `FieldLevel.WRITE`; blank or null returns `null`

### Requirement: queryForListCamel returns SqlMapRecord
`SqlQueryManager.queryForListCamel` SHALL return `List<SqlMapRecord>` with camelCase keys in column order and date values as compact strings, as before.

#### Scenario: Same content
- **WHEN** a script selects `company_id, created_time`
- **THEN** each row is a `SqlMapRecord` with keys `companyId`, `createdTime` and `createdTime` as a compact datetime string

### Requirement: Column-security guard keeps the row type
Rows of `queryForListCamel` edited by `SqlResultGuard` SHALL remain `SqlMapRecord`; a masked column SHALL hold the mask string.

#### Scenario: Guarded rows stay SqlMapRecord
- **WHEN** a secured script runs through `queryForListCamel` and the guard hides or masks columns
- **THEN** every row is a `SqlMapRecord`, hidden keys are absent (`getLong` returns `null`) and `getString` on a masked column returns the mask

#### Scenario: Typed numeric read of a masked column
- **WHEN** `getLong` is called on a column the guard masked
- **THEN** it throws `IllegalStateException` naming the key

### Requirement: RPC JSON unchanged
A `SqlMapRecord` SHALL serialize to the same JSON as a `LinkedHashMap` with the same entries (no extra bean properties, key order kept).

#### Scenario: Serialization parity
- **WHEN** `SqlMapRecord{id:1, code:"A"}` and `LinkedHashMap{id:1, code:"A"}` are written by the application `ObjectMapper`
- **THEN** both produce `{"id":1,"code":"A"}`

### Requirement: No hand casting of SQL rows
Callers of `queryForListCamel` SHALL hold rows as `List<SqlMapRecord>` (a `List<Map<String, Object>>` declaration no longer compiles) and read values with the typed getters; a guard test SHALL fail on a hand cast (`(Number)`, `(String)`, `(Long)`, `(Integer)`, `(Boolean)`) or a `lng` / `asLong` / `bool` / `instant` helper applied to a row value in main code.

#### Scenario: Guard
- **WHEN** a service writes `((Number) r.get("id")).longValue()` where `r` comes from `sqlQueryManager.queryForListCamel(...)`
- **THEN** `SqlCallPatternGlobalTest` fails naming the file
