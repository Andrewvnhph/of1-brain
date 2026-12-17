## Context

Full design (research with sources, decisions D1–D14, column tables, file boundaries): `designs/of1-tmsv2/partner.md` rev 2; ER diagram `designs/of1-tmsv2/partner-er-diagram.html`.
Target: `/c/OF1/of1-tms-platform/of1-tms/`, branch `ai/partner` from `ai/entity-base`. `module/core` follows the `CoreLocationService` / `CoreUnitService` pattern (`@Service("Core…Service")`, `@RpcMethod`, Groovy SQL, Liquibase `changes/`); search RPCs take `SqlQueryParams`. Entities extend `CompanyEntity` (BIGINT id, `company_id`). FE calls the backend through `pageContext.createHttpBackendCall()` / `AppGridBackend`.
Reference: legacy `of1-tms/module/tms/core/.../core/partner/` and `fleet/.../VehicleFleet`, `TMSVendorProfile`; existing tmsv2 `tms_fleet_vehicle`, `tms_fleet_transporter`, GPS config (nclam, `5e94cb2`).

## Goals / Non-Goals

**Goals:** one record per legal entity per company; roles customer / subcontractor / carrier / agent as 1-1 extensions; contacts, locations (via `core_location`), owners, bill-to partners; portal login for customer and subcontractor contacts; duplicate protection on code / tax code / SCAC / AWB prefix; search + picker by role; admin UI; subcontractor fleets linked to existing vehicles.

**Non-Goals:** bank accounts (payments live in the accounting software); `accounting_code` and BFS One push flags (no accounting integration yet); costs module; DEM/DET free time and container deposits (per container, later module); job tracking rule / tracking app; agent portal and per-shipment origin/destination agent; payer separate from bill-to; hub membership; webhook; legacy data migration.

## Decisions

