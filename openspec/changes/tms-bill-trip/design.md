# Design

> Bản đầy đủ (legacy, cách legacy được dùng thật, nghiên cứu, data model từng cột, Q1–Q5): `designs/of1-tmsv2/tms-bill-trip.md` **rev 2.1** (§4.1 = quyết định dev 2026-12-14/15). File này tóm quyết định kỹ thuật.
> EN: the full rev 2 design is in the design file above; this file summarises the technical decisions.

## Context

- Repo `/c/OF1/of1-tms-platform/of1-tms/`. Đã có:
  - `entity-base`: `CompanyEntity`, id BIGINT;
  - `sql-query-params`;
  - `tms_fleet_vehicle`, `tms_fleet_transporter`;
  - `core_unit` (unique theo `UPPER(name)`, nên FK phải theo `id`);
  - trên `ai/partner`: `core_partner*`, `core_external_system`; rev 2.1 thêm partner tự thân (`own_company`), bỏ `tms_fleet`, xe / tài xế có `owner_partner_id`.
- Legacy dùng 1 tracking cho cả cảng → khách → depot, gộp chuyến nhiều khách hằng ngày, nhập tay xe thầu, và có xem chéo công ty (design §2.3).

## Goals / Non-Goals

**Goals:**
- Bill → phần tách → chặng (danh sách stop) → chuyến, toàn FK.
- Trạng thái suy ra (giao hàng và trả rỗng là 2 mốc riêng).
- Giao thất bại / huỷ chặng / street turn.
- Khoá chuyến.
- Xem chéo công ty có kiểm quyền.
- An toàn đồng thời.

**Non-Goals:**
- Chi phí + phân bổ (`tms-charge`, bắt buộc trước khi thay legacy).
- BFS One, webhook / portal thầu.
- App tài xế, GPS.
- Zalo, dầu / lương.
- Bảng kéo-thả (WP5b).
- Migrate legacy.

## Decisions

1. **Chặng = danh sách bill stop có thứ tự** (`tms_freight_unit_leg_stop`), mặc định 1 chặng / phần tách; `splitLeg` / `mergeLegs` khi chưa gán.
   - Loại rev 1 (cặp from/to): mất điểm giữa, chặng không xong.
   - Loại "3 chặng mặc định": legacy không làm vậy và tăng thao tác.
2. **Leg stop tự xong theo event đúng loại**:
   - PICKUP ← `PICK` / `LOAD`;
   - DELIVERY ← `POD` / `UNLOAD`;
   - EMPTY_PICKUP ← `PICK` / `GTOT` rỗng;
   - EMPTY_RETURN ← `DROP` / `GTIN` rỗng;
   - CUSTOMS / OTHER ← `DEPA`.

   Phần tách có `cargo_status` và `empty_returned_at` riêng; bill `DELIVERED` chỉ dựa vào hàng.
3. **`leg_stop.trip_stop_id`** thay bảng `tms_trip_stop_leg` (rev 1); stop chuyến sinh lại từ leg stop, gộp điểm liền kề trùng location, giữ thứ tự người dùng sắp.
4. **Thầu chuyến = bên trả tiền = thầu thật duy nhất**, mặc định theo chủ xe (`owner_partner_id`), cho sửa (cờ `ownerMismatch`); đội nhà = partner tự thân, khoá. Thầu dự kiến trên bill tuỳ chọn, chỉ cảnh báo (≈ OTM Buy Service Provider). Xe / tài xế = **FK tuỳ chọn + bản chụp** (biển số, loại xe chuỗi, tài xế, SĐT, CCCD), không `ext_*`. Legacy: `trip.fleetId` làm partner của chi phí mua; chuyến legacy cũng lưu nhãn xe / tài xế.
   - Loại: `planned_fleet_id` (đội nhà không phải partner) — thay bằng partner tự thân như SAP TM / Odoo / D365; giữ `tms_fleet` — trùng partner khi mỗi partner 1 đội.
5. **Roll-up đồng bộ trong transaction**, thứ tự luật cố định (spec trip-dispatch).
   - `tms_bill.status` ghi bằng JPQL UPDATE **không tăng `version`**, để không gây `CONFLICT` cho người sửa bill.
   - Loại: domain event async (legacy phát trước commit, đọc snapshot cũ).
6. **Khoá và thứ tự khoá**:
   - bill `PESSIMISTIC_WRITE` khi `split` / `cancel`;
   - trip `PESSIMISTIC_WRITE` khi assign / unassign / reorder / cancel;
   - luôn khoá **bill → trip**.
   - `assignLegs` = 1 UPDATE có `company_id` + `trip_id IS NULL` + `status='OPEN'`.
