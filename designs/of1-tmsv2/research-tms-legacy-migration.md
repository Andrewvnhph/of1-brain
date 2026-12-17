# Research — migrate legacy of1-tms → mô hình bill / phần tách / chặng / chuyến (v2)

> Ngày 2026-12-15 · từ TODO `brainstorms/of1-tmsv2/tms-bill-trip.md` · đối chiếu theo mô hình rev 2 + các quyết định rev 2.1
> (partner tự thân, bỏ `tms_fleet`, xe / tài xế có `owner_partner_id`, chuyến lưu FK + bản chụp, loại xe là chuỗi).
> Chỉ đọc code legacy (`of1-platform/of1-tms/module/tms`); **không có quyền vào DB legacy** ⇒ số lượng bản ghi, tỉ lệ dữ liệu bẩn = `unverified`.
>
> EN: field-by-field mapping from legacy entities to the v2 model, based on code only (no legacy DB access, so volumes and data quality are unverified).

## 1. Kết luận / Verdict

**Chuyển được tự động phần lớn.** Mô hình v2 khớp legacy ở các chỗ chính:
- 1 tracking ⇒ 1 phần tách + 1 chặng;
- `vehicleTripId` ⇒ `leg.trip_id`;
- bản chụp xe / tài xế (`vehicleLabel`, `driverFullName`, `mobile`, `identificationNo`, `trailerNumber`, `vehicleType` chuỗi) ⇒ chép thẳng vào cột bản chụp của `tms_trip`;
- `vendorId` / `fleetId` (id `VehicleFleet`) ⇒ partner (đội nhà ⇒ partner tự thân).

**7 chỗ cần xử lý** (§4). Chi phí (fee / selling / buying / lolo / lương tài xế / dầu) **chưa có bảng đích** — chờ change `tms-charge`.

EN: most data maps automatically; seven gaps need handling; charges wait for `tms-charge`.

## 2. Ánh xạ entity / Entity mapping

