## ADDED Requirements

### Requirement: Unit groups and units catalog
The system SHALL store unit groups (`name` unique, `label`) and units (`name` unique, `label`, `isoCode`, `description`, `enDescription`, `groupName`, `scale`) where `groupName` MUST reference an existing group. Unit and alias names SHALL be stored as entered (trimmed) and SHALL be unique case-insensitively.

#### Scenario: Save keeps Vietnamese name
- **WHEN** `save` is called with a unit named ` Xe tải ` in group `truck`
- **THEN** the unit is persisted with name `Xe tải`

#### Scenario: Case-insensitive duplicate rejected
- **WHEN** `save` is called with a new unit named `kgm` while `KGM` exists
- **THEN** it fails with error code `DUPLICATE_NAME`

#### Scenario: Unknown group rejected
- **WHEN** `save` is called with `groupName = "nope"`
- **THEN** it fails with error code `GROUP_NOT_FOUND`

### Requirement: Unit aliases
A unit SHALL have zero or more aliases. Alias names SHALL be globally unique and SHALL NOT equal the name of another unit. Removing an alias from the unit's list SHALL delete it.

#### Scenario: Alias clashes with another unit
- **WHEN** a unit is saved with alias `TNE` while unit `TNE` exists
- **THEN** it fails with error code `ALIAS_CONFLICT`

### Requirement: Search units
`search` SHALL return active units by default, filterable by a list of group names (`groupNames`), by storage state, and by a case-insensitive text search over name, label, ISO code, descriptions and alias names, ordered by label, capped by `limit`.

#### Scenario: Filter by group
- **WHEN** `search` is called with `groupNames = ["weight"]`
- **THEN** only units in group `weight` are returned

#### Scenario: Search matches alias
- **WHEN** `search` is called with `search = "kgs"`
- **THEN** unit `KGM` is returned

### Requirement: Lookup by name or alias
`getByName` SHALL resolve a unit by its name or any alias, case-insensitively, and SHALL fail with `NOT_FOUND` when nothing matches.

#### Scenario: Lookup via alias
- **WHEN** `getByName("kgs")` is called
- **THEN** unit `KGM` is returned

#### Scenario: Name match is case-insensitive
- **WHEN** `getByName("cbm")` is called
- **THEN** unit `CBM` is returned (not `MTQ`)

### Requirement: Unit conversion
`convert(value, from, to)` SHALL return `value * from.scale / to.scale` when both units (resolved by name or alias) are in the same group and both scales are greater than 0; otherwise it SHALL fail with `UNIT_NOT_CONVERTIBLE`.

#### Scenario: Weight conversion
- **WHEN** `convert(2500, "KGM", "TNE")` is called
- **THEN** the result is `2.5`

#### Scenario: Cross-group conversion
- **WHEN** `convert(1, "KGM", "MTQ")` is called
- **THEN** it fails with `UNIT_NOT_CONVERTIBLE`

#### Scenario: Non-scalable group
- **WHEN** `convert(1, "PK", "CS")` is called
- **THEN** it fails with `UNIT_NOT_CONVERTIBLE`

### Requirement: Change storage state in bulk
`changeStorageState(ids, state)` SHALL update all given units in a single statement and archived units SHALL be excluded from default search.

#### Scenario: Archive units
- **WHEN** `changeStorageState([id1, id2], ARCHIVED)` is called
- **THEN** both units are archived and absent from `search` with no storage-state filter

### Requirement: Seed data
The migration SHALL seed groups `weight`, `volume`, `length`, `packing`, `truck` (111 units) as listed in the design and SHALL NOT seed a `quantity` group. All groups SHALL be seeded with legacy names, labels and descriptions unchanged, without aliases, plus the scales defined in the design.

#### Scenario: Legacy packing units seeded
- **WHEN** the database is migrated and `search` is called with `groupNames = ["packing"]`
- **THEN** 47 units are returned, `KG` is labelled `Keg(s)`, and `carton` exists with its lower-case name

#### Scenario: Legacy length units seeded with scales
- **WHEN** the database is migrated
- **THEN** group `length` has 5 units and `convert(1, "MTR", "CM")` returns `100`, `convert(1, "FOT", "INC")` returns `12`

#### Scenario: Legacy weight units seeded with scales
- **WHEN** the database is migrated
- **THEN** group `weight` has 7 units including `Lbs` and `LBR` as distinct units, and `convert(2500, "KGM", "TNE")` returns `2.5`, `convert(1, "TONS", "TNE")` returns `1`

#### Scenario: Legacy truck units seeded verbatim
- **WHEN** the database is migrated and `search` is called with `groupNames = ["truck"]`
- **THEN** 43 units are returned, including `SHIPMENT`, `20ISOTANK` and `Xe tải lạnh` with names identical to legacy

#### Scenario: Legacy volume units seeded with scales
- **WHEN** the database is migrated
- **THEN** group `volume` has 9 units and `convert(1, "CBM", "LTR")` returns `1000`, `convert(1, "MTQ", "CBM")` returns `1`, and `convert(1, "TEU", "CBM")` fails with `UNIT_NOT_CONVERTIBLE`

### Requirement: Unit management UI
The TMS web UI SHALL provide a Units list (filterable by group, text search, storage state), a popup editor for create/edit including aliases, and a `BBRefUnit` input that searches units restricted by `groupNames` and binds the unit name to a bean field.

#### Scenario: Filter list by group
- **WHEN** the user selects group `volume` in the list's group panel
- **THEN** the list reloads with `groupNames = ["volume"]`

#### Scenario: BBRefUnit restricted by group
- **WHEN** `BBRefUnit` is rendered with `groupNames={['weight']}` and the user types `k`
- **THEN** only weight units are suggested
