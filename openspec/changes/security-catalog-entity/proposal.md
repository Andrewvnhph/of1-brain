# Proposal: security-catalog-entity

## Why
The dev rule says every entity extends `PersistableEntity` (BIGINT id, version, audit). Five RBAC tables do not: `security_app` (string key), `security_field_group`, `security_role_app`, `security_role_field_group`, `core_department_role` (composite keys, no audit). Permission rows and assignments without audit cannot tell who granted what, and string keys break the convention.

## What changes
- The five tables become `PersistableEntity` tables with JPA entities: BIGINT id, version, storage state, audit columns, unique natural keys (`security_app.code`, `(app_id, code)`, `(role_id, app_id)`, `(role_id, field_group_id)`, `(department_id, role_id)`).
- Foreign keys use numeric ids (`security_account_app_override.app_id` becomes BIGINT); APIs keep app codes (`appId = "core.role"`).
- One changeset converts the data (existing roles and grants kept).

## Impact
- Backend: AppCatalogSync, AccessLoader, SecurityRoleService, DepartmentService, OverrideService, AccessService, search SQL, test fixtures. Frontend unchanged.
- Design: `designs/of1-tmsv2/security-catalog-entity.md`.
