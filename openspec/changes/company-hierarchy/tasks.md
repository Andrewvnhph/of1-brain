## 1. Setup
- [x] 1.1 Branch `ai/company-hierarchy` from `develop` in `/c/OF1/forgejo/of1-tms-platform/of1-tms/` (worktree if the tree is dirty; current checkout is `ai/vgrid-sync`)

## 2. Database
- [x] 2.1 `<ts>-core-company-hierarchy.yaml`: widen `code` to VARCHAR(255); add nullable `local_code`, `type`, `parent_id`, `root_id`, `parent_path`, `full_name`, `tax_code`, `address`, `country_id`, `province_id`, `ward_id`, `phone`, `email`, `website` on `tms.core_company`
- [x] 2.2 Same changeset: backfill existing rows (`local_code=code`, `type='COMPANY'`, `root_id=id`, `parent_path='/'||id||'/'`, `full_name=name`), then NOT NULL + defaults
- [x] 2.3 Same changeset, `sql` blocks: FK `parent_id → core_company(id)`, FK `country_id` / `province_id` / `ward_id` → `core_country` / `core_province` / `core_ward`, idx `province_id`, CHECK type values, CHECK ORGANIZATION has no parent, CHECK BRANCH has parent, partial unique `tax_code`, idx `parent_id`, `root_id`, `parent_path text_pattern_ops`; register in `db.changelog-master.yaml`

## 3. Backend (TDD)
- [x] 3.1 RED `CompanyTaxCodeTest` (pure): normalise; 10 / 10-3 digits; branch prefix vs parent; null allowed
- [x] 3.1b RED `CompanyContactTest` (pure): trim; email lower-case + format
- [x] 3.2 RED `CompanyHierarchyRulesTest` (pure): type matrix (all 3×4 parent cases incl. none; COMPANY under COMPANY rejected), type immutable, `localCode` normalise/format, full-code builder
- [x] 3.3 RED `CoreCompanyServiceIT`: three-level code `BEE-HPH-HN`; same local code under different parents; duplicate full code; client `code` ignored; move + localCode change recompute descendant codes (collision → rollback); legacy code with `-` re-saved unchanged; default type; branch under company ok; branch under branch / under org / without parent rejected; org with parent rejected; company under company rejected + standalone company; computed `rootId`/`parentPath`/`fullName` (client values ignored); move subtree recomputes descendants; rename propagates `fullName`; type change rejected `COMPANY_TYPE_IMMUTABLE`; duplicate tax code; branch tax code prefix; deactivate with active child rejected / leaf ok; create under inactive parent rejected; search by type+rootId; `getTree` order; invalid email; ward/province mismatch; branch keeps own address
- [x] 3.4 RED extend `CompanyResolverTest`: migrated standalone company still resolves for internal header + partner org
- [x] 3.5 GREEN `company/CompanyType` enum; `CoreCompany` new fields (`@Column` snake_case); `CoreCompanyRepository` (`findByParentPathStartingWith`, `existsByParentIdAndStatus`, `existsByTaxCodeAndIdNot`, lock query `FOR UPDATE`)
- [x] 3.6 GREEN `company/CompanyTaxCode`, `company/CompanyHierarchyRules`, `company/CompanyContact` (geo check via existing geo repositories)
- [x] 3.7 GREEN `company/CompanySearchRequest` + `sql/company/CompanySearchSql.groovy` (incl. `childCount`)
- [x] 3.8 GREEN `company/CoreCompanyService` (`@Service("CoreCompanyService")`, all `@RpcMethod(access = INTERNAL)`): `getById`, `search`, `getTree`, `save`, `move`, `changeStatus`

## 4. Frontend (TDD, `webui/tms/src/settings/company/`, pattern `settings/unit`)
- [x] 4.1 RED vitest `companyForm`: localCode upper-case + full-code preview; province options reset when country changes, ward when province changes
- [x] 4.2 RED vitest `companyEditorRules` (pure): list toolbar = {+ Tổ chức, + Công ty}; ORGANIZATION → children tree + {+ Công ty, + Chi nhánh}, + Chi nhánh enabled only when selected row is COMPANY with id; COMPANY → branch list + {+ Chi nhánh} only; BRANCH → no children, no create; any node without id → children + create disabled; parent of new child fixed
- [x] 4.3 RED vitest `CompanyListPlugin` (filters → `search` params, rows keep `parentId` for tree) + `registerCompanySetting` (child `company` in settings app)
- [x] 4.4 GREEN `companyBackend.ts`, `companyForm.ts`, `companyEditorRules.ts`, `CompanyListPlugin.ts`, `CompanyTreeList.tsx` (`TreeDisplayModelPlugin`), `CompanyCommonForm.tsx` (Thông tin chung · Địa chỉ & liên hệ, geo selects via `CoreGeoService`), `OrganizationEditor.tsx` + `CompanyChildTree.tsx`, `CompanyEditor.tsx` + `BranchList.tsx`, `BranchEditor.tsx`, `CompanyPage.tsx`
- [x] 4.5 `COMPANY_SETTING_CHILD` in `Init.tsx`; `pnpm test` green; no new `tsc` errors; only `bs.*` / `entity.*` / `grid.*` wrappers

## 5. Review
- [x] 5.1 `./gradlew :core:test` + `pnpm test` green; `/code-review`; fix CRITICAL/HIGH
- [ ] 5.2 Verify migration on local DB with existing companies (login partner + internal still works)
- [ ] 5.3 Run UI locally (Tổ chức BEE → + Công ty HPH → chọn HPH → + Chi nhánh HN; mở Công ty HPH → + Chi nhánh; Chi nhánh chỉ sửa; deactivate guard)
- [ ] 5.4 Update brainstorm Summary + `overview.md` row; commit + push `ai/company-hierarchy` (no merge)