7. **Mã theo công ty**: `tms_code_seq` + advisory lock + upsert (cơ chế partner M1).
8. **Xem chéo công ty**: với mỗi `companyId` trong `companyIds`: `guard.checkCompanyInScope(id)` **và** `accessLoader.load(accountId, id).allows(app, VIEW)` — quyền tính tại chính công ty đó, không kế thừa từ công ty mẹ (`include_children` bỏ 2026-12-15); sai ⇒ `PERMISSION_DENIED`; ghi / gán chỉ trong công ty hiện tại (như D365 access level Parent: Child BU / Organization, Odoo chọn nhiều allowed companies). Sửa W13 nhưng giữ tính năng.
9. **Phần tách mặc định khi confirm + đề xuất tách** (không tự tách nhiều xe — quyết định dev): sức chở theo `tms_vehicle_type` (mã chuỗi); đề xuất tính khi xem, `applySplitSuggestion` mới lưu. Như D365 load building workbench (đề xuất), khác SAP TM FUB (tự tách).
10. **Hai lối tắt**: `quickDispatch` (dòng bill ⇒ chuyến 1-1, dữ liệu xe chỉ ở chuyến) cho người tạo bill; `quickCreateBill` (màn điều vận ⇒ bill CONFIRMED, cờ `missingInfo`, địa chỉ mới ⇒ location DRAFT) cho điều vận.
12. **Theo rule BE / FE** (`designs/of1-tmsv2/rules/`):
   - quyền = app + `AppOp` trong catalog `TmsApps` (`tms.bill`, `tms.dispatch`, `tms.trip_unlock`, `tms.vehicle_type`); `quickCreateBill` / `quickDispatch` khai trên `tms.dispatch` WRITE; `saveVehicleToMaster` thêm `guard.requireApp(FleetApps.VEHICLE, WRITE)`;
   - mọi `@RpcMethod` nhận `(ClientContext client, ICompany company, …)`; `TmsVehicleTypeService.search` là `shared = LOOKUP` không `ICompany`;
   - SELECT trong Groovy `sql/bill/*`, `sql/dispatch/*`, gọi `*_SQL` + `SqlQueryParams` + `queryForListCamel`; dòng = `SqlMapRecord` đọc bằng getter có kiểu, khai báo `List<SqlMapRecord>` tường minh (không `var`, không ép kiểu tay — guard `SqlCallPatternGlobalTest`) (rule 2026-12-16);
   - lỗi = mã tiếng Anh + câu tiếng Anh + `params`; câu tiếng Việt ở `webui/tms/src/errorMessages.ts`;
   - Liquibase formatted SQL (`.sql`), chỉ WP0, trong `module/core/.../db/changelog/changes/` (changelog duy nhất); **4 app seed bằng changeset** + `TmsAppsSeedIT` (mẫu `FleetAppsSeedIT`);
   - `TmsPartnerRoleGuard` (SPI `PartnerRoleGuard` của partner): chặn bỏ CUSTOMER / SUBCONTRACTOR / CARRIER hoặc lưu trữ đối tác khi bill / chuyến chưa kết thúc còn tham chiếu (`PARTNER_IN_USE_BY_TMS`);
   - FE: list `DbEntityList` tự có toolbar + VGrid editor (`renderCustom`, `isEditable`), editor `EntityEditor` + `DefaultTabPane`, màn con = breadcrumb, `BBRef*` (xe / tài xế cho gõ tay), `can(op, APPS.X)`, cỡ chữ token, list chọn trong popup `type="select"`, ô app trang chủ (§14). Chi tiết: design §7–§8.
11. **WP0 có stub** `TmsStatusRollup`, `TripStopGenerator` để WP1–3 chạy song song; WP3 thay bằng bản thật.

## Risks / Trade-offs

- [`ai/partner` chưa vào develop, và đang sau develop] → tách nhánh sau khi merge; ước thêm thời gian rebase.
- [Sinh lại stop có thể làm rối thứ tự người dùng] → chỉ cho khi chuyến chưa có event; test giữ thứ tự.
- [Roll-up chạm nhiều bảng] → chỉ tính lại bill / phần tách bị ảnh hưởng; index `leg(trip_id)`, `leg_stop(trip_stop_id)`.
- [v1 chưa thay được legacy] → nói rõ trong proposal; lộ trình §11 design.
- [WP3 nặng nhất] → tách WP3a / WP3b nếu > ½ ngày.

## Migration Plan

- 1 changeset: 12 bảng mới (`tms_bill`, `_stop`, `_container`, `_item`, `tms_freight_unit`, `_item`, `_leg`, `_leg_stop`, `tms_trip`, `_stop`, `_event`, `tms_vehicle_type`) + `tms_code_seq`; khối rollback.
- Phụ thuộc changeset partner rev 2.1 và `core_location.verify_status` (change core riêng).
- Không đụng bảng legacy; migrate dữ liệu legacy là change sau (`research-tms-legacy-migration.md`).