| Legacy | v2 | Cách / Rule |
|---|---|---|
| `lgc_tms_bill` | `tms_bill` | 1-1. `ref_legacy_id` = id, `ref_legacy_code` = `code`, `source = LEGACY` |
| `TMSBillCustomer.customerId` | `customer_partner_id` | qua `core_partner.ref_legacy_id` (partner-master) |
| `payOnBehalfCustomerId` | `bill_to_partner_id` | như trên; NULL ⇒ = khách |
| `TMSBillForwarderTransport.carrierId` | `carrier_partner_id` (hãng tàu / bay) | qua `ref_legacy_id` |
| `…ForwarderTransport.vendorId` (= id `VehicleFleet`) | `planned_subcontractor_partner_id` | `VehicleFleet` EXTERNAL ⇒ partner khớp theo MST / mã BFS One; `INTERNAL_COMPANY` ⇒ partner tự thân |
| `truckType` | `planned_vehicle_type` (chuỗi) | chép thẳng |
| `mode`, `isImport/isExport`, `typeOfTransport` | `direction`, `mode` | bảng tra. **Bill `type = IMS` không chuyển** (dev chốt 2026-12-15) — chỉ chuyển `FORWARDER` |
| `bookingCode`, `hwbNo`, `declarationNumber`, `customsChannel`, `etaCutOffTime` (chuỗi) | các cột tương ứng / `note` | `etaCutOffTime`, `time` là chữ ⇒ parse ngày giờ, không parse được ⇒ ghi `note` |
| `salesmanAccountId`, `responsibleAccountId` | PIC / salesman → `core_account` | cần bảng đổi id tài khoản legacy ⇒ v2 (theo username / email) — §4.2 |
| `TMSBillGoods` (quantity / weight / volume / chargeable) | `packages`, `gross_weight_kg`, `volume_cbm` | đổi đơn vị theo `weightUnit` / `volumeUnit` (tấn ⇒ kg…) |
| `TMSGoodItem` (`lgc_tms_good_item`) | `tms_bill_item` | 1-1; `containerNo` trên item dùng đối chiếu cont |
| Sender / Receiver / `stopLocations` (`lgc_tms_bill_stop_location`) | `tms_bill_stop` | §3 |
| `processStatus` PLAN / PENDING / PROCESSING / DONE / CANCELED | `status` | PLAN ⇒ DRAFT, PENDING ⇒ CONFIRMED, CANCELED ⇒ CANCELLED, DONE ⇒ COMPLETED; còn lại để roll-up tự tính từ chặng |
| `lgc_fleet_vehicle_trip_goods_tracking` | `tms_freight_unit` + 1 `tms_freight_unit_leg` | 1 tracking = 1 phần tách (`split_source = DEFAULT`), `ref_legacy_id` = id tracking |
| tracking `goods` (`VehicelTripGoods`) | số lượng của phần tách + `chargeable_weight_kg` (2.1) | chép |
| tracking `containerNo`, `sealNo` | `tms_bill_container` + `freight_unit.bill_container_id` | §3.2 |
| tracking `vehicleType` | `required_vehicle_type` (chuỗi) | chép |
| tracking `vehicleTripId` | `leg.trip_id` | qua `tms_trip.ref_legacy_id` |
| tracking `status` NEED_CONFIRM / CONFIRMED / REJECT | `tms_trip.dispatch_status` | gửi / nhận / từ chối |
| tracking `transporterActivity.pickupSuccess` / `deliverySuccess` | `tms_trip_event` PICK / POD, `source = LEGACY` | sinh event ⇒ điểm của chặng xong ⇒ roll-up |
| `lgc_fleet_vehicle_trip` | `tms_trip` | 1-1, `ref_legacy_id` |
| trip `fleetId` | `subcontractor_partner_id` | như `vendorId` ở trên |
| trip `vehicleId`, `driverId` | `vehicle_id`, `transporter_id` | qua `ref_legacy_id` của xe / tài xế — §4.1 |
| `vehicleLabel`, `trailerNumber`, `vehicleType`, `driverFullName`, `mobile`, `identificationNo` | `vehicle_plate`, `trailer_no`, `vehicle_type`, `driver_name`, `driver_phone`, `driver_id_no` | **chép thẳng** — khớp quyết định "bản chụp" |
| `planStartTime/EndTime`, `actualStartTime/EndTime`, `estimate/actualDistanceInKm` | cột tương ứng | chép |
| `taskStatus` PLAN / SUBMITTED_PLAN / TRANSPORTING / DONE | `status` | PLAN ⇒ PLANNED, SUBMITTED_PLAN ⇒ DISPATCHED, TRANSPORTING ⇒ IN_TRANSIT, DONE ⇒ COMPLETED (+ khoá); `transporterStatus` NEED_CONFIRM / CONFIRMED / REJECT bổ sung cho `dispatch_status` |
| `lgc_fleet_vehicle_trip_route` | — | **không chuyển**: chỉ có nhãn + địa chỉ, không có location id; `tms_trip_stop` sinh lại từ điểm của chặng |
| `VehicleFleet` | partner (`core_partner` + `core_partner_subcontractor`) | EXTERNAL ⇒ khớp MST / `bfs_one_code`; INTERNAL ⇒ partner tự thân; `region_code`… ⇒ role subcontractor |
| `Vehicle`, `Transporter` | `tms_fleet_vehicle`, `tms_fleet_transporter` (+ `owner_partner_id`) | `owner_partner_id` = partner của `fleetId` cũ |

## 3. Quy tắc dựng điểm dừng và container / Stops and containers

### 3.1 Điểm dừng / Stops

Theo constructor `VehicleTripGoodsTracking(TMSBill)` (`VehicleTripGoodsTracking.java:300-335`):

| Loại | Sender | Receiver | Tracking |
|---|---|---|---|
| Nhập FCL | **PICKUP** (cảng — lấy cont hàng) | **DELIVERY** (kho khách) | `returnContainerLocation` ⇒ **EMPTY_RETURN** |
| Xuất FCL | **PICKUP** (kho khách — đóng hàng) | **DELIVERY** (cảng — hạ hàng) | `pickupContainerLocation` ⇒ **EMPTY_PICKUP** |
| LCL / Air / nội địa | PICKUP | DELIVERY | — |
| Mọi loại | `stopLocations` (theo `displayOrder`) ⇒ điểm giữa, `purposeType` ⇒ `stop_type` (bảng tra, giá trị `unverified`) | | |

