> Work packages / agents: see `designs/of1-tmsv2/partner.md` §6.1–6.2. WP0 → (WP1 ‖ WP2 ‖ WP3 ‖ WP4) → WP5; (WP7 ‖ WP8) → review; WP6 after `rbac`.

## 1. Setup
- [x] [WP0] 1.1 Branch `ai/partner` from `ai/entity-base` in `/c/OF1/of1-tms-platform/of1-tms/` (worktree if the tree is dirty)

## 2. Database
- [x] [WP0] 2.1 `<ts>-core-partner-tables.yaml`: `core_partner` (+ FK geo, self FK `parent_partner_id`, idx `ref_legacy_id`), `core_partner_customer`, `core_partner_subcontractor`, `core_partner_carrier`, `core_partner_agent` (`partner_id` UNIQUE FK cascade), `core_partner_contact` (`account_id` FK → `core_account`), `core_partner_location` (FK `core_location`), `core_partner_owner`, `core_partner_bill_to` (2 FK → `core_partner`), `core_partner_location` (+ `branch_name`, `short_address`), `core_partner_code_seq`, `core_external_system` (`owner_partner_id` FK nullable), `core_partner_ext_ref` (FK partner + system), `tms_fleet` (FK `subcontractor_partner_id`, CHECK ownership), `ALTER tms_fleet_vehicle ADD fleet_id` (nullable FK — coordinate with nclam)
- [x] [WP0] 2.2 Same changeset, `sql` blocks: unique `(company_id, UPPER(code))`, partial unique tax code, partial unique SCAC, partial unique AWB prefix, unique `(partner_id, location_id, usage)`, unique `(partner_id, account_id, role)`, unique `(customer_partner_id, bill_to_partner_id)`, unique `(partner_id, account_id)` on contact, unique `(external_system_id, external_code)`, unique `(partner_id, external_system_id)`, unique `(company_id, UPPER(code))` on external system

## 3. Backend core (TDD)
- [x] [WP1] 3.1 RED `PartnerTaxCodeTest` (pure): normalise + VN format (10 / 10-3 digits; individual exempt); `CarrierCodeTest`: SCAC 2–4 letters, AWB prefix 3 digits
- [x] [WP1] 3.2 RED `CorePartnerServiceIT`: auto code `P000001`; duplicate code (case-insensitive); duplicate tax code same company / allowed other company; company isolation; addRole keeps one record + flags (4 roles); removeRole clears flag; last role → `PARTNER_ROLE_REQUIRED`; duplicate SCAC / AWB prefix; getById returns only held roles; two primary contacts rejected; removed child deleted; shared `core_location`; search via `SqlQueryParams` by role / tax code / archived excluded; getByTaxCode trims
- [x] [WP1] 3.2b RED tree-sharing IT (company tree P → X, Y; unrelated B): parent partner visible in X; X's partner not visible in Y; B isolated; duplicate tax code / code along lineage rejected, allowed in B. Helper `CompanyLineage` (ancestors + descendants via `parent_path`; fallback = own company if `company-hierarchy` is absent)
- [x] [WP2] 3.2c RED external codes IT: `getByExternalCode`; duplicate code in a system (`PARTNER_EXTERNAL_CODE_DUPLICATED`); two codes for one system (`PARTNER_EXTERNAL_SYSTEM_DUPLICATED`); catalog inherited by subsidiary; duplicate system code in lineage (`EXTERNAL_SYSTEM_CODE_DUPLICATED`)
- [x] [WP2] 3.3b RED invoice address IT: customer billed itself ⇒ `short_address` of its location on the order (import = delivery, export = pickup, first with value); bill-to another partner ⇒ that partner's header address; no location value ⇒ header; snapshot keeps `branch_name`
- [x] [WP2] 3.3 RED bill-to IT: default first; non-customer rejected (`PARTNER_BILL_TO_NOT_CUSTOMER`); none ⇒ customer itself; removeRole CUSTOMER blocked (`PARTNER_IS_BILL_TO`)
- [x] [WP3] 3.4 RED `CoreFleetServiceIT`: EXTERNAL needs subcontractor; INTERNAL without partner; search by subcontractorPartnerId; duplicate code; removeRole SUBCONTRACTOR blocked by active fleet
- [x] [WP0] 3.5 GREEN entities + `PartnerRole` enum (`CUSTOMER/SUBCONTRACTOR/CARRIER/AGENT`; no `@OneToMany` on `CorePartner`)
- [x] [WP0] 3.6 GREEN repositories (`findByPartnerId`, `deleteByPartnerIdAndIdNotIn`, bulk `updateStorageState`, counter `SELECT … FOR UPDATE`)
- [x] [WP1] 3.7 GREEN `sql/partner/PartnerSearchSql.groovy` (`SqlQueryParams`)
- [x] [WP1] 3.8 GREEN `CorePartnerService` RPC: `search`, `getById`, `getByTaxCode`, `getByExternalCode`, `resolveInvoiceAddress(customerId, billToId, locationIds)`, `save`, `addRole`, `removeRole`, `getBillTos`, `changeStorageState`; visibility + uniqueness through `CompanyLineage`
- [x] [WP2] 3.8b GREEN `CoreExternalSystemService`: `search` (own + ancestors), `save`, `changeStorageState`
- [x] [WP3] 3.9 GREEN `TmsFleet` entity/repo + `CoreFleetService`; `fleet_id` mapping on the vehicle entity