1. **Party + Role, no `type` enum** — roles are 1-1 tables (own `id` from `CompanyEntity`, `partner_id` UNIQUE FK, ON DELETE CASCADE). Same as SAP Business Partner, Oracle TCA, D365. Rejected: one table per type and one table + `type` (duplicate legal entities); JPA `@Inheritance` (one subclass per row).
2. **Four roles: `CUSTOMER`, `SUBCONTRACTOR`, `CARRIER`, `AGENT`.** Trucking companies we hire are `SUBCONTRACTOR`, not `CARRIER` (carrier types are `SHIPPING_LINE`/`AIRLINE`/`RAIL`), matching Vietnamese business usage; `VENDOR` stays free for general suppliers. SAP TM / OTM fold trucking into carrier / service provider — rejected because the two groups carry different data (fleet + portal vs SCAC/IATA).
3. **Denormalised `is_*` flags** on the header, written only by the service in the same transaction as the role row.
4. **Portal login on the contact** (`core_partner_contact.account_id` → `core_account`, `portal_access`), gated by `portal_enabled` on the customer / subcontractor role — as D365 vendor collaboration, Odoo portal and Salesforce Experience Cloud. Rejected: an account ↔ partner link table (logins belong to people). `core_account.user_type = PARTNER` is a hard boundary: partner accounts never receive internal roles (as Odoo's Portal user type).
5. **Bill-to is another partner** (`core_partner_bill_to`), not invoice columns on the header: an invoice needs the buyer's own name / address / tax code (NĐ 123/2020 Đ10 k5); SAP bill-to partner function and OCA `sale_invoice_to_partner` do the same. Orders snapshot invoice data later.
6. **Shared down the company tree** (D15): `company_id` is the owning node; a partner is visible at that node and every descendant (via `parent_path` from `company-hierarchy`), with one set of roles / terms in v1 — as Odoo contacts shared with branches, D365 global address book, SAP BP. Addresses reuse global `core_location`.
7. **Uniqueness along the lineage:** code (case-insensitive), tax code (non-deleted), SCAC and AWB prefix must not repeat between a node, its ancestors and its descendants. DB keeps `UNIQUE (company_id, …)` partial / functional indexes as a backstop; the lineage check is in the service (one query on `parent_path`).
7a. **External codes** (D16): `core_external_system` (catalog owned by a company node, inherited by descendants, `owner_partner_id` optional) + `core_partner_ext_ref (partner_id, external_system_id, external_code)` with `UNIQUE (external_system_id, external_code)` for inbound lookup and `UNIQUE (partner_id, external_system_id)` — same idea as SAP `BUT0ID` ID types, OTM refnum qualifiers, Salesforce External ID. Replaces `third_party_code`; a future accounting code is one row (e.g. system `MISA`). Rejected: one column per system (schema change for each new system).
7b. **Portal reach across subsidiaries** comes from the RBAC assignment of the external role **at each company** the partner works with (`security_account_role` per company — `include_children` removed 2026-12-15, rbac-company-local-access). The grant screen offers "Cấp cho cả các công ty con" as a bulk action that writes one row per chosen company (visible and revocable per company), as D365 assigns roles per business unit and NetSuite restricts a role to selected subsidiaries. Data is always filtered to the partner's own records.
7d. **Bill-to per company** (D18, dev 2026-12-11): `core_partner_bill_to` extends `CompanyEntity`; `company_id` = the company that created the link (set by `AuditEntityListener` from the current company). A company sees its own and its ancestors' links, edits only its own; the nearest company's default wins; the bill-to partner must be visible from the creating company. Unique `(customer, bill_to, company)` + one default per `(customer, company)`. Compared: SAP partner functions per sales area, D365 customer accounts per legal entity; Odoo keeps one invoice address per partner (rejected: a subsidiary could not bill its own branch).
7c. **Invoice address per branch** (D17): `core_partner_location` gets `branch_name` and `short_address` (shortened text the customer asks for; always used on the invoice when present); a per-location full-vs-short option for customer trip info is deferred (no column in v1, trips show the full address) — stored directly on the pickup/delivery address for simplicity. A branch with its own 13-digit tax code stays a child partner linked by bill-to. Order resolution: the `short_address` of the customer's location on the order (delivery for imports, pickup for exports; first one with a value), only when the bill-to partner is the customer → otherwise the bill-to partner's header address; orders snapshot name, tax code, address and branch name. Rejected: a separate `core_partner_invoice_address` table (shareable across warehouses, more fields) — dev chose simplicity; cost = retyping the address per warehouse of one branch. Legal: NĐ 123/2020 Đ10 k5 allows abbreviations only, so accounting owns validity. Compared: Odoo Invoice Address child contacts, SAP BP address usage BILL_TO.
8. **Carrier codes follow the standards:** `scac_code` VARCHAR(4) (NMFTA, 2–4 letters); IATA split into `iata_designator` (2 chars) and `awb_prefix` (3 digits, first digits of the AWB number).
9. **Code generation** `P%06d` from row-locked `core_partner_code_seq(company_id PK, next_value)`.
10. **No `@OneToMany` on `CorePartner`** — children carry `partnerId`; `save` upserts by id then `deleteByPartnerIdAndIdNotIn`; `getById` loads via `findByPartnerId`.
11. **`tms_fleet` keeps operational data only**, `subcontractor_partner_id` with CHECK by `ownership`; vehicle capabilities and GPS come from the existing vehicle / GPS tables, which gain `fleet_id`.
12. **Single `PartnerList` with role filter** + 4 menu shortcuts, on legacy `DbEntityList`.

## Risks / Trade-offs

- [`tms_fleet_vehicle` belongs to another dev's branch] → add `fleet_id` as a nullable column in our changeset; coordinate with nclam before merge.
- [Tree sharing depends on `company-hierarchy` (`parent_path`)] → if not merged yet, treat each company as its own root (visibility = own company) behind one helper, switched on when the column exists.
- [Lineage uniqueness is a service check, not a DB constraint] → concurrent creates could race; acceptable for master data, IT covers the normal path.
- [Portal depends on change `rbac` (`user_type`, external roles)] → portal tasks form a separate group, done after `rbac` lands; core partner tasks do not depend on it.
- [`core_location` is global → private customer addresses visible to other tenants' pickers] → accepted for v1.
- [Agent columns unverified] → kept provisionally (dev 2026-12-10); cheap to change before data exists.
- [Flags drift if SQL writes bypass the service] → service-only writes; IT asserts consistency.

## Migration Plan

One Liquibase yaml under `module/core/src/main/resources/db/changelog/changes/`: 12 tables + `tms_fleet` + indexes + `ALTER tms_fleet_vehicle ADD fleet_id`. No seed. Rollback: drop new tables and the column.

## Open Questions

- Agent columns (P3) — awaiting operations confirmation.
- Should `core_location` get `company_id` for private addresses?
