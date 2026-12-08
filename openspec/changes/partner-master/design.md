## Context

Full design (legacy analysis, column tables, file boundaries): `designs/of1-tmsv2/partner.md`.
Target: `/c/OF1/forgejo/of1-tms-platform/of1-tms/` — `module/core` follows the `CoreLocationService` / `CoreUnitService` pattern (`@Service("Core…Service")`, `@RpcMethod`, Groovy SQL, Liquibase `changes/`). Partner entities extend `CompanyEntity` (`company_id` String, set by `AuditEntityListener`). Account ids are Keycloak UUID strings (`VARCHAR(36)`).
Reference: legacy `of1-tms/module/tms/core/.../core/partner/` (`TMSPartner`, `TMSCustomer`, `TMSCarrier`, `TMSAgent`, `TMSPartnerAddress(+Rel)`, `TMSPartnerPermission`) and `fleet/.../VehicleFleet`, `TMSVendorProfile`.

## Goals / Non-Goals

**Goals:** one record per legal entity per company; roles customer / subcontractor / carrier as 1-1 extensions; contacts, locations (via `core_location`), bank accounts, owners; duplicate protection on code / tax code / SCAC; search + picker by role; admin UI.

**Fleet:** `tms_fleet` holds internal and subcontractor fleets (`ownership`); capability flags and GPS live on the fleet, not on the subcontractor role; an internal fleet is not a partner.

**Non-Goals:** legacy data migration (follow-up TODO); agent role; hub membership (`TMSCustomerMembership`); webhook config; vehicles/drivers and the multi-step vendor assessment (future fleet module); per-owner row-level permission enforcement (owners are stored only).

## Decisions

1. **No `type` enum; roles = 1-1 extension tables (own `id` from `CompanyEntity`, `partner_id` UNIQUE FK).** `PersistableEntity` already owns a generated `id`, so no `@MapsId`. Legacy single `type` forced duplicate partners for customer+vendor entities. Alternative "one wide table with nullable role columns" rejected: mixes unrelated fields and has no per-role lifecycle. Alternative "role table with JSON attributes" rejected: not queryable/typed.
   VN: bỏ `type`, mỗi vai trò là bảng 1-1.
2. **Denormalised `is_customer/is_subcontractor/is_carrier` flags** on the header for grid/picker filtering without joins; the service is the only writer and updates them with the role row in one transaction (a spec requirement, covered by tests).
3. **Company-scoped** (`CompanyEntity`) unlike global `core_unit`/`core_location`: partner lists and commercial terms are tenant-private.
4. **Addresses reuse `core_location`** through `core_partner_location` (≈ legacy `lgc_tms_partner_address_rel`). Removes the legacy merge/`merged_into_id` machinery; trade-off: `core_location` is global (see Risks).
5. **Uniqueness:** `UNIQUE (company_id, UPPER(code))`; partial `UNIQUE (company_id, tax_code) WHERE tax_code IS NOT NULL AND storage_state <> 'DELETED'`; partial `UNIQUE (company_id, scac_code)` on carrier (carrier table carries `company_id` via `CompanyEntity`). Partial/functional indexes go in a `sql` changeset inside the yaml.
6. **Code generation** `P%06d` from a per-company counter (row-locked counter table `core_partner_code_seq(company_id PK, next_value)`), replacing legacy `CS/VD/CR` prefixes which no longer make sense with multiple roles.
7. **No `@OneToMany` on `CorePartner`** (dev 2026-12-01) — child entities (contact, location, bank account, owner) carry `partnerId` like the role tables; `CorePartnerService.save` syncs each list explicitly (upsert by id, then `deleteByPartnerIdAndIdNotIn`) and `getById` loads them via `findByPartnerId`. Avoids eager/lazy collection loading on the header (grid/search loads stay flat) and keeps one mapping style for roles and children. Externally the "list replaced on save" behaviour is unchanged.
9. **`tms_fleet` separate from partner** — legacy duplicated tax code, BFS code, address, VAT, emails between `lgc_tms_partner` and `lgc_fleet_vehicle_fleet`; now the fleet keeps operational attributes only and points to the partner via `subcontractor_partner_id` (CHECK by `ownership`). Internal fleets need no fake partner.
8. **Single `PartnerList` with role filter** + 3 menu shortcuts, instead of 3 separate screens; UI on the legacy `DbEntityList` + `PageBackend` (same as Unit; `DbEntityListV2` was removed).

## Risks / Trade-offs

- [`core_location` is global → a customer's private warehouse address is visible to other companies' pickers] → acceptable for v1; mitigation TODO: nullable `company_id` on `core_location`.
- [Flags drift from role rows if someone writes SQL directly] → service-only writes; IT asserts consistency; optional DB check later.
- [Tax-code uniqueness blocks legitimate duplicates (e.g. data entry of the same entity twice on purpose)] → `getByTaxCode` lets UI propose "add role" instead.
- [Legacy ids differ] → `ref_legacy_id` + `source = LEGACY` reserved for the migration TODO.
- [ITs need local Postgres `of1_tms`] → same as existing `CoreUnitServiceIT`.

## Migration Plan

One Liquibase yaml changeset (8 tables + counter table + indexes) under `module/core/src/main/resources/db/changelog/changes/`. No seed. Rollback: drop the new tables (nothing references them yet).

## Open Questions

- Migrate legacy partners in v1 or as a separate TODO? (assumed separate)
- Should `core_location` get `company_id` for private addresses?
- Is the legacy Agent (`lgc_tms_agent`) role needed in TMS v2?
