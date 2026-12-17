## 1. Setup
- [x] 1.1 Dev approval to code in the product repo (RED gate) — "gỡ hold rbac" 2026-12-10
- [x] 1.2 Prereqs: `company-hierarchy` (in develop), ui TODO "Gọi backend qua `PageContext`", `entity-base` (BIGINT ids) — all on `ai/entity-base`. Branch `ai/rbac` from `ai/entity-base` in `/c/OF1/of1-tms-platform/of1-tms/` (dev 2026-12-10)

## 2. Database
- [x] 2.1 `<ts>-security-rbac-v4.yaml`: create `core_department`, `core_department_role`, `security_app`, `security_field_group`, `security_role_app`, `security_role_field_group`, `security_account_app_override`; drop `core_account_company` + create `core_company_user` (PersistableEntity, `department_id`, `is_default`, unique `(account_id, company_id)`, partial unique default); drop + recreate `security_role`, `security_account_role` (PersistableEntity, BIGINT ids); drop `security_role_permission`, `security_permission`, `security_module`; CHECKs, FKs, unique indexes per design; register in master changelog
- [x] 2.2 Replace `CoreAccountCompany*` with `CoreCompanyUser` (PersistableEntity), fix every reference; new entities on `PersistableEntity` / `CompanyEntity` (ids `Long`) + repositories

## 3. Backend (TDD)
- [x] 3.1 RED `DataScopeTest` + `RoleRulesTest` (pure): rank order, INTERNAL / EXTERNAL ladders, `delete ≤ write ≤ view`, delete ⇒ write, field level WRITE needs write, category match, role tier usable at (company, department), escalation per attribute
- [x] 3.2 RED `AccessMergerTest` (pure): MAX per attribute, flags OR, field level MAX, override adds only, order still valid after merge
- [x] 3.3 RED `AppCatalogSyncIT`: upsert app + field groups, deprecate, restore, unknown `@RpcMethod.app` fails startup
- [x] 3.4 RED `DepartmentServiceIT`: create tree, depth > 3 rejected, parent other company rejected, code duplicate, manager must be company user, deactivate in use rejected, role list add / remove (SYSTEM rejected, other department's role rejected)
- [x] 3.5 RED `CompanyUserServiceIT`: add account, assign department (same company only), different departments in different companies, unplaced filter, EXTERNAL without department, one `is_default` per account
- [x] 3.6 RED `AccessLoaderIT`: department roles live, not inherited down tree, personal role direct / `include_children` / no flag, expired personal role ignored, inactive role, deprecated app, override active / expired / revoked, INTERNAL unplaced → `UNPLACED`, EXTERNAL personal only, cache evicted on each write (R7)
- [x] 3.7 RED `SecurityRoleServiceIT`: platform admin edits SYSTEM, company admin read-only, copy SYSTEM → company, copy company → department, `compareWithSource`, code duplicate per owner, scope order errors, category errors, role in use, where used + affected counts
- [x] 3.8 RED `AccountRoleServiceIT` + `OverrideServiceIT`: reason required with expiry, not a company user, escalation denied, last admin, expiry job deletes + evicts
- [x] 3.9 RED `RpcDispatcherAccessTest`: VIEW / WRITE / DELETE / PRINT / EXPORT denied and allowed, platform admin bypass, no company, no `app` declared unchanged; extend `CompanyResolverTest`: new table, no header → `is_default` → oldest ACTIVE → null, company INACTIVE (header or default) → `COMPANY_INACTIVE` 403
- [x] 3.10 GREEN `security/app/*` (`AppDefinition`, `CoreApps`, `AppCatalogSync`), `DataScope`, `FieldLevel`, `AppOp`
- [x] 3.11 GREEN `security/access/*` (`AccessLoader` replaces `PermissionLoader`, `AccessMerger`, `EffectiveAccess`), `ClientContext` exposes `EffectiveAccess`
- [x] 3.12 GREEN `@RpcMethod.app()` + `op()`, `RpcDispatcher` check
- [x] 3.13 GREEN services `DepartmentService`, `CompanyUserService`, `SecurityRoleService`, `AccountRoleService`, `OverrideService`, `AccessService` (`getMyAccess`, `explainAccess`) with `@RpcMethod(app = "core.*", op = ...)`; expiry job; cache eviction

## 4. Frontend (TDD, `webui/tms/src/settings/security/`)
- [x] 4.1 RED vitest `accessRules` (pure): matrix lowers write / delete when view drops, delete needs write, EXTERNAL scope list, field level WRITE disabled without write, compare-with-source diff display
- [x] 4.2 RED vitest `AppRegistry` filter: app hidden without view, visible when undeclared, direct open → no-permission page, unplaced → "chưa phân vị trí" message
- [x] 4.3 GREEN `accessRules.ts` (lists follow `LocationList`: `{ service, searchMethod }`; other calls via `pageContext.createHttpBackendCall(...).withSuccessData(...).call()`, promises via `pageContext.getBackend()` — no backend wrapper), `DepartmentPage.tsx` (tree + tab Role + tab Quyền theo phòng ban), `CompanyUserPage.tsx` (department, personal roles with expiry, unplaced filter), `RolePage.tsx` + `RoleEditor.tsx` (tabs SYSTEM / Công ty / Phòng, matrix, copy, compare, where used), `OverridePage.tsx`, `EffectiveAccessPanel.tsx`
- [x] 4.4 `app?` on `AppConfig` / `AppChild`, host sidebar / AppTile / breadcrumb filter from `getMyAccess`, no-permission + unplaced pages; register settings children in `Init.tsx`; `pnpm test` green; no new `tsc` errors

## 5. Review
- [x] 5.1 `./gradlew :core:test` + `pnpm test` green; `/code-review`; fix CRITICAL / HIGH
- [ ] 5.2 Run locally: platform admin creates SYSTEM `DISPATCHER` → company admin copies to BEE → creates department `VH` + team `DX1` at `BEE-HPH`, adds roles → assigns users → user sees only allowed apps / buttons; unplaced user sees message; temporary personal role expires; escalation rejected
- [x] 5.3 Update brainstorm Summary + `overview.md`; commit + push `ai/rbac` (no merge)

## Notes (2026-12-10)
- Review 2026-12-10: 13 important findings fixed in 2a6b9ec (tests per finding).
- Branch `ai/rbac` from `ai/entity-base`: 99a4ea5 schema + rules + loader · c4153b2 catalog + RPC check + services · 44c1fd6 JSON fix + listApps · 71ff3fe UI · 89c684f Unit toolbar (cherry-picked from develop, see Summary).
- Extra vs plan: `core_account.category`; `AccessService.listApps`; error codes `MEMBER_DUPLICATED`, `ROLE_APP_INVALID`, `COMPANY_INACTIVE`; actor acts on its working company + subtree (non platform admin); test pools capped in `build.gradle`.
- Existing settings / fleet RPCs and menus are NOT tagged with `app` yet (would lock everyone out until roles exist) — tag them when roles are rolled out.
