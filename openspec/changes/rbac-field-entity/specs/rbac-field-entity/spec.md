## ADDED Requirements

### Requirement: Secured entities are registered in code
An entity class annotated `@SecuredEntity` SHALL be listed as a securable table; its pickable columns SHALL be its column
properties minus system columns and relationships. Column groups SHALL belong to a secured entity, not to an app.

#### Scenario: Pickable columns
- **WHEN** `Transporter` is annotated `@SecuredEntity(label = "Tài xế")`
- **THEN** the platform admin can group `phoneNumber`, `identificationNo`, … and never `id`, `version`, `companyId` or audit columns

### Requirement: Effective level per entity group
The effective level of a group SHALL be the highest level granted to the caller by roles or active overrides; with no grant it SHALL be
the group's default level (READ unless chosen). PLATFORM_ADMIN SHALL get WRITE.

#### Scenario: No grant
- **WHEN** the group `pii` of `Transporter` has default level READ and no role of the caller grants it
- **THEN** the caller sees the phone column unmasked and cannot change it

### Requirement: Every SQL result follows the entity rule
Each key of a `queryForListCamel` result whose base column belongs to a group SHALL be removed (HIDDEN) or masked (MASKED) by the
caller's level, and filters / sorts on such keys SHALL be dropped, whatever app, alias or join produced it.

#### Scenario: Bill joins drivers
- **WHEN** a dispatcher with `pii` HIDDEN searches bills whose SQL selects `d.phone_number AS driver_phone`
- **THEN** rows carry no `driverPhone` and a filter on `driverPhone` is ignored

### Requirement: Writes keep columns the caller cannot edit
On update, a column below WRITE SHALL keep its stored value without error; on insert, a value in a column below WRITE SHALL fail with
`FIELD_WRITE_DENIED` (entity, column). Saving a joined table from another screen SHALL need only that screen's app Edit right.

#### Scenario: Dispatcher saves a bill with a driver phone
- **WHEN** a dispatcher with `pii` READ saves a bill whose trip sets driver 7's phone
- **THEN** the bill and trip are saved and driver 7's phone is unchanged

#### Scenario: New driver with a phone
- **WHEN** the same dispatcher creates a driver with a phone from the Bill screen
- **THEN** the save fails with `FIELD_WRITE_DENIED` naming `Transporter.phoneNumber`
