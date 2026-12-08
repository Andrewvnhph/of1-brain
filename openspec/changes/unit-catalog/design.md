## Context

Full design (reference analysis, data model, seed table, file boundaries): `designs/of1-tmsv2/unit.md`.
Target: `/c/OF1/forgejo/of1-tms-platform/of1-tms/` — `module/core` follows the `CoreLocationService` pattern (`@Service("Core…Service")`, `@RpcMethod`, Groovy SQL via `SqlQueryManager`, Liquibase `changes/`, entities extend `PersistableEntity`). Reference: of1-platform `company/settings/unit` (BE) + `webui/platform/src/module/settings/unit` (UI).

## Goals / Non-Goals

**Goals:** global unit catalog (groups, units, aliases); lookup by name/alias; linear conversion; admin UI; `BBRefUnit` compatible with legacy props (`beanIdField`, `groupNames`).

**Non-Goals:** company-scoped/shareable units; non-linear conversion (temperature); migrating legacy forms to the new `BBRefUnit` (separate TODO); group membership dialog from the reference UI.

## Decisions

1. **Global catalog, no `company_id`** — like `core_location`. Alternative (ref `ShareableCompanyEntity`) rejected: tms has no shareable model yet; adding `company_id` later is a non-breaking column add.
   VN: catalog dùng chung, chưa scope theo công ty.
2. **`group_name` string FK** (not `group_id`) — keeps legacy filter API (`groupNames`) and reference JSON shape; FK on `core_unit_group(name)` keeps integrity.
3. **`scale` column replaces enums** — one formula `value * from.scale / to.scale`; `scale = 0` marks non-convertible groups (packing, truck). Base units: KGM, CM3, CM. Legacy data has `scale = 0` everywhere (it converted via enums), so the seed assigns real scales.
4. **Names stored as entered, case-insensitive uniqueness** — legacy names include Vietnamese with spaces (`Xe tải`), so no upper-casing; unique indexes on `UPPER(name)` for units and aliases make `getByName` unambiguous and case-insensitive.
7. **`truck` seed = legacy data verbatim** — 43 units supplied by the dev (tonnage, containers, vehicle types, `Bốc xếp`, `TRUCK`, `SHIPMENT`); names unchanged because legacy forms store units by name; legacy ids dropped; tonnage labels normalised to `"<n> Ton"`. `SHIPMENT` stays in `truck`.
8. **`volume` seed = legacy data verbatim** — 9 units (`CM3`, `LTR`, `GL`, `FTQ`, `YRQ`, `MTQ`, `CBM`, `TEU`, `FEU`), no aliases; `MTQ` and `CBM` both kept (same scale); `TEU`/`FEU` scale 0; `GL` = US gallon.
9. **`weight` seed = legacy data verbatim** — 7 units (`KGM` base, `TNE`, `TONS`, `LTN`, `STN`, `LBR`, `Lbs`), no aliases; `TONS` (company-scoped in legacy) becomes global and is assumed to be a metric ton. Policy: every group with legacy data is seeded verbatim; seed contains no aliases (alias behaviour is covered by test fixtures).
10. **`length` seed = legacy data verbatim** — 5 units (`CM` base, `INC` 2.54, `FOT` 30.48, `YRD` 91.44, `MTR` 100).
11. **`packing` seed = legacy data verbatim** — 47 units, all scale 0. `KG` means Keg here (not kilogram), so pickers must always filter by `groupNames`; lower-case `carton` (company-scoped in legacy) becomes global.
5. **Bulk storage-state update** — `UPDATE … WHERE id IN :ids` instead of the reference per-name loop (N+1).
6. **UI on the legacy `DbEntityList`** — `DbEntityListV2` was removed from the repo mid-implementation; the dev chose the existing list. Promise search + error handling live in `UnitListPlugin` (`PageBackend`).

## Risks / Trade-offs

- [Work is uncommitted on `develop`] → dev must branch (`ai/unit`) before committing.
- [Target repo dirty on `ai/dbentitylist-v2`] → implement in a separate git worktree on `ai/unit` from `develop`.
- [Seed codes may differ from legacy platform data] → all five groups use legacy data verbatim; the `quantity` group is dropped (dev decision 2026-12-01).
- [ITs need local Postgres `of1_tms`] → same as `CoreLocationServiceIT`; pure `convert` math also unit-tested without DB.

## Migration Plan

Two new Liquibase changesets (DDL yaml, seed sql) under `module/core/src/main/resources/db/changelog/changes/`. Rollback: drop the 3 tables (no existing data depends on them).

## Open Questions

- Should truck types live in the Unit catalog (as legacy does with group `truck`) or a dedicated vehicle-type catalog later? v1 keeps legacy behaviour.
