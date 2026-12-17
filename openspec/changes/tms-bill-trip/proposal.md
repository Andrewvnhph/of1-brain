## Why

of1-tms v2 chưa có đơn vận chuyển và chuyến xe. Legacy (`lgc_tms_bill` → `lgc_fleet_vehicle_trip_goods_tracking` → `lgc_fleet_vehicle_trip`) có 3 lớp đúng hướng nhưng lưu sai:
- không FK, tên / biển số copy thay id;
- thầu phụ ghi 3 nơi, ghi đè nhau;
- container là chuỗi tự do;
- stop không nối chuyến;
- trạng thái set tay;
- chi phí nhúng nhiều lớp;
- xem chéo công ty không kiểm quyền.

Phân tích, cách legacy được dùng thật, nghiên cứu: `designs/of1-tmsv2/tms-bill-trip.md` (**rev 2.1**) §2–§4.1.
EN: v2 has no bills or trips; the legacy three-layer shape is right but its storage is broken.

## What Changes

- **`tms_bill`** + `tms_bill_stop` (điểm dừng có thứ tự, gồm lấy / trả rỗng), `tms_bill_container` (1 dòng / cont, liên kết street turn), `tms_bill_item`. FK tới `core_partner` (khách, bill-to, hãng tàu, thầu **dự kiến**), `core_unit` theo id; thời gian `TIMESTAMPTZ`.
- **`tms_freight_unit`** (phần tách: theo container / nhân bản n / theo điểm giao / theo số lượng) + **`tms_freight_unit_leg`** + **`tms_freight_unit_leg_stop`**.
  - Chặng là danh sách điểm dừng; mặc định 1 chặng / phần tách.
  - `splitLeg` / `mergeLegs` / `cancelLeg`, chặng `FAILED` + `redeliver`.
- **`tms_trip`** + `tms_trip_stop` + `tms_trip_event`:
  - xe / tài xế = FK tuỳ chọn + **bản chụp** (biển số, loại xe chuỗi, tài xế); thầu = **bên ta trả tiền**, mặc định theo chủ xe; đội nhà = partner tự thân;
  - gửi / nhận / từ chối điều xe;
  - event kiểu DCSA tự đánh dấu xong từng điểm;
  - khoá chuyến, huỷ chuyến.
- **Trạng thái tổng hợp**: event → điểm của chặng → chặng → phần tách (giao hàng và trả rỗng là 2 mốc riêng) → bill. Bill status ghi không tăng `version`.
- **Phần tách mặc định khi xác nhận** + **đề xuất tách** khi vượt sức chở loại xe (`tms_vehicle_type`), điều vận áp dụng — không tự tách.
- **Lối tắt**: điều xe nhanh trên dòng bill (`quickDispatch`), "+ Bill nhanh" trên màn điều vận (`quickCreateBill`).
- **Xem chéo công ty** kiểm quyền RBAC ở server.
- RPC: `TmsBillService`, `TmsFreightUnitService`, `TmsTripService`, `TmsTripEventService`. UI: bill list / editor, grid chặng chờ điều xe + gán chuyến, trip editor.
- **Không** có:
  - chi phí + phân bổ (`tms-charge`);
  - BFS One, webhook / portal thầu;
  - app tài xế, GPS;
  - Zalo, dầu / lương;
  - bảng kéo-thả;
  - migrate legacy.
- **v1 chưa thay được legacy** cho tới khi có `tms-charge`, BFS One, webhook thầu.

EN: bill, freight unit, leg (ordered stop list) and trip, with events completing stops, separate cargo and empty-return milestones, failed and cancelled legs, street turns, trip lock and permission-checked cross-company search. v1 does not replace legacy until charges, BFS One and the subcontractor webhook exist.

## Capabilities

### New Capabilities
- `transport-bill`: đơn vận chuyển — header, điểm dừng, container (street turn), dòng hàng, thầu dự kiến, trạng thái, tìm kiếm chéo công ty có quyền.
- `freight-unit-planning`: tách bill thành phần tách và chặng, tách / gộp / huỷ chặng, giao lại, danh sách chặng chờ điều xe.
- `trip-dispatch`: chuyến xe — xe / tài xế / thầu trả tiền, gán chặng, điểm dừng chuyến, điều xe, event, khoá / huỷ, tổng hợp trạng thái.

### Modified Capabilities
(none)

## Impact

- Code:
  - `module/core` (1 changelog);
  - `module/tms` (`bill/`, `dispatch/`, `sql/bill/*`, `sql/dispatch/*`);
  - `webui/tms/src/bill/`, `webui/tms/src/dispatch/`, menu, app catalog `TmsApps` + `apps.ts` + dòng `errorMessages.ts`.
- DB: 12 bảng mới schema `tms` + `tms_code_seq`.
- Phụ thuộc: `partner-master` **kèm changeset rev 2.1** (partner tự thân, bỏ `tms_fleet`, `owner_partner_id`), `core_location.verify_status`, `entity-base`, `sql-query-params`, `rbac` (app `tms.bill`, `tms.dispatch`, `tms.trip_unlock`, `tms.vehicle_type` × `AppOp`). Code theo `designs/of1-tmsv2/rules/backend.md` + `frontend.md`.
- Legacy không bị đụng.
