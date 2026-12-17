# Tasks

> Work packages: `designs/of1-tmsv2/tms-bill-trip.md` §10 (**rev 2.1**, decisions D19–D27 in §4.1).
> Thứ tự: WP0 → (WP1 ‖ WP2 ‖ WP3 ‖ WP4 ‖ WP5a) → WP6 → review độc lập.
> Repo `/c/OF1/of1-tms-platform/of1-tms/`. TDD: test đỏ trước. Mọi WP theo `designs/of1-tmsv2/rules/backend.md` + `frontend.md` (review chặn khi vi phạm).
> **Đã gỡ chặn (2026-12-16)**: `ai/partner` đã vào develop (`ae9ad51`). Trước đó — `ai/partner` vào `develop` **kèm changeset partner rev 2.1** (partner tự thân `own_company`, bỏ `tms_fleet`, `owner_partner_id` trên xe / tài xế — `partner.md` §3.4); dev duyệt rev 2.1.

## 1. Setup

- [ ] [WP0] 1.1 Branch `ai/tms-bill-trip` from `develop` after `ai/partner` is merged; worktree `<scratchpad>/wt/tms-bill-trip` — verify `git log` contains the partner merge

## 2. Foundation (WP0)

- [ ] [WP0] 2.1 Changeset formatted SQL `module/core/src/main/resources/db/changelog/changes/<yyyyMMddHHmmss>-tms-bill-trip-tables.sql` (the repo's only changelog; `--changeset ai:<id>`, `--comment:` incl. "new tables, no existing data"): 12 tables (+ `tms_freight_unit_item`, `tms_vehicle_type`) + `tms_code_seq` per design §5. Must include:
  - FKs by id to `core_partner`, `core_location`, `core_partner_location`, `core_unit` (container / package only), `tms_fleet_vehicle`, `tms_fleet_transporter`, `core_account`, `core_external_system`; vehicle types are VARCHAR codes (D22);
  - trip snapshot columns `vehicle_plate`, `vehicle_type`, `trailer_no`, `driver_name`, `driver_phone`, `driver_id_no` — no `fleet_id`, no `ext_*` (D21);
  - `ref_legacy_id` / `ref_legacy_code` / `source` on bill, unit, trip;
  - self FKs `round_use_from_container_id`, `redelivery_of_leg_id`;
  - unique keys: code ×3, `(bill_id, seq)`, partial `(bill_id, container_no)`, partial `freight_unit.bill_container_id`, `(leg_id, seq)`, `(trip_id, seq)`, `(company_id, external_system_id, external_ref)`;
  - indexes: `leg(trip_id)`, `leg(company_id, status) WHERE trip_id IS NULL`, `leg_stop(trip_stop_id)`, normalised `vehicle_plate`;
  - a rollback block.

  Verify: update → rollback → update on a clean DB.
- [ ] [WP0] 2.1b Changeset `<ts>-security-app-tms.sql` seeds `security_app` for `tms.bill` 200, `tms.dispatch` 210, `tms.trip_unlock` 220, `tms.vehicle_type` 230 (module `tms`, visibility `ASSIGNED`, `ON CONFLICT DO NOTHING`, pattern `20261215170000-security-app-partner.sql`) — verify RED → GREEN `TmsAppsSeedIT` (pattern `FleetAppsSeedIT`: seed matches `TmsApps` code / module / label / sort)
- [ ] [WP0] 2.2 Entities (no header `@OneToMany`), enums, base repositories with `…AndCompanyId` finders — verify `TmsBillTripSchemaIT` (Hibernate validate)
- [ ] [WP0] 2.3 RPC interfaces with `(ClientContext client, ICompany company, …)` + `@RpcMethod(app, op)` (design §7.1–7.2; startup `validateRpcSignatures` / `validateRpcMethods` passes), `TmsApps` catalog (`tms.bill` 200, `tms.dispatch` 210, `tms.trip_unlock` 220, `tms.vehicle_type` 230) + `webui/tms/src/apps.ts` constants (guard `appIds.test.ts`), DTOs, error codes with params (design §7.5) + one Vietnamese line each in `webui/tms/src/errorMessages.ts` (guard `errorMessages.test.ts`), `PARTNER_IN_USE_BY_TMS` (design §7.7), SQL rows as `SqlMapRecord` with typed getters and explicit `List<SqlMapRecord>` declarations (backend rule §2, guard `SqlCallPatternGlobalTest`), `docs/tms-bill-trip-contracts.md`, `webui/tms/src/bill/api.ts`, `webui/tms/src/dispatch/api.ts` — verify `compileJava` + `tsc --noEmit`
- [ ] [WP0] 2.4 `TmsCodeCounter` (advisory lock + upsert, per company / kind / period) — verify `TmsCodeCounterIT` (2 threads, first-row race, no duplicates)
- [ ] [WP0] 2.5 Interfaces + no-op stubs `TmsStatusRollup`, `TripStopGenerator` (Spring beans replaceable by WP3) — verify context loads

## 3. Bill (WP1)

- [ ] [WP1] 3.1 RED `ContainerNumberTest` (ISO 6346) → GREEN
- [ ] [WP1] 3.2 RED `TmsBillServiceIT` (spec transport-bill):
  - auto code, isolation, `CONFLICT`, labels, role check, default bill-to;
  - stops ordered / in use (re-sequence + removal) / confirm requires pickup + delivery;
  - container duplicate / check digit / override / no number / in use;
  - street turn link + cross-company;
  - status not settable; roll-up does not bump version (with stub rollup writing status);
  - cancel blocked / releases legs via `TripStopGenerator` interface.

  → GREEN `TmsBillLogic`
- [ ] [WP1] 3.2b RED `TmsQuickBillIT` (D26): `quickCreateBill` ⇒ CONFIRMED + default unit + OPEN leg, `missingInfo`, typed address ⇒ DRAFT location, needs `tms.dispatch` WRITE (no `tms.bill` WRITE required) → GREEN
- [ ] [WP1] 3.3 RED search IT (container text, mismatch flag, counts, `emptyReturnPending`, `companyIds`: each checked with `checkCompanyInScope` + access at that company, no inheritance from the parent ⇒ `PERMISSION_DENIED`) → GREEN `sql/bill/TmsBillSearchSql.groovy` + `TmsBillQueryRepository`
- [ ] [WP1] 3.4 RED `TmsPartnerRoleGuardIT` (spec transport-bill "Partners in use keep their role"): open bill ⇒ removing CUSTOMER / SUBCONTRACTOR / CARRIER or archiving fails `PARTNER_IN_USE_BY_TMS` (params counts); completed / cancelled bill ⇒ allowed; open trip ⇒ SUBCONTRACTOR blocked → GREEN `TmsPartnerRoleGuard` + `sql/bill/PartnerUsageCountSql.groovy`

## 4. Freight units and legs (WP2)

- [ ] [WP2] 4.0 RED `TmsDefaultUnitIT` (D23): confirm creates FCL 1 / container, others 1 unit; never multi-truck → GREEN
- [ ] [WP2] 4.0b RED `SplitSuggestionTest` + IT: n formula, first-fit-decreasing, smallest fitting type, long piece bumps type, fits ⇒ none, apply only while legs OPEN; `TmsVehicleTypeService` save / search → GREEN
- [ ] [WP2] 4.1 RED `TmsFreightUnitSplitIT`: by container (twice), by copies replaces default unit, by delivery stop (multi-drop legs), over-allocation warning, draft rejected, concurrent split → GREEN
- [ ] [WP2] 4.2 RED `TmsLegIT`: default leg = all unit stops in order; `splitLeg` (middle OK, end rejected, assigned rejected); `mergeLegs`; `cancelLeg`; `redeliver` (unfinished stops, link, non-failed rejected); `setLegStops` (D25) → GREEN
- [ ] [WP2] 4.3 RED unit save / merge (container units rejected) / delete (assigned rejected) / override role → GREEN
- [ ] [WP2] 4.4 RED `searchUnassignedLegs` (assigned hidden, redelivery listed, effective planned subcontractor, filters) → GREEN `sql/dispatch/UnassignedLegSql.groovy`

## 5. Trips, events, roll-up (WP3; may split 3a trip / stops, 3b events / roll-up)

- [ ] [WP3] 5.1 RED `TmsTripServiceIT` (D20, D21): snapshot kept after master edit, typed plate linked, ambiguous plate, cross-company vehicle, default from vehicle owner, re-subcontracted ⇒ `ownerMismatch`, own fleet fixed + needs master vehicle, planned subcontractor not propagated, `saveVehicleToMaster` owned by trip subcontractor (+ `TRIP_PLATE_EXISTS`) → GREEN
- [ ] [WP3] 5.2 RED assign IT: consolidate two customers, already assigned, concurrent (2 threads), other company leg, started trip rejected, empty trip kept, cancel trip releases legs; `moveLegs` (untouched leg off running trip, started leg rejected) → GREEN
- [ ] [WP3] 5.2b RED `QuickDispatchIT` (D26): DRAFT bill ⇒ confirmed + trip + PLANNED in one call; edit own 1-1 trip; shared trip rejected; `tms.dispatch` WRITE required (CS role without it ⇒ `PERMISSION_DENIED`) → GREEN
- [ ] [WP3] 5.3 RED `TripStopGeneratorTest` + IT: intermediate stops kept, same-location merge, user order kept, reorder after event rejected → GREEN (replaces stub)
- [ ] [WP3] 5.4 RED dispatch / respond IT (vehicle required, rejected keeps legs, respond on PLANNED rejected) → GREEN
- [ ] [WP3] 5.5 RED `TmsTripEventServiceIT`: first event starts trip; POD completes cargo; GTIN empty completes leg + `empty_returned_at`; laden GTOT / GTIN complete PICKUP / DELIVERY (D25); FAIL ⇒ leg FAILED; draft rejected; void recomputes → GREEN
- [ ] [WP3] 5.6 RED `TmsStatusRollupTest`: no units ⇒ CONFIRMED; moving + open ⇒ IN_TRANSIT; delivered before empty return ⇒ DELIVERED; cancelled legs ignored; failed ⇒ PLANNING; failed with redelivery ignored (D25) → GREEN (replaces stub, JPQL status update without version bump)
- [ ] [WP3] 5.7 RED lock IT (auto lock on completion, locked read-only `TRIP_LOCKED`, `unlock` needs app `tms.trip_unlock` WRITE) → GREEN
- [ ] [WP3] 5.8 RED trip search IT (bill code, plate, route text, `companyIds`) → GREEN `sql/dispatch/TripSearchSql.groovy`

## 6. Frontend (WP4, WP5a)

- [ ] [WP4] 6.1 RED vitest `BillList` (inline edit, fill-down, Clone, quick-dispatch columns only with permission, "2 xe ▸" / "TR-07 ▸" read-only), `BillEditor` (tabs, stop grid order, container check-digit override, RU column, split dialog 4 strategies with editable quantities and over-allocation warning) → GREEN `webui/tms/src/bill/**`
- [ ] [WP5a] 6.2 RED vitest `UnassignedLegGrid` (grouped by bill with totals, "+ Bill nhanh" row, split-suggestion popup, filters, assign to trip, create trip, `LEG_ALREADY_ASSIGNED` toast + refresh, splitLeg / cancelLeg / redeliver actions) → GREEN `webui/tms/src/dispatch/legs/**`
- [ ] [WP5a] 6.3 RED vitest `TripEditor` (vehicle / driver BBRef with typed input ⇒ snapshot, auto-fill from vehicle, owner default / own-fleet lock, save-to-master, stop reorder before events, event entry incl. FAIL, dispatch / accept / reject, lock / unlock) → GREEN `webui/tms/src/dispatch/trip/**`
- [ ] [WP4 + WP5a] 6.4 Frontend rule guards stay green: `noNativeInputs`, `oneTabStyle`, `appIds`, `baseTypography`, `errorMessages`, `PopupFrame`, `appRegistry` home tile (rules/frontend.md §1–§14: breadcrumb child screens, list-owned toolbar, `BBRef*`, `EntityEditor`, `withNotify`, VGrid editor `renderCustom` / `isEditable`)

## 7. Integration (WP6)

- [ ] [WP6] 7.1 Menu (Vận tải › Bill, Chặng chờ điều xe, Chuyến xe) + screens registered with `app: APPS.TMS_BILL` / `APPS.TMS_DISPATCH`; sample roles CS / Điều vận / Trưởng điều vận / Kế toán as app × op (design §7.1) + home tile `{ id: 'tms', name: 'Vận tải' }` in `webui/host/src/home/apps.ts` (frontend rule §14) — verify visibility per role, tile shown on "Ứng dụng"
- [ ] [WP6] 7.2 E2E IT `BillToTripFlowIT`:
  1. FCL import, 2 containers, planned subcontractor A;
  2. split by container;
  3. unit 2 `splitLeg` at the warehouse;
  4. unit 1 → trip A, unit 2 cargo → trip B, unit 2 empty return → own-fleet trip (self partner);
  5. dispatch → accept → events.

  Expected: bill `DELIVERED` after both PODs with `emptyReturnPending = 1`, then 0 after GTIN; mismatch flag true; trips auto-locked.
- [ ] [WP6] 7.3 E2E IT `StreetTurnAndRedeliveryIT`:
  - an export container reuses an import container ⇒ the import empty return is cancelled;
  - FAIL at delivery ⇒ redeliver ⇒ new trip ⇒ DELIVERED.
- [ ] [WP6] 7.4 Full suite: `./gradlew :core:test :tms:test`, `pnpm -C webui vitest run`, `tsc --noEmit`, host build — list pre-existing red tests separately

## 8. Review

- [ ] 8.1 Independent agent `/code-review` on `ai/tms-bill-trip`; fix every CRITICAL / HIGH; re-run 7.4

## Workflow follow-up

- Update brainstorm Summary + `overview.md` row on close; remove the integration worktree after review (rule B + C).
- Next changes before replacing legacy: `tms-charge` (sell / buy, approval, consolidated-trip allocation, Excel import) → BFS One → subcontractor webhook / portal. Later: Zalo to PIC, fuel / driver salary, Goertek EDI, driver app / GPS, legacy migration (`designs/of1-tmsv2/research-tms-legacy-migration.md`), drag-and-drop dispatch board (WP5b).
