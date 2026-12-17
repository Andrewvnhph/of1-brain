## ADDED Requirements

### Requirement: Column values follow the field-group level
For a method of an app that declares field groups, the result SHALL omit the columns of groups at level `HIDDEN` and SHALL partially mask the values of groups at level `MASKED`; `READ` and `WRITE` SHALL return the value. Search, filter and sort conditions on columns the caller cannot read unmasked SHALL be ignored.

#### Scenario: Hidden phone
- **WHEN** a user whose roles give `fleet.transporter#pii` = `HIDDEN` searches transporters
- **THEN** no row contains `phoneNumber` or `identificationNo`

#### Scenario: Masked phone
- **WHEN** the level is `MASKED` and a transporter's phone is `0901234567`
- **THEN** the row contains `090****567`

### Requirement: Saving keeps columns the caller cannot write
When records of an app with field groups are saved, every column whose group level is below `WRITE` SHALL keep its stored value, read with the app's search SQL by `ids`; a new record SHALL leave it empty. No error SHALL be raised for such columns.

#### Scenario: Masked value sent back
- **WHEN** a user with `pii` = `MASKED` saves a transporter row that still carries `090****567`
- **THEN** the stored phone stays `0901234567`

### Requirement: Lists and forms show only permitted columns
The client SHALL remove `HIDDEN` columns from the list configuration (not offered in column chooser, views, favorites, filters or sorts), SHALL make `MASKED` and `READ` columns read-only in lists and forms, and SHALL send only `WRITE` columns when saving list rows.

#### Scenario: Column chooser
- **WHEN** `pii` is `HIDDEN`
- **THEN** the transporter list has no phone column and the column chooser does not offer it

### Requirement: Platform admin defines column groups from the table's columns
Column groups SHALL be data created, edited and deleted by PLATFORM_ADMIN on the "Nhóm cột" page, not declared in code. The pickable columns of an app SHALL be the columns returned by its search SQL that are also writable properties of its entity, excluding system columns; a column SHALL belong to at most one active group of the app.

#### Scenario: Pick only real columns
- **WHEN** the platform admin saves a group with a column not in the app's pickable columns
- **THEN** the save fails with `FIELD_GROUP_COLUMN_NOT_SECURABLE`

#### Scenario: One group per column
- **WHEN** `phoneNumber` is already in group `pii` and another group of the same app picks it
- **THEN** the save fails with `FIELD_GROUP_COLUMN_TAKEN`

#### Scenario: Company admin cannot define groups
- **WHEN** a user who is not platform admin saves or deletes a group
- **THEN** the call fails with `PERMISSION_DENIED`

### Requirement: Creating a group keeps current access
Creating a column group SHALL give every role and active override already holding the app level `READ`, or `WRITE` when it can write the app, and the built-in PLATFORM_ADMIN role `WRITE`.

#### Scenario: New group
- **WHEN** the platform admin creates `fleet.transporter#pii`
- **THEN** a role that could view transporters still sees the phone column until an admin lowers its level
