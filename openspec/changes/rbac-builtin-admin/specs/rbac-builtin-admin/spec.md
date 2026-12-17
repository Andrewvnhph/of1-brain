## ADDED Requirements

### Requirement: Built-in platform admin role
The system SHALL keep exactly one built-in role (`code = PLATFORM_ADMIN`, `role_type = SYSTEM`, `category = INTERNAL`, `is_builtin = TRUE`, no company, no department). On every startup, in the catalog sync transaction, it SHALL grant every non-deprecated app view / write / delete `ORGANIZATION`, print and export, and every non-deprecated column group `WRITE`, dropping deprecated ones. The sync SHALL be idempotent and evict the access cache.

#### Scenario: Created on first startup
- **WHEN** the application starts and no built-in role exists
- **THEN** role `PLATFORM_ADMIN` exists with `is_builtin = TRUE` and one access row per non-deprecated app at the highest levels

#### Scenario: New app declared
- **WHEN** an app `tms.invoice` with column group `revenue` is added to the code catalog and the application restarts
- **THEN** `PLATFORM_ADMIN` has `tms.invoice` with view / write / delete `ORGANIZATION`, print, export, and `revenue` at `WRITE`

#### Scenario: App deprecated
- **WHEN** an app is removed from the code catalog and the application restarts
- **THEN** `PLATFORM_ADMIN` no longer has a row for that app

#### Scenario: Idempotent
- **WHEN** the sync runs twice with the same catalog
- **THEN** the role and its rows are identical after both runs

### Requirement: Built-in role code is reserved
Startup SHALL fail when a non-built-in SYSTEM role with code `PLATFORM_ADMIN` exists.

#### Scenario: Code taken by a manual role
- **WHEN** a non-built-in SYSTEM role `PLATFORM_ADMIN` exists at startup
- **THEN** startup fails with a message naming the conflicting role

### Requirement: Platform admin access through the built-in role
For an account whose token carries `tms-platform-admin`, effective access SHALL be the normal-engine merge of the built-in role (source type `BUILTIN`) and the account's ordinary sources, with status `OK` even without membership, department or working company. Binding SHALL write no database row, and the access cache key SHALL include the platform admin flag. Other accounts SHALL be unaffected.

#### Scenario: Admin without membership
- **WHEN** a platform admin without a `core_company_user` row at company BEE loads access at BEE
- **THEN** status is `OK`, every non-deprecated app allows VIEW, WRITE, DELETE, PRINT and EXPORT, and every column group is `WRITE`

#### Scenario: No working company
- **WHEN** a platform admin loads access with no company
- **THEN** status is `OK` with full access

#### Scenario: Explain shows the source
- **WHEN** `explainAccess` runs for a platform admin
- **THEN** each app lists source `BUILTIN` with role `PLATFORM_ADMIN`

#### Scenario: Ordinary user unchanged
- **WHEN** an INTERNAL account without the token role and without a department loads access
- **THEN** status is `UNPLACED` as before

#### Scenario: No binding row
- **WHEN** a platform admin loads access
- **THEN** no row is added to `security_account_role`, `core_department_role` or `core_company_user`

### Requirement: No platform admin bypass in permission checks
`RpcDispatcher`, the anti-escalation check and the frontend `AccessStore` (`can`, `isUnplaced`) SHALL decide only from effective access, never from the platform admin flag. The flag SHALL remain only for: acting outside the actor's company tree, entering any ACTIVE company without membership, editing non-built-in SYSTEM roles, and display. This replaces the "Platform admin bypass" scenario of change `rbac`.

#### Scenario: Allowed through access
- **WHEN** a platform admin calls a method `app = "tms.trip", op = DELETE`
- **THEN** the call proceeds because effective access allows it

#### Scenario: Flag alone grants nothing
- **WHEN** a request context has the platform admin flag but empty effective access and calls a method declaring `app`
- **THEN** the response is `PERMISSION_DENIED`

#### Scenario: Frontend uses access only
- **WHEN** `AccessStore` holds `platformAdmin = true` and no apps
- **THEN** `can('tms.trip')` is false

### Requirement: Built-in role is locked
Saving, deleting, changing the status of, copying from, or assigning the built-in role SHALL fail with `ROLE_BUILTIN_READONLY` (assignment MAY keep failing with `ROLE_SYSTEM_NOT_ASSIGNABLE`), for every actor including platform admins. Search and detail SHALL return it, marked built-in; `whereUsed` SHALL return no usage. The role editor SHALL show it read-only without copy, delete or status actions.

#### Scenario: Edit rejected
- **WHEN** a platform admin saves `PLATFORM_ADMIN` with fewer apps
- **THEN** it fails with `ROLE_BUILTIN_READONLY`

#### Scenario: Copy rejected
- **WHEN** a company admin copies `PLATFORM_ADMIN` to BEE
- **THEN** it fails with `ROLE_BUILTIN_READONLY`

#### Scenario: Visible read-only
- **WHEN** the SYSTEM tab of the role page loads
- **THEN** `PLATFORM_ADMIN` is listed with a built-in mark and opens read-only
