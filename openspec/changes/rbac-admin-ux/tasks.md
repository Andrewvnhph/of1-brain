## 1. WP0 — backend + contract (AI)
- [x] 1.1 [WP0] RED `DepartmentServiceIT`: `departmentAccessDetail` — two roles merged with sources; inactive role ignored; out-of-scope company denied
- [x] 1.2 [WP0] `DepartmentService.departmentAccessDetail` (+ helper `SecurityRoleService`), type `DepartmentAccessRow` in `securityApi.ts`

## 2. WP1 — Role + Department UI (agent 1)
- [x] 2.1 [WP1] RED tests: Role tabs (company default, system only platform admin, no department tab)
- [x] 2.2 [WP1] RolePage D1
- [x] 2.3 [WP1] RED tests: department Role tab — pick many company roles, new department role auto-added, customise, edit, kind column
- [x] 2.4 [WP1] DepartmentPage D2 + D3 (access with source roles)

## 3. WP2 — Company user UI (agent 2)
- [x] 3.1 [WP2] RED tests: Nâng cao collapsed / auto-open / external stays open; overrides listed; override editor preset + locked
- [x] 3.2 [WP2] CompanyUserPage D4 + OverrideEditor `accountId` prop

## 4. WP3 — integration + review
- [x] 4.1 [WP3] Merge WP1, WP2; vitest tms + ui, tsc baseline, core security IT
- [x] 4.2 [WP3] Independent review; fix CRITICAL / HIGH
- [x] 4.3 [WP3] `docs/rbac-guide.md` updated