## 4. Portal access (after change `rbac` provides `user_type` + external roles)
- [ ] [WP6] 4.1 RED IT: grant on enabled customer / subcontractor; refused for carrier or `portal_enabled = false` (`PARTNER_PORTAL_NOT_ALLOWED`); same account across two partners; internal role on PARTNER account rejected (`ACCOUNT_USER_TYPE_MISMATCH`); revoke last access locks account; portal search scoped to own partners; role at P with children ⇒ X selectable; role only at X ⇒ P not selectable
- [ ] [WP6] 4.2 GREEN `grantPortalAccess` / `revokePortalAccess` (Keycloak user + `core_account`), external roles `CUSTOMER_ADMIN/USER`, `SUBCONTRACTOR_ADMIN/USER`, partner-scope filter helper

## 5. Frontend (TDD, `webui/tms/src/partner/`, legacy `DbEntityList`)
- [x] [WP4] 5.1 RED vitest: `PartnerListPlugin` (role filter → `SqlQueryParams`), `BBRefPartner` passes `roles`, editor form mapping (role toggles, bill-to list, branch name and short address on location rows, external codes, portal action), external-system list, 4 menu entries
- [x] [WP4] 5.2 GREEN `partnerBackend.ts` (`pageContext.createHttpBackendCall`), `PartnerListPlugin.ts`, `PartnerList.tsx`, `PartnerEditor.tsx`, `BBRefPartner.tsx`
- [x] [WP4] 5.3 Menu: Danh mục › Đối tác + shortcuts Khách hàng / Thầu phụ / Carrier / Agent; no new `tsc` errors

## 6. Review
- [x] [WP5] 6.1 `/code-review` + `./gradlew :core:test` + `pnpm test`; fix CRITICAL/HIGH
- [ ] [WP5] 6.2 Update brainstorm Summary + `overview.md` row

## 7. Review fixes + D18 bill-to per company (dev 2026-12-11; WP7 ‖ WP8 → review, design §6.2)
- [x] [WP7] 7.1 Changeset `20261211100000-partner-bill-to-company.sql`: drop `core_partner_bill_to_uq_pair`; unique `(customer_partner_id, bill_to_partner_id, company_id)`; partial unique `(customer_partner_id, company_id) WHERE is_default`
- [x] [WP7] 7.2 RED → GREEN D18 IT: subsidiary link private; nearest default wins; ancestor links read-only; target visible from creating company; `company_id` from current company (`AuditEntityListener`, not the customer's company); `getItems` returns `companyId` + `inherited`; invoice resolution uses nearest default
- [x] [WP7] 7.3 RED → GREEN M1: concurrent same tax code P ‖ X ⇒ one `PARTNER_TAX_CODE_DUPLICATED` (two threads, real DB); advisory lock keyed by lineage root for tax code / code / SCAC / AWB prefix / external-system code; map `DataIntegrityViolationException`
- [x] [WP7] 7.4 RED → GREEN M1: code counter keyed by lineage root (P ⇒ `P000001`, X ⇒ `P000002`)
- [x] [WP7] 7.5 RED → GREEN M2: `FOR SHARE` on the bill-to target and on the fleet subcontractor before the role check; concurrency IT
- [x] [WP7] 7.6 RED → GREEN L1: removing CUSTOMER deletes the partner's own bill-to links in every company
- [x] [WP7] 7.7 RED → GREEN L3: `getById` returns `parentPartnerLabel`, `countryLabel`, `provinceLabel`, `wardLabel`; update `docs/partner-contracts.md`
- [x] [WP8] 7.8 RED → GREEN vitest: bill-to tab shows inherited links read-only with company label; editor uses labels from `getById`
- [x] [WP8] 7.9 RED → GREEN vitest: external-system picker searches by the partner's owner company (L2)
- [x] [Review] 7.10 Merge WP7 → WP8 into `ai/partner`, run all tests, independent review, fix CRITICAL/HIGH

## 8. Rules round + rev 2.1 (dev 2026-12-15; WP0 → WP-A ‖ WP-B ‖ WP-C → review, design §6.3)
- [x] [WP0] 8.1 Merge develop; changeset `20261215160000-partner-self-and-vehicle-owner.sql`; entities; `CoreApps.PARTNER` / `EXTERNAL_SYSTEM` + webui `APPS`; error codes `PARTNER_SELF_READONLY`, `PARTNER_HAS_VEHICLES`, `VEHICLE_OWNER_NOT_SUBCONTRACTOR`; remove the fleet layer
- [x] [WP-A] 8.2 RED → GREEN: partner / external-system RPCs pass `validateRpcMethods` + `validateRpcSignatures`; no ThreadLocal; `CompanyLineage` SELECTs in Groovy
- [x] [WP-A] 8.3 RED → GREEN: self partner created with a company; archive / remove SUBCONTRACTOR / change code / add other role ⇒ `PARTNER_SELF_READONLY`; hidden from customer / bill-to / carrier search, first in subcontractor search; subcontractor fleet fields saved
- [x] [WP-B] 8.4 RED → GREEN: vehicle / driver owner defaults to self partner; non-subcontractor / invisible / archived owner ⇒ `VEHICLE_OWNER_NOT_SUBCONTRACTOR`; search owner columns + filter; `PARTNER_HAS_VEHICLES` guard
- [x] [WP-C] 8.5 RED → GREEN vitest: partner screens follow the FE rules (guards green), error messages for every partner code, self-partner badge + locks, subcontractor fleet fields, vehicle / driver owner column + BBRef
- [x] [Review] 8.6 Merge A → B → C, full suite (core, tms, vitest, tsc), independent review, fix CRITICAL / HIGH, push `origin/ai/partner`
- [x] [Review] 8.7 Review fixes: H1 self code `SELF-<companyId>` + changeset `20261215180000` + `PARTNER_CODE_RESERVED`; H2 archive locks partners FOR UPDATE before guards; M1 only the working company's self partner is "own"; M2 existing owner cannot be cleared; M3 owner picker via `searchOwnerPartners` on fleet apps; M4 `coordinatorName`; L5 badge from picked row
