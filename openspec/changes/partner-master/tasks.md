## 1. Setup
- [ ] 1.1 Branch `ai/partner` from `develop` in `/c/OF1/forgejo/of1-tms-platform/of1-tms/` (worktree if the tree is dirty)

## 2. Database
- [ ] 2.1 `<ts>-core-partner-tables.yaml`: `core_partner` (+ FK geo, self FK `parent_partner_id`, idx `ref_legacy_id`), `core_partner_customer`, `core_partner_subcontractor`, `core_partner_carrier` (`partner_id` UNIQUE FK cascade), `core_partner_contact`, `core_partner_location` (FK `core_location`), `core_partner_bank_account`, `core_partner_owner`, `core_partner_code_seq`, `tms_fleet` (FK `subcontractor_partner_id`, CHECK ownership)
- [ ] 2.2 Same changeset, `sql` blocks: unique `(company_id, UPPER(code))`, partial unique tax code, partial unique SCAC, unique `(partner_id, location_id, usage)`, unique `(partner_id, account_id, role)`

## 3. Backend (TDD)
- [ ] 3.1 RED `PartnerTaxCodeTest` (pure): normalise + VN format (10 / 10-3 digits; individual exempt)
- [ ] 3.2 RED `CorePartnerServiceIT`: auto code `P000001`; duplicate code (case-insensitive); duplicate tax code same company / allowed other company; company isolation on search + getById; addRole keeps one record + flags; removeRole clears flag; last role on active partner → `PARTNER_ROLE_REQUIRED`; duplicate SCAC; getById returns only held roles; two primary contacts rejected; removed child deleted; shared `core_location` link; search by role / tax code / archived excluded; getByTaxCode trims; removeRole SUBCONTRACTOR blocked by active fleet
- [ ] 3.2b RED `CoreFleetServiceIT`: EXTERNAL needs subcontractor partner; INTERNAL without partner; search by subcontractorPartnerId; duplicate code
- [ ] 3.3 GREEN entities + `PartnerRole` enum (no `@OneToMany` on `CorePartner`; children map `partnerId`)
- [ ] 3.4 GREEN repositories (child `findByPartnerId` / `deleteByPartnerIdAndIdNotIn`, incl. bulk `updateStorageState`, counter `SELECT … FOR UPDATE`)
- [ ] 3.5 GREEN `PartnerSearchRequest`, `sql/partner/PartnerSearchSql.groovy`
- [ ] 3.6 GREEN `CorePartnerService` RPC: `search`, `getById`, `getByTaxCode`, `save`, `addRole`, `removeRole`, `changeStorageState`
- [ ] 3.7 GREEN `TmsFleet` entity/repo + `CoreFleetService`

## 4. Frontend (TDD, `webui/tms/src/partner/`, legacy `DbEntityList`)
- [ ] 4.1 RED vitest: `PartnerListPlugin` (role filter → request), `BBRefPartner` plugin passes `roles`, editor form mapping (role toggles), menu entries
- [ ] 4.2 GREEN `partnerBackend.ts`, `PartnerListPlugin.ts`, `PartnerList.tsx`, `PartnerEditor.tsx`, `BBRefPartner.tsx`
- [ ] 4.3 Menu: Danh mục › Đối tác + shortcuts Khách hàng / Thầu phụ / Carrier in `Init.tsx`; no new `tsc` errors

## 5. Review
- [ ] 5.1 `/code-review` + `./gradlew :core:test` + `pnpm test`; fix CRITICAL/HIGH
- [ ] 5.2 Update brainstorm Summary + `overview.md` row
