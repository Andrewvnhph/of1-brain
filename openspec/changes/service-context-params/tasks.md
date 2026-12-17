## 1. WP0 — foundation (AI)
- [x] 1.1 [WP0] RED: dispatcher injects ClientContext / ICompany by type; COMPANY_REQUIRED; body cannot override; startup check of parameter order; CompanyContextLoader loads department
- [x] 1.2 [WP0] ICompany, CompanyContext, CompanyContextLoader, ClientContext.company, ClientContextFilter, RpcDispatcher, startup validator
- [x] 1.3 [WP0] Test support: RbacITSupport / TestCompanyContext set the company; helpers client() / company(); rule `rules/backend.md`

## 2. WP1 — security admin services (agent 1)
- [x] 2.1 [WP1] SecurityRoleService, DepartmentService, CompanyUserService, OverrideService, AccessService: signatures + SELECT → `sql/security/admin/*.groovy`; ITs updated

## 3. WP2 — security infrastructure SQL (agent 2)
- [x] 3.1 [WP2] AccessLoader, RbacGuard, AppCatalogSync, RoleRules: SELECT → `sql/security/access/*.groovy`; ITs green

## 4. WP3 — other core services (agent 3)
- [x] 4.1 [WP3] Account, Company, Geo, Location, Unit, UIGridFavorite, Ping: signatures; ITs updated

## 5. WP4 — module tms (agent 4)
- [x] 5.1 [WP4] fleet GPS / Transporter / Vehicle, demo: signatures; ITs updated

## 6. WP5 — integration + review
- [x] 6.1 [WP5] Merge WP1–4; all backend tests (core, tms), startup check on real classes, boot app
- [x] 6.2 [WP5] Independent review; fix CRITICAL / HIGH

## 7. Follow-up — one Groovy SQL call pattern (dev 2026-12-14)
- [x] 7.1 [WP6] security infra (AccessLoader, RbacGuard, RoleRules, AppCatalogSync, CompanyContextLoader) → queryForListCamel + SqlQueryParams + *_SQL
- [x] 7.2 [WP7] admin services + other core + tms → same pattern
- [x] 7.3 Guard test: no SqlQueryManager.query / queryForList outside SqlQueryManager; full tests; review
