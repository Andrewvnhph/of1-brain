## 1. Setup
- [ ] 1.1 Branch `ai/rbac` from `ai/company-hierarchy` (needs `parent_path`) in `/c/OF1/forgejo/of1-tms-platform/of1-tms/` (worktree if the tree is dirty)

## 2. Database
- [ ] 2.1 `<ts>-security-rbac.yaml`: new columns on `security_permission`, `security_role`, `security_account_role` (see design); backfill `security_role.code = id`; CHECKs, unique `(COALESCE(company_id,''), code)`, FK `company_id`, `source_role_id`, idx `security_account_role.company_id`; register in master changelog

## 3. Backend (TDD)
- [ ] 3.1 RED `RoleRulesTest` (pure): assignable filter, audience compatibility, scope (owner node vs target path), escalation subset, last-admin check
- [ ] 3.2 RED `PermissionCatalogSyncIT`: upsert (incl. `kind`, `screen_id`), deprecate, restore, unknown `@RpcMethod.permission` fails
- [ ] 3.3 RED `PermissionLoaderIT`: direct, inherited via `include_children`, no inheritance without flag, inactive role, deprecated permission, `grant_all_assignable`; merge: 2 roles same company = union, direct + inherited union, same role via 2 paths counted once, narrow role never removes permissions
- [ ] 3.4 RED extend `CompanyResolverTest`: access branch through inherited assignment; denied without it
- [ ] 3.5 RED `RpcDispatcherPermissionTest`: denied, allowed, platform admin bypass, no company, no permission declared
- [ ] 3.6 RED `SecurityRoleServiceIT` + `SecurityMemberServiceIT`: platform admin creates/edits system role, grant-all only on system role, clone, diffWithSource, duplicate code, system read-only for company admin, role in use, scope invalid, audience mismatch, escalation (against merged set), last admin, cache evicted, `getEffectivePermissions` sources + access (admin or self)
- [ ] 3.7 GREEN `security/permission/*` (`PermissionDefinition`, `CorePermissions`, `PermissionCatalogSync`); declare existing `vehicle/planning/driver` permissions in code
- [ ] 3.8 GREEN entity/repository updates; `PermissionLoader` query with tree inheritance; `CompanyResolver` inherited membership
- [ ] 3.9 GREEN `RpcMethod.permission()` + `RpcDispatcher` check
- [ ] 3.10 GREEN `security/role/RoleRules`, `SecurityRoleService`, `SecurityMemberService` (`@RpcMethod(access = INTERNAL, permission = ...)`), cache eviction

## 4. Frontend (TDD, `webui/tms/src/settings/security/`)
- [ ] 4.0 RED vitest `AppRegistry` screen filter: hidden without permission, visible when undeclared, direct open → no-permission page
- [ ] 4.1 RED vitest `rbacRules` (pure): permission matrix grouping module → screen → actions, untick screen clears its actions, toggle, diff display, action visibility by permission
- [ ] 4.2 GREEN `securityBackend.ts`, `rbacRules.ts`, `RolePage.tsx` (tabs Hệ thống — editable for platform admin — / Công ty), `RoleEditor.tsx` (matrix + clone + diff), `MemberPage.tsx` + assign dialog (`include_children`) + tab "Quyền thực tế" (merged permissions with source roles)
- [ ] 4.3 `permission?` on `AppConfig`/`AppChild` + host sidebar / AppTile / breadcrumb filter + no-permission page; register settings children in `Init.tsx`; `pnpm test` green; no new `tsc` errors

## 5. Review
- [ ] 5.1 `./gradlew :core:test` + `pnpm test` green; `/code-review`; fix CRITICAL/HIGH
- [ ] 5.2 Run locally: platform admin creates system roles (one with grant-all) → assigns the grant-all role at BEE (include children) → company admin clones a system role → assigns at `BEE-HPH-HN` → user sees only allowed actions; escalation rejected
- [ ] 5.3 Update brainstorm Summary + `overview.md`; commit + push `ai/rbac` (no merge)
