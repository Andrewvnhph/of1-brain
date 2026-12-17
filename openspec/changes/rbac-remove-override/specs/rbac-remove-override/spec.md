## ADDED Requirements

### Requirement: Access comes only from roles
Effective access SHALL be computed only from the department roles of the account's department, its personal roles at the company
(not expired) and the built-in platform admin; there SHALL be no per-account app override.

#### Scenario: Temporary right
- **WHEN** an admin must give an account extra rights until 31/12
- **THEN** the admin assigns a personal role with expiry 31/12 and a reason, and the right disappears after that date

### Requirement: Removal is safe for existing data
The migration SHALL stop (HALT) when an ACTIVE override still exists, so no granted right is dropped silently.

#### Scenario: No active override
- **WHEN** no ACTIVE override exists
- **THEN** overrides are no longer read (the table is kept, deprecated, until a later cleanup) and the app `core.override` is no longer offered
