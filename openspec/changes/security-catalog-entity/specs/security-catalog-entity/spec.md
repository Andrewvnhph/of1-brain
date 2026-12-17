## ADDED Requirements

### Requirement: Catalog and grant tables are persistable entities
`security_app`, `security_field_group`, `security_role_app`, `security_role_field_group` and `core_department_role` SHALL have a BIGINT identity id, `version`, `storage_state`, `created_by`, `created_by_account_id`, `created_time`, `modified_by`, `modified_time`, and SHALL keep their natural keys unique (`security_app.code`; `(app_id, code)`; `(role_id, app_id)`; `(role_id, field_group_id)`; `(department_id, role_id)`). References to an app SHALL use its numeric id.

#### Scenario: Grant audited
- **WHEN** an admin adds role R to department D
- **THEN** the `core_department_role` row records the admin as `created_by` and the time as `created_time`

#### Scenario: Duplicate grant rejected by the key
- **WHEN** the same role is added twice to the same department
- **THEN** only one row exists

### Requirement: App codes stay the public identifier
RPCs and `@RpcMethod(app = …)` SHALL keep using app codes (e.g. `core.role`); role app rows, overrides, effective access and the catalog list SHALL expose `appId` as the code.

#### Scenario: Role saved by code
- **WHEN** a role is saved with an app row `appId = "core.role"`
- **THEN** it is stored against the `security_app` row whose `code` is `core.role` and read back with `appId = "core.role"`

### Requirement: Existing data converted
The migration SHALL keep existing apps, field groups, role app rows, role field-group levels, department roles and overrides.

#### Scenario: Role kept after migration
- **WHEN** role "A" had `tms.trip` view BRANCH before the migration
- **THEN** after it, role "A" still has `tms.trip` view BRANCH