- `senderPartnerAddressId` / `receiverPartnerAddressId` / `partnerAddressId` ⇒ `tms_bill_stop.partner_location_id` (→ `core_partner_location`, qua `ref_legacy_id` nếu partner-master có; `unverified`).
- Điểm dừng dedupe theo `locationId`. Tracking có địa chỉ giao / trả **khác bill** ⇒ thêm điểm vào bill + gán `tms_bill_container.delivery_stop_id` / `return_stop_id` (2.1) cho cont của tracking đó.
- Chặng của tracking = các điểm trên, theo thứ tự EMPTY_PICKUP → PICKUP → (giữa) → DELIVERY → EMPTY_RETURN.

### 3.2 Container

Legacy có **3 nguồn** số cont: `ForwarderTransport.containerNo` (chuỗi, có thể nhiều số) + `containerQty`, `TMSGoodItem.containerNo`, `tracking.containerNo` / `sealNo`.
- Nguồn chính = **tracking** (mỗi tracking FCL ≈ 1 cont); thiếu thì tách chuỗi của bill.
- Loại cont: `truckType` / `TMSGoodItem.containerType` ⇒ `core_unit` theo mã.
- Số cont sai check digit ISO 6346 ⇒ **nhập kèm cờ cảnh báo**, không chặn (khác app: app chặn bằng `BILL_CONTAINER_CHECK_DIGIT`).

## 4. Lỗ hổng cần xử lý / Gaps

| # | Lỗ hổng / Gap | Hướng xử lý / Fix |
|---|---|---|
| 4.1 | Seed xe / tài xế v2 (80 xe BEETRAN, 148 tài xế) **không có `ref_legacy_id`** | thêm cột vào `tms_fleet_vehicle` / `_transporter`; khớp theo biển số chuẩn hoá / CCCD; không khớp ⇒ tạo mới |
| 4.2 | Tài khoản (salesman, responsible, coordinator) id legacy ≠ `core_account` | bảng đổi id theo username / email; không khớp ⇒ chỉ giữ tên (`*_full_name`) |
| 4.3 | Địa chỉ gõ tay không có `locationId` (sender / receiver / tracking) | **Dev chốt 2026-12-15:** tạo `core_location` ở trạng thái **DRAFT (cần verify)**. Thêm `core_location.verify_status` VARCHAR(20) NOT NULL DEFAULT `VERIFIED` (`DRAFT` / `VERIFIED`); migrate tạo từ địa chỉ + lat/lng, dedupe theo địa chỉ chuẩn hoá; bill / chuyến có điểm DRAFT hiện cờ cảnh báo; người quản lý danh mục verify (bổ sung tỉnh / phường, toạ độ) hoặc gộp vào location đã có. Dùng chung cho địa chỉ gõ mới ở "+ Bill nhanh". Thay đổi bảng `core_location` thuộc module core — change riêng. |
| 4.4 | Đơn vị chữ (`weightUnit`, `volumeUnit`, `quantityUnit`, `volumeAsText`) | bảng đổi đơn vị; không đổi được ⇒ giữ số gốc + ghi `note` |
| 4.5 | Không có event cho lấy / trả rỗng; chỉ có `pickupSuccess` / `deliverySuccess` | bill đã DONE ⇒ coi như đã trả rỗng (`empty_returned_at` = `actualEndTime`); bill đang chạy ⇒ để mở |
| 4.6 | Ghép chuyến / trả hộ (`isCombine`, `combinedShippingPaidByBillId`) | ghép chuyến: nhiều chặng cùng `trip_id` (đã hỗ trợ); phần ai trả tiền ⇒ `tms-charge` |
| 4.7 | Chi phí: `tmsBillFee`, `selling/buying/logistics/lolo/driverSalaryCharge`, `fees`, dầu | **chưa có bảng đích** — giữ ở legacy (chỉ đọc) tới khi có `tms-charge` |

