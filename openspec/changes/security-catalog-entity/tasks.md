# Tasks: security-catalog-entity

## [WP0] Foundation + backend (1 agent: this session, worktree <scratchpad>/wt/security-catalog-entity)
- [x] 1.1 RED IT: schema columns + unique keys + audit on department role / role app write; data kept by the migration
- [x] 1.2 Changeset 20261214100000-security-catalog-entity.sql (copy → drop → create → reload)
- [x] 1.3 Entities + repositories (SecurityApp, SecurityFieldGroup, SecurityRoleApp, SecurityRoleFieldGroup, CoreDepartmentRole)
- [x] 1.4 AppCatalogSync (upsert by code, builtin role apps), AccessLoader, AccessService.listApps
- [x] 1.5 SecurityRoleService (rows via repository), DepartmentService (department roles via repository), OverrideService, search SQL
- [x] 1.6 Test fixtures (RbacFixture) + existing ITs green; frontend vitest / tsc unchanged

## [Review] independent agent
- [x] 2.1 /code-review + full backend tests; fix important
- [x] 2.2 Docs (Summary, overview); remove worktree after code + review