**Không chuyển / Not migrated:** token in / chuyến, `messageId`, `documentSetId` (chứng từ — module sau), cờ webhook / BFS (`bfsHbl`, `bfsPodUploaded*`, `vendorBillCode`), `log`, GPS report, `lgc_fleet_vehicle_trip_route`.

## 5. Chiến lược / Strategy

1. **Master trước**: partner (đã có `ref_legacy_id` trong partner-master), partner tự thân, location (`core_location.ref_legacy_id`), xe / tài xế (§4.1), tài khoản (§4.2).
2. **Bill đang mở** (PLAN / PENDING / PROCESSING) chuyển đầy đủ lúc cutover, kèm tracking + chuyến + event sinh từ `pickupSuccess` / `deliverySuccess`.
3. **Lịch sử** (DONE / CANCELED): chuyển dạng COMPLETED / CANCELLED, khoá, không chi phí — hoặc để legacy chỉ đọc (cần dev chốt theo nhu cầu báo cáo).
4. Script `tms-legacy-import`: idempotent theo `ref_legacy_id`, chế độ **dry-run** + báo cáo lỗi từng dòng + đối soát số lượng (bill / tracking / chuyến / cont / tổng kg) trước và sau.
5. Chạy song song 2 hệ thống tới khi có `tms-charge`, BFS One, webhook thầu.

Nguồn chiến lược (đã dẫn trong design `tms-bill-trip.md` §11): SAP migration chỉ chuyển chứng từ mở; các playbook chuyển TMS (NuvoCargo, BrokerPro, GoFreight, Locus).

## 6. Câu hỏi mở / Open questions

- §5.3: lịch sử — chuyển vào v2 hay để legacy chỉ đọc?
- Giá trị `purposeType` của stop location.
- Số lượng bill / tracking / chuyến và tỉ lệ dữ liệu thiếu location / cont sai — dev đồng ý cho quyền đọc DB legacy / dump (2026-12-15), chờ thông tin kết nối.

## 7. Pilot — công ty 63 (BEE VN TRAN), 500 bill đầu theo id / Company 63 pilot

Đo trên DB local `datatp_tms_db` (bản tới 2026-11-13), **chỉ đọc** (`default_transaction_read_only=on`), ngày 2026-12-15.
EN: measured read-only on the local legacy copy (data up to 2026-11-13) on 2026-12-15.

### 7.1 Phạm vi / Scope

`SELECT * FROM lgc_tms_bill WHERE company_id = 63 ORDER BY id LIMIT 500` ⇒ id **239045 → 275608**, tạo 2026-01-30 → 2026-04-21. Công ty 63 có tổng **5.905** bill (tới id 393015).
EN: the first 500 of 5,905 company-63 bills, ids 239045–275608, created 2026-01-30 to 2026-04-21.

### 7.2 Hồ sơ dữ liệu / Data profile

| Mục / Item | Số đo / Measured | Ý nghĩa cho migrate / Meaning |
|---|---|---|
| `type` | 500 FORWARDER, 0 IMS | không phải lọc / nothing to skip |
| `mode` (ForwarderTransport) | IMPORT_FCL 229 · EXPORT_FCL 163 · IMPORT_LCL 29 · DOMESTIC_LCL 27 · EXPORT_LCL 21 · DOMESTIC 12 · IMPORT_AIR 11 · EXPORT_AIR 6 · DOMESTIC_FCL 2 | đủ mọi loại ⇒ pilot phủ hết 9 luồng / covers every flow |
| `process_status` | PLAN 481 · DONE 18 · PROCESSING 1 | **không tin được**: bill 1–4/2026 vẫn PLAN dù chuyến DONE ⇒ suy trạng thái từ chuyến (§7.4) |
| FCL: số cont / bill | 1 bill = 1 cont (`containerQty` = 1, 387/394) | bên này đã **tách bill theo cont** ⇒ 1 bill → 1 cont → 1 phần tách |
| Số cont | 364 đúng định dạng · 1 sai · **40 bill FCL chưa có số cont** | sai ⇒ nhập kèm cờ; thiếu ⇒ cont không số (`missing_info`) |
| `quantity` FCL > 1 | 5 bill (27 PALLETS, 319 CARTONS) | đó là số kiện, không phải số cont ⇒ chuyển thành dòng hàng |
| Điểm dừng `lgc_tms_bill_stop_location` | **0 dòng** | chỉ có sender / receiver ⇒ mỗi bill 2 điểm |
| `warehouseId` | trùng `receiver_location_id` (~380 bill) | không thêm điểm; chỉ dùng thay khi receiver rỗng |
| Địa chỉ không có location | sender 17 · receiver 46 (có chữ, không id); rỗng hẳn: sender 33 · receiver 8 | 63 location **DRAFT** (§4.3); rỗng ⇒ `missing_info` |
| Partner address id | thiếu 269 (sender) · 232 (receiver) | `partner_location_id` để NULL, không chặn |
| Khách hàng | 82 khách, **71 bill không có `customer_id`** (chỉ có tên) | 71 bill ⇒ tra partner theo tên / tạo DRAFT, hoặc nhập không khách + `missing_info` |
| Thầu | 492 bill `vendor_id` = 209 "BEE TRANS", 7 chỉ có tên, 1 rỗng | xem §7.3 — chính là đội nhà |
| Hãng tàu (`carrier_id`) | 0 | không chuyển CARRIER |
| Tracking | 481 (1 tracking / bill), 19 bill chưa có; 18 REJECT (không có chuyến) | 481 phần tách; REJECT ⇒ bỏ chặng, phần tách quay về OPEN |
| Địa chỉ trên tracking, cont trên tracking | 0 | điểm lấy / giao lấy từ bill; **không có trả rỗng / lấy rỗng** |
| Chuyến | 421, mỗi chuyến **đúng 1 bill**, cùng công ty 63 | không có ghép chuyến trong mẫu |
| Xe / tài xế trên chuyến | xe: 415 FK · 2 gõ tay; tài xế: 324 FK · 90 gõ tay; 63 xe, 55 tài xế | bản chụp chép thẳng (D21) |
| `plan_start_time` chuyến | **419 / 421 rỗng** | ngày chuyến = `delivery_plan` của bill (rỗng 2) |
| `pickup_success` / `delivery_success` | 9 tracking có cả hai | 9 cặp event PICK / POD thật; còn lại không có event |
| Đơn vị | `40´DC`, `20´DC`, `carton`, `PK`, `CN`, `PALLET`, `KGM`, `CBM`… (chữ, có dấu `´`) | bảng đổi đơn vị (§4.4); loại cont lấy từ `truck_type` (40DC 269, 20DC 106…) |

### 7.3 Phát hiện quan trọng / Key findings

1. **Thầu "BEE TRANS" là đội nhà.** `lgc_fleet_vehicle_fleet` 498 "BEE TRANS" có `fleet_resource = INTERNAL_COMPANY`, và toàn bộ 421 chuyến thuộc đội này (hoặc không có đội). ⇒ `subcontractor_partner_id` của bill / chuyến = **partner tự thân** của công ty 63 (D19).
   EN: "BEE TRANS" is the company's own fleet, so bills and trips map to the self partner.
2. **Liên kết `vendor_id` 209 → `lgc_tms_partner` 7125 bị sai**: partner 7125 là "SIKA" (mã thuế ghi "TIÊN SA-HÒA CẦM"). ⇒ **không** đi qua `vendor → tms_partner`; nhận đội nhà theo `fleet_resource` / `vendor_full_name`.
   EN: vendor 209 points to an unrelated partner ("SIKA"), so the vendor link must not be followed.
3. **Trạng thái legacy không phản ánh thực tế** (bill vẫn PLAN, chuyến `task_status` DONE, `transporter_status` NEED_CONFIRM 406).
   EN: legacy statuses are stale, so status must be derived from trips.
4. **Mẫu 500 bill đều là lịch sử** (1–4/2026). Theo assumption B (lịch sử để legacy) thì khi cutover chúng **không** được chuyển ⇒ pilot này là **chạy thử script vào DB dev**, không phải cutover.
   EN: all 500 are history, so under option B this pilot is a dev rehearsal, not cutover.

### 7.4 Ánh xạ cho công ty 63 / Mapping for company 63

| v2 | Lấy từ / From | Quy tắc / Rule |
|---|---|---|
| `tms_bill` | `lgc_tms_bill` + `ForwarderTransport` | `ref_legacy_id` = id; `mode` ⇒ direction + load type; `hwb_no` (426) / `booking_code` (19) ⇒ ref; `delivery_plan` ⇒ ngày kế hoạch; `planned_subcontractor_partner_id` = partner tự thân |
| `tms_bill_stop` | sender / receiver | PICKUP = sender, DELIVERY = receiver; location id có ⇒ dùng; chỉ có chữ ⇒ location DRAFT; rỗng ⇒ bỏ điểm + `missing_info` |
| `tms_bill_container` | `ft.container_no` + `truck_type` | FCL: 1 cont / bill; sai định dạng ⇒ cờ; chưa có số ⇒ cont trống số |
| `tms_bill_item` | quantity / weight / volume | LCL / Air / nội địa và 5 bill FCL có số kiện |
| `tms_freight_unit` + leg | tracking (hoặc mặc định nếu chưa có) | 481 tracking ⇒ 481 phần tách; 19 bill không tracking ⇒ phần tách mặc định, chặng OPEN |
| `tms_trip` | `lgc_fleet_vehicle_trip` | `ref_legacy_id`; bản chụp `vehicle_label` / `driver_full_name` / `mobile` / `trailer_number`; FK xe / tài xế qua bảng đổi id (§4.1); thầu = partner tự thân; ngày = `plan_start_time` ⇒ `delivery_plan` |
| `tms_trip_event` | `pickup_success` / `delivery_success` | 9 cặp PICK / POD |
| Trạng thái / Status | suy ra | REJECT ⇒ chặng huỷ, phần tách OPEN · có event POD ⇒ DELIVERED · chuyến DONE không event ⇒ **assumption:** COMPLETED khoá (lịch sử) · không chuyến ⇒ OPEN |

### 7.5 Kế hoạch chạy / Run plan

| Bước | Việc / Work | Đầu ra / Output | Phụ thuộc |
|---|---|---|---|
| 0 | Script trích xuất 500 bill → file JSON / CSV staging (chỉ đọc) | `pilot-c63-extract` | ngay được |
| 1 | Danh mục: partner tự thân c63; 82 khách → `core_partner` theo `ref_legacy_id`; 63 xe + 55 tài xế → `owner_partner_id` = tự thân; ~90 location + 63 DRAFT | báo cáo khớp / tạo mới | partner 2.1 trên `ai/partner` |
| 2 | **Dry-run** biến đổi: chạy toàn bộ quy tắc §7.4, không ghi v2; xuất lỗi từng dòng | `dry-run-report.csv` | WP0 `tms-bill-trip` (schema v2) |
| 3 | Làm sạch: 71 bill thiếu khách, 41 địa chỉ rỗng, 40 FCL thiếu số cont, 1 số cont sai, đơn vị chữ | danh sách cho CS sửa / quy tắc mặc định | bước 2 |
| 4 | Import vào DB dev `of1_tms` (có thể drop), idempotent theo `ref_legacy_id`; chạy 2 lần để xác nhận không trùng | DB dev có 500 bill | bước 3 |
| 5 | Đối soát: số bill / cont / phần tách / chuyến / event, tổng kg; mở 10 bill mẫu (mỗi `mode` ≥ 1) trên UI | biên bản đối soát | bước 4 |

**Kỳ vọng đối soát / Expected reconciliation:** 500 bill · ~394 cont (364 có số) · 500 phần tách · 481 chặng có lịch sử tracking (18 huỷ) · 421 chuyến · 18 event (9 PICK + 9 POD).
EN: the five steps go extract → master data → dry run → clean-up → import into the droppable dev DB → reconcile counts and spot-check 10 bills. Steps 1–2 depend on the partner 2.1 changeset and WP0 of `tms-bill-trip`; step 0 can run now.

**Assumption:** bill lịch sử có chuyến DONE nhưng không có event ⇒ COMPLETED khoá. Chờ dev xác nhận.
