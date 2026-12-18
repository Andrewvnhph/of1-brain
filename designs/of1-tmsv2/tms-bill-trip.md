# Design — Bill → Phần tách → Chặng → Chuyến xe (mô hình điều phối vận tải of1-tms v2) — rev 2.1

> Brainstorm: `brainstorms/of1-tmsv2/tms-bill-trip.md` (TODO dev 2026-12-11). Slug `tms-bill-trip`.
> Repo đích: `/c/OF1/of1-tms-platform/of1-tms/` (module `core` cho migration, module `tms` cho nghiệp vụ, `webui/tms`).
> Legacy tham chiếu: `/c/OF1/of1-platform/of1-tms/module/tms/{bill,ops}`, `webui/tms/src/app/logistics/`.
> Sơ đồ: `tms-bill-trip-er-diagram.html` · artifact https://claude.ai/artifact/LUAfBov1Pa1s3uFGvxy2cZ
>
> **rev 2.1 (2026-12-15)** gộp các quyết định dev 2026-12-14/15 — xem **§4.1** (thay thế D5, D6, D11 và phần loại xe của §5).
> Migrate legacy: `research-tms-legacy-migration.md` (TODO riêng `tms-legacy-sync`).
>
> **Theo rule (2026-12-15):** §7 / §8 viết lại theo `rules/backend.md` + `rules/frontend.md` — quyền app + `AppOp` (`TmsApps`), chữ ký `ClientContext, ICompany`, SQL Groovy + `queryForListCamel`, mã lỗi + `errorMessages.ts`, xem chéo công ty không `include_children`, 7 màn theo 14 rule FE (§14 thêm 2026-12-16: ô app trên màn Ứng dụng).
> **Đối chiếu rule 2026-12-16 (sau khi `ai/partner` + `sql-map-record` vào develop):** dòng SQL là `SqlMapRecord` + getter có kiểu, `var` chỉ khi vế phải lộ kiểu (§7.4); changeset nằm ở `module/core` và **seed app bằng changeset** + `TmsAppsSeedIT` (§7.6 — trước ghi sai "không cần changeset"); guard đối tác `TmsPartnerRoleGuard` (§7.7); list chọn trong popup `type="select"` (§8).
>
> **rev 2 (2026-12-11)** sửa theo review độc lập (2 CRITICAL, 7 HIGH) và đối chiếu hành vi thật của legacy (§2.3).
> Q1–Q5 được AI chốt theo bằng chứng (§9); dev xem lại trước khi code.
> EN: rev 2 applies the independent review and the legacy usage evidence; Q1–Q5 are settled by evidence, pending the dev's review.

## 0. Tóm tắt / TL;DR

| Lớp / Layer | Legacy | v2 | Tương đương / Equivalent |
|---|---|---|---|
| Đơn khách book | `lgc_tms_bill` (~121 cột + 6 embedded) | **`tms_bill`** + `tms_bill_stop`, `tms_bill_container`, `tms_bill_item` | SAP Forwarding Order · OTM Order Base |
| Phần tách (1 xe / 1 cont) | `lgc_fleet_vehicle_trip_goods_tracking` (~118 cột, có chi phí) | **`tms_freight_unit`** | SAP Freight Unit · OTM Order Release |
| Chặng (đoạn giao cho 1 chuyến) | không có — tracking gắn thẳng 1 trip | **`tms_freight_unit_leg`** + **`tms_freight_unit_leg_stop`** | SAP FU Stage · OTM Order Movement |
| Chuyến xe | `lgc_fleet_vehicle_trip` (~92 cột) + `_route` | **`tms_trip`** + `tms_trip_stop` + `tms_trip_event` | SAP Freight Order · OTM Shipment |

**Ý chính rev 2 / Core ideas:**
1. **Chặng = danh sách điểm dừng có thứ tự** (`tms_freight_unit_leg_stop`), không phải cặp from/to.
   - Mặc định **1 chặng / phần tách**, đi qua mọi điểm của phần tách (cảng → kho → depot), như legacy 1 tracking.
   - Cần chạy trả rỗng bằng xe khác hoặc ngày khác ⇒ `splitLeg` tại 1 điểm thành 2 chặng.
   - Sửa CRITICAL #1: không mất điểm giao kho.
2. **Mỗi điểm của chặng tự "xong"** khi có event đúng loại: PICKUP ← `PICK/LOAD`, DELIVERY ← `POD/UNLOAD`, EMPTY_PICKUP ← `PICK/GTOT` rỗng, EMPTY_RETURN ← `DROP/GTIN` rỗng.
   - Phần tách có 2 mốc tách biệt: **đã giao hàng** (mọi DELIVERY xong) và **đã trả rỗng**.
   - Bill `DELIVERED` chỉ dựa vào hàng; trả rỗng không chặn (sửa CRITICAL #2 + HIGH roll-up).
3. **Thầu dự kiến** trên bill (override theo phần tách); **thầu thực tế = bên ta trả tiền** trên chuyến; xe / tài xế thật của thầu = FK hoặc chữ nhập tay (legacy làm vậy).
4. Chặng có `FAILED` (giao không được ⇒ `redeliver` sinh chặng mới) và `CANCELLED` (không cần nữa, vd street turn bỏ trả rỗng).
5. **Street turn (RU)**: `tms_bill_container.round_use_from_container_id` nối cont xuất với cont nhập; chặng trả rỗng của cont nhập bị huỷ.
6. Chi phí thu/chi + chia chi phí chuyến gộp = change **`tms-charge`** — **bắt buộc trước khi thay legacy** (§11).

EN: a leg is an ordered list of stops (one leg per unit by default, split on demand); each leg stop completes on its own event type; cargo delivery and empty return are separate milestones; the planned subcontractor sits on the bill, the paid one on the trip; failed and cancelled legs exist; street turns link containers; charges are a separate change that must land before go-live.

## 1. Mục tiêu / Goal

1. Lưu đơn khách book đủ thông tin nghiệp vụ VN: số file, khách, ngày dự kiến, điểm giao/nhận, depot lấy/trả rỗng, Nhập/Xuất/Nội địa, Air/LCL/FCL, cân/kiện/khối, container/chì, hãng tàu/bay, thầu phụ và loại xe dự kiến.
   EN: store the full Vietnamese booking.
2. Tách đơn thành nhiều phần tách: theo container, nhân bản n phần, hoặc theo điểm giao.
   EN: split by container, by n copies or by delivery stop.
3. Gộp chặng của nhiều bill / nhiều khách lên 1 chuyến; legacy làm việc này hằng ngày.
   EN: consolidate legs of many bills and customers onto one trip, as legacy does daily.
4. Phân biệt thầu dự kiến và thầu thực tế, không ghi đè nhau.
   EN: keep planned and actual subcontractor apart, never overwritten.
5. Theo dõi event, tự suy ra trạng thái; xử lý giao thất bại, street turn, khoá chuyến.
   EN: derive statuses from events; handle failed delivery, street turns and trip lock.
6. Sửa các điểm yếu legacy (§2.2).
   EN: fix the legacy weaknesses in §2.2.

## 2. Legacy

### 2.1 Mô hình hiện tại / Current model

```
lgc_tms_bill (1) ──< lgc_fleet_vehicle_trip_goods_tracking (n) >── (1) lgc_fleet_vehicle_trip ──< lgc_fleet_vehicle_trip_route
   │  embedded: customer, sender, receiver, goods, bookingForwarder          │ embedded: goods, transporterActivity,
   │  1-1: forwarder_transport (mode, cont, seal, carrier, vendor, truckType)│   selling/buying/logistics/lolo/driverSalary charge
   │  1-1: bill_fee ──< cost_item (refEntityId → tracking, không FK)        └──< lgc_tms_shipment_fee
   └──< stop_location (không nối với tracking / route)
```

### 2.2 Điểm yếu (có dẫn chứng) / Weaknesses (with evidence)

Đường dẫn: `OPS` = `module/tms/ops/src/main/java/cloud/datatp/ops/`, `BILL` = `module/tms/bill/src/main/java/cloud/datatp/tms/bill/`.
`VTGTLogic` = `OPS/trip/VehicleTripGoodsTrackingLogic.java`, `VTGTSaveLogic` = `OPS/trip/VehicleTripGoodsTrackingSaveLogic.java`.

| # | Điểm yếu / Weakness | Bằng chứng / Evidence | Hướng sửa v2 / v2 fix |
|---|---|---|---|
| W1 | Không có FK; repo không lọc `company_id` | `VehicleTripGoodsTrackingRepository.java:19-33` | FK thật, `CompanyEntity`, repo `…AndCompanyId` |
| W2 | Lưu nhãn thay id; tìm xe theo **chuỗi biển số**, lấy dòng đầu | `TMSBotUpdateVehicleTripInfoEventHandler:121-134`, `VehicleTripLogic:388` | FK; chữ chỉ cho xe/tài xế ngoài danh mục (D6) |
| W3 | Thầu 3 nơi; `updateVendor` ghi đè fleet của **mọi** trip của bill | `VehicleTripLogic:567`; mặc định từ bill khi trip trống `VTGTLogic:816-817` | Dự kiến / thực tế tách bạch, không ghi đè (D5) |
| W4 | Copy bill→tracking bị lệch; tracking-grid ghi ngược đè bill | constructor `VehicleTripGoodsTracking.java:300-336`, `syncDeliveryPlanWithTMSBills:257`, `VTGTSaveLogic.applyTMSBillUpdate:165-190` | Không copy; phần tách chỉ giữ phần riêng |
| W5 | Container là chuỗi 4096 + `containerQty`; không unique | `TMSBillForwarderTransport.java:106-113`, `VTGTLogic:873,923-926` | 1 dòng / cont (D3) |
| W6 | Stop của bill không nối tracking/route; depot chỉ ở tracking | `TMSBill.java:205-207`, `VTGTLogic:937-943` | Chặng = danh sách bill stop (D4) |
| W7 | Trạng thái bill set tay; pickup của 1 tracking đánh dấu cả bill | `TMSBillModel.java:229`, `TMSBotSyncBillActivityEventHandler` | Roll-up (D8) |
| W8 | Chi phí nhúng nhiều lớp, sync 2 chiều; `approveActualCost` xoá và dựng lại cost item; tổng có / không thuế lệch | `VehicleTripGoodsTracking.java:438-581`, `TMSBill.java:348` vs `TMSBillFee.caculateCost:208`, `VTGTLogic:1424-1518` | `tms-charge` (§6) |
| W9 | 11 cờ `update*` + `@Transient`; handler lọc cờ luôn `false` | `VehicleTripGoodsTrackingModel:244-263`, `TMSBotSyncTrackingChargeEventHandler` | RPC theo lệnh nghiệp vụ |
| W10 | Race tạo trùng tracking (khoá `FOR UPDATE` bị comment) | repository `:28` | Khoá bill khi split (D14) |
| W11 | Phát event GPS **trước** khi save; hàm đọc lại tạo trip | `VehicleTripLogic:266-270`, `:361-375` | Roll-up đồng bộ; query không side effect |
| W12 | Bug: so `Long` bằng `==`; `genCodeWithDateTimeId` bỏ kết quả `replace`; `recalculateProfit()` rỗng | `VTGTLogic:1160`, `VehicleTripGoodsTracking.java:349-350, 433-436` | Viết lại, có test |
| W13 | Xem chéo công ty là **tính năng thật** (`224c33aa15`) nhưng backend tin `companyId` client gửi | `VTGTLogic:836-843`, `UIVehicleTripGoodsTrackingList.tsx:4663-4741` | Giữ tính năng, kiểm quyền RBAC ở server (D15) |
| W14 | Bảng quá rộng; ~60 dòng cột comment "remove" | `TMSBillFee:88-181` | Tách bảng con |
| W15 | Thời gian lưu chuỗi (`time` "HH:mm", `etaCutOffTime`) | `TMSBill.java:159,412-422` | `TIMESTAMPTZ` (D10) |
| W16 | Gỡ tracking cuối thì tự xoá trip | `VTGTLogic:1069-1074` | Chuyến rỗng được giữ |

### 2.3 Cách legacy được dùng thật / How legacy is actually used (đối chiếu code + UI + git, 2026-12-11)

Nguồn: agent đọc code / UI / lịch sử git, không truy cập DB. Đường dẫn UI: `webui/tms/src/app/logistics/`.
EN: from code, UI and git history; no database access.

| Chủ đề | Bằng chứng | Hệ quả cho v2 |
|---|---|---|
| Thầu thực tế = bên trả tiền | Cost item mua lấy `tmsPartnerId = trip.fleetId` (`VTGTLogic:1471-1473`); report thầu `COALESCE(trip.fleet_id, bill.vendor_id)` (`TMSBillVendorReportSql.groovy:35-42`). Thầu A có tenant riêng, tự điều xe, đẩy ngược biển số / tài xế dạng chữ (`TMSTripWebhookPlugin.java:95-107`) | Q1: 1 cột thầu trên chuyến = bên trả tiền |
| Container: 1 tracking cảng → khách → depot | `pickupContainerLocation` / `returnContainerLocation` trên tracking (`VehicleTripGoodsTracking.java:166-199`); UI cột "Điểm Lấy Cont" / "Điểm Trả Cont" (`UIVehicleTripGoodsTrackingList.tsx:1521,1552`); không có chặng rỗng riêng | Q2: mặc định 1 chặng, tách khi cần |
| Gộp chuyến nhiều bill / khách hằng ngày | `combineVehicleTripGoodsTrackings` không kiểm khách (`VTGTLogic:1113-1170`); nút Combine Trip; "Nguyên chuyến" / "Kết hợp"; chi phí chia theo `totalFileOnTrip` | Q3: cho gộp tự do; chia chi phí ở `tms-charge` |
| Xe / tài xế thầu nhập tay | `allowUserInput` 37 chỗ / 10 màn; webhook thầu chỉ điền chữ | Q4: cho nhập tay |
| Tách | Nhân bản 2/3/4 dòng rồi sửa tay số lượng, cảnh báo vượt tổng (`UISplitGoodsTrackingList.tsx:168-184, 294-333`); không tách theo cont / loại xe | v2: `BY_CONTAINER`, `BY_COPIES`, `BY_DELIVERY_STOP`; bỏ `BY_VEHICLE_CAPACITY` |
| Nhiều điểm giao | Stop ở bill (`purposeType` CollectGoods / ReturnGoods); gán điểm cho từng xe = gõ chữ | Chặng chọn tập điểm của mình (D4) |
| Street turn | "RU" — `TMSRoundUsed` (Chưa RU / RU Thành Công), viết lại 11/2026 (`95f7823a4f`) | Liên kết cont nhập ↔ cont xuất (D16) |
| Giao thất bại | Không có trạng thái giao lại; `REJECT` = điều vận từ chối trước khi chạy | Chặng `FAILED` + `redeliver` (D9) |
| Khoá chuyến | Chuyến DONE ⇒ `LOCKED` (`VehicleTripLogic:113-115`); mở khoá đồng bộ lại bill thầu | Có trong v1 (D17) |
| Tính năng phải có để thay legacy | Chi phí theo tracking (~112 commit), BFS One (~128), webhook / portal thầu (~52), tách + gộp, khoá chuyến | §11 lộ trình |
| Hoãn được | Zalo (gửi PIC, không gửi tài xế), dầu / lương tài xế, EDI Goertek; không có chấm công | change sau |

## 3. Nghiên cứu / Research

| Hệ thống / System | Đơn khách | Đơn vị tách | Chuyến | Chặng / điểm dừng | Thầu dự kiến vs thực tế | Chi phí |
|---|---|---|---|---|---|---|
| **SAP TM** | Forwarding Order | **Freight Unit** (rule FUB tách/gộp) | **Freight Order** (xe, tài xế, carrier, stop, event) | FU có nhiều **stage**; mỗi stage vào FO khác, carrier khác; kéo/trả rỗng là stage riêng | Carrier trên FO (tay / optimizer / tender) | FWSD ↔ FSD, **cost distribution** FO → FU/FWO |
| **Oracle OTM** | Order Base | **Order Release** (+ Order Movement theo chặng) | **Shipment** + Shipment Stop | Order Release With Stops (seq 10, 20…) | Tender accept / decline / retender | Buy vs Sell shipment; **allocation rule** |
| **D365 SCM** | Sales/Transfer order | Load lines → Shipment | **Load** | Route plan: **carrier theo segment** | Rate route workbench | Freight bill phân bổ về đơn; đối soát |
| **PortPro** (drayage) | Load | Container move | Move gán tài xế | Event pick, deliver, drop, hook, return | — | `unverified` |
| **CargoWise** | Shipment | Consol | Transport booking | `unverified` | `unverified` | `unverified` |
| **UN/CEFACT MMT RDM** | Consignment | Consignment Item | Logistics Transport Movement | EDIFACT 8051: 10 / 20 / 30 | — | — |
| **DCSA** | — | — | — | Event thiết bị `GTOT`, `GTIN`, `PICK`, `DROP`, `STUF`, `STRP`, `LOAD`, `DISC` + empty/laden; `ARRI` / `DEPA` là transport-call event | — | — |

Nguồn / Sources:
- SAP TM:
  - Freight unit building: https://help.sap.com/saphelp_tm94/helpdata/en/d5/e2145dd06d4b0485565d856785d810/content.htm
  - Creating freight units: https://learning.sap.com/courses/planning-and-execution-in-sap-s-4hana-transportation-management/creating-freight-units
  - Freight order: https://help.sap.com/saphelp_tm94/helpdata/en/f0/759d9fb6ab4468b121c16b186cc8a5/content.htm
  - Container provisioning: https://learning.sap.com/courses/exploring-sap-s-4hana-transportation-management-for-logistics-service-providers/planning-container-provisioning
  - Cost distribution: https://learning.sap.com/courses/charges-and-settlement-in-sap-s-4hana-transportation-management/distributing-freight-costs-1
  - Carrier selection: https://learning.sap.com/courses/planning-and-execution-in-sap-s-4hana-transportation-management/carrier-selection
  - Forwarding settlement: https://help.sap.com/saphelp_tm94/helpdata/en/4f/43d557a58ac024e10000000a44147b/content.htm
  - Freight settlement: https://help.sap.com/saphelp_tm90/helpdata/en/2f/90ba3c7a8540e59f5ca0959d82e994/content.htm
- Oracle OTM:
  - Order release: https://docs.oracle.com/en/cloud/saas/transportation/25c/otmol/planning/order_manager/or_edit.htm
  - Splittable releases: https://docs.oracle.com/en/cloud/saas/transportation/24c/otmol/planning/order_manager/is_splittable_on_order_release.htm
  - Order release stops: https://docs.oracle.com/en/cloud/saas/transportation/24c/otmol/planning/order_manager/or_stops.htm
  - Order movement: https://docs.oracle.com/en/cloud/saas/transportation/25c/otmol/configuration/setting_up_otm/transport_planning.htm
  - Buy vs sell: https://docs.oracle.com/en/cloud/saas/transportation/25b/otmol/perspective/buy_vs_sell.htm
  - Allocation: https://docs.oracle.com/en/cloud/saas/transportation/25c/otmol/planning/shipment_manager/order_release_allocation.htm
  - Tender: https://docs.oracle.com/en/cloud/saas/transportation/25b/otmol/planning/shipment_manager/accept_tender.htm
- D365:
  - Release to warehouse: https://learn.microsoft.com/en-us/dynamics365/supply-chain/warehousing/release-to-warehouse-process
  - Multi-stop routes: https://learn.microsoft.com/en-us/dynamics365/supply-chain/transportation/plan-freight-transportation-routes-multiple-stops
  - Freight reconciliation: https://learn.microsoft.com/en-us/dynamics365/supply-chain/transportation/reconcile-freight-transportation-management
- PortPro:
  - Routing templates: https://help.portpro.io/support/solutions/articles/154000221671-what-do-the-available-routing-templates-mean-
  - Load status: https://help.portpro.io/support/solutions/articles/154000222042-overview-of-load-status-definitions
- Standards:
  - UN/CEFACT MMT RDM (not an official UN page): https://cmsdroff.gitbook.io/standards-guide/multi-modal-transport-data-model/overview
  - EDIFACT 8051: https://www.stylusstudio.com/edifact/D02A/8051.htm
  - DCSA event domain: https://api.swaggerhub.com/domains/dcsaorg/EVENT_DOMAIN/3.1.0
  - DCSA Track & Trace: https://dcsa.org/standards/track-and-trace
- Street turn:
  - https://draynow.com/what-is-a-street-turn-and-how-do-they-work/
  - https://www.freightwaves.com/news/maritime-maersk-street-turn-avantida
- `unverified`:
  - data model CargoWise;
  - trạng thái chuẩn SAP TM;
  - ràng buộc carrier cấp order trong OTM.

**Phương án / Options**

| PA | Mô tả | Kết luận |
|---|---|---|
| A | Giữ 3 bảng legacy, dọn cột + FK | ✗ không giải quyết thầu theo chặng, cont chuỗi |
| B1 (rev 1) | 3 lớp + chặng là cặp from/to stop | ✗ mất điểm giữa, chặng không xong (review CRITICAL) |
| **B2 (rev 2)** | 3 lớp + **chặng = danh sách bill stop có thứ tự**; mặc định 1 chặng / phần tách, tách khi cần | ✅ đúng legacy (1 tracking cảng → khách → depot), hỗ trợ đa điểm, hạ bãi, trả rỗng khác xe |
| C | 2 lớp (đơn → chuyến) | ✗ không tách được trước khi có chuyến |

EN: B2 is chosen: a leg is an ordered list of bill stops, one leg per unit by default and split on demand.

## 4. Quyết định / Decisions (rev 2)

- **D1 — Tên.** `tms_bill` / UI "Bill"; `tms_freight_unit` / "Phần tách"; `tms_freight_unit_leg` / "Chặng"; `tms_trip` / "Chuyến xe".
  EN: table and UI names.
- **D2 — Điểm dừng bill** `tms_bill_stop(seq, stop_type, location_id…)`.
  - `stop_type` ∈ `EMPTY_PICKUP`, `PICKUP`, `DELIVERY`, `EMPTY_RETURN`, `CUSTOMS`, `OTHER`.
  - Unique `(bill_id, seq)`.
  - Đổi `seq` khi điểm đã nằm trong chặng đã gán chuyến ⇒ `BILL_STOP_IN_USE`.
  EN: ordered bill stops; reordering a stop used by an assigned leg is rejected.
- **D3 — Container 1 dòng.**
  - `container_type_unit_id → core_unit.id`. Nhóm `truck` chứa cả mã container: `20DC`, `40HC`… (seed `20261201113001`). Không FK theo `name` được vì chỉ có index `UPPER(name)`.
  - Unique `(bill_id, container_no)` khi có số.
  - Sai check digit ISO 6346 ⇒ lỗi `BILL_CONTAINER_CHECK_DIGIT`, trừ khi request gửi `checkDigitOverride = true`.
  - Xoá container đang thuộc phần tách ⇒ `BILL_CONTAINER_IN_USE`.
  EN: one row per container, unit by id, wrong check digits rejected unless overridden, containers in use cannot be deleted.
- **D4 — Chặng = danh sách bill stop có thứ tự.**
  - `tms_freight_unit_leg(freight_unit_id, seq, status, trip_id)`.
  - `tms_freight_unit_leg_stop(leg_id, seq, bill_stop_id, trip_stop_id NULL, done_at NULL, done_event_id NULL)`.
  - **Mặc định**: `split` tạo **1 chặng** chứa mọi bill stop của phần tách, theo `seq` của bill. "Điểm của phần tách":
    - FCL / FTL: mọi điểm.
    - `BY_DELIVERY_STOP`: mọi PICKUP / EMPTY_* + đúng 1 DELIVERY.
  - `splitLeg(legId, atLegStopSeq)`: chặng chưa gán chuyến tách thành 2. Điểm tách thuộc cả 2: chặng 1 kết thúc ở đó, chặng 2 bắt đầu ở đó.
  - `mergeLegs`: gộp 2 chặng liền kề chưa gán.
  - Mọi điểm của 1 phần tách phải nằm trong đúng 1 chặng không huỷ, trừ điểm nối.
  EN: a leg is an ordered list of bill stops; one leg per unit by default; split and merge on demand while unassigned.
- **D5 — Thầu.** *(rev 2.1: thay bằng D19 + D20 — không còn `tms_fleet`)*
  - `tms_bill.planned_subcontractor_partner_id` = thầu dự kiến; `tms_freight_unit.planned_subcontractor_partner_id` = override, NULL = theo bill.
  - **`tms_trip.subcontractor_partner_id` = bên ta trả tiền / đối tác ký** (Q1). ~~Mặc định theo `tms_fleet`~~ ⇒ rev 2.1: theo `owner_partner_id` của xe (D20).
  - Xe / tài xế thật của B ⇒ `vehicle_id` / `transporter_id` hoặc cột chữ `ext_*`.
  - Fleet INTERNAL ⇒ NULL.
  - Không hàm nào tự ghi đè thầu của chuyến khi sửa bill.
  EN: planned on the bill, payee on the trip (editable default from the fleet); real truck and driver by id or free text; never auto-overwritten.
- **D6 — Xe / tài xế.** *(rev 2.1: thay bằng D21 — FK + bản chụp, bỏ `fleet_id` và `ext_*`)* `fleet_id`, `vehicle_id`, `transporter_id` (FK, nullable) **hoặc** `ext_vehicle_plate`, `ext_driver_name`, `ext_driver_phone`, `ext_driver_id_no`.
  - CHECK không có cả `vehicle_id` lẫn `ext_vehicle_plate`.
  - Index `UPPER(REPLACE(ext_vehicle_plate,'-',''))` cho tìm kiếm.
  - Nút "lưu vào danh mục" kiểm unique biển số toàn cục của `tms_fleet_vehicle`.
  EN: vehicle and driver by id or free text, never both; normalised plate index; save-to-master checks the global plate uniqueness.
- **D7 — Điểm dừng chuyến** `tms_trip_stop(trip_id, seq, location_id, stop_type, planned_arrival, actual_arrival, actual_departure)`.
  - Sinh lại khi gán / bỏ chặng: mỗi leg stop ⇒ 1 trip stop theo thứ tự chặng; điểm liền kề cùng `location_id` gộp; `leg_stop.trip_stop_id` trỏ về.
  - Thứ tự người dùng sắp lại được giữ.
  - Chỉ sinh lại khi chuyến `DRAFT` / `PLANNED`.
  - Bảng nối `tms_trip_stop_leg` của rev 1 **bỏ**, vì `leg_stop.trip_stop_id` đã đủ.
  EN: trip stops generated from leg stops; the rev 1 link table is dropped.
- **D8 — Trạng thái (roll-up đồng bộ trong transaction, thứ tự ưu tiên rõ).**
  - Leg stop: `done_at` set bởi event đúng loại:
    - PICKUP ← `PICK` | `LOAD`;
    - DELIVERY ← `POD` | `UNLOAD`;
    - EMPTY_PICKUP ← `PICK` | `GTOT` + empty;
    - EMPTY_RETURN ← `DROP` | `GTIN` + empty;
    - CUSTOMS / OTHER ← `DEPA`.
  - Chặng: `OPEN` (chưa có chuyến) → `PLANNED` (có chuyến chưa chạy) → `IN_TRANSIT` (≥ 1 leg stop xong hoặc chuyến IN_TRANSIT) → `DONE` (mọi leg stop xong). Hai trạng thái thoát: `FAILED`, `CANCELLED`.
  - Phần tách (bỏ qua chặng `CANCELLED`):
    - `cargo_status`: `OPEN` | `PLANNED` | `IN_TRANSIT` | `DELIVERED` (mọi leg stop DELIVERY xong) | `CANCELLED`;
    - `empty_returned_at`: thời điểm leg stop EMPTY_RETURN xong; NULL nếu không có / chưa.
  - Bill (khi ở `CONFIRMED`…`DELIVERED`), xét **theo thứ tự**:
    1. 0 phần tách đang hoạt động ⇒ `CONFIRMED`;
    2. mọi phần tách `DELIVERED` ⇒ `DELIVERED`;
    3. có chặng `IN_TRANSIT` / `DONE`, hoặc phần tách `DELIVERED` ⇒ `IN_TRANSIT`;
    4. có chặng `OPEN` / `FAILED` ⇒ `PLANNING`;
    5. còn lại ⇒ `PLANNED`.
  - Cột hiển thị: `empty_return_pending` = số phần tách còn chờ trả rỗng.
  - Bill set tay: `CONFIRMED`, `COMPLETED` (từ `DELIVERED`), `CANCELLED`.
  - **Ghi `status` bằng JPQL UPDATE không tăng `version`** ⇒ sales sửa bill không bị `CONFLICT` vì điều vận (HIGH review).
  EN: each leg stop completes on its own event type; cargo delivery and empty return are separate; bill status follows a fixed precedence and is written without bumping the version.
- **D9 — Giao thất bại / huỷ chặng.**
  - Event `FAIL` tại 1 trip stop (note bắt buộc) ⇒ chặng `FAILED`.
  - `redeliver(legId)` sinh chặng mới `OPEN` chứa các leg stop **chưa xong** của chặng FAILED.
  - `cancelLeg(legId, reason)` ⇒ `CANCELLED`, chỉ khi chặng chưa có leg stop xong.
  - Chặng FAILED / CANCELLED rời chuyến **giữ nguyên lịch sử**: `trip_id` không đổi, không tính roll-up.
  EN: failed legs spawn a redelivery leg; cancelled legs leave the roll-up but keep their history.
- **D10 — Thời gian** `TIMESTAMPTZ`; khung `requested_pickup_from/to`, `requested_delivery_from/to`; `eta`, `etd`, `cut_off_time`.
  EN: all times are TIMESTAMPTZ.
- **D11 — Không bản sao tên**: join. Ngoại lệ: bản chụp xe / tài xế trên chuyến (D21, rev 2.1).
  EN: names by join; the trip vehicle/driver snapshot is the only exception.
- **D12 — Mã** `BL{yyMM}/{6}`, `FU{yyMM}/{6}`, `TR{yyMMdd}/{4}`; bộ đếm **theo công ty** (bill / chuyến là dữ liệu riêng công ty); dùng lại cơ chế partner M1: advisory lock + upsert `tms_code_seq(company_id, kind, period)`.
  EN: per-company codes, reusing the partner advisory-lock counter.
- **D13 — Tham chiếu ngoài** `external_system_id → core_external_system` + `external_ref`; unique `(company_id, external_system_id, external_ref)`.
  EN: external references via the partner catalogue.
- **D14 — Đồng thời / Concurrency.**
  - `split`, `cancel` bill: khoá bill `PESSIMISTIC_WRITE`.
  - `assignLegs`, `unassignLegs`, `reorderStops`, `splitLeg` (nếu chặng đã gán): khoá trip `PESSIMISTIC_WRITE`.
  - Thứ tự khoá **bill → trip**.
  - `assignLegs`: `UPDATE … SET trip_id=:t WHERE id IN (:ids) AND trip_id IS NULL AND status='OPEN' AND company_id=:cid`; số dòng ≠ số id ⇒ `LEG_ALREADY_ASSIGNED`. Trip khác công ty ⇒ `CROSS_COMPANY`.
  - Header bill / trip: `version` ⇒ `CONFLICT`.
  EN: lock bill then trip; assignment is one conditional company-filtered UPDATE.
- **D15 — Xem chéo công ty** (legacy có thật).
  - `search` nhận `companyIds`; **mỗi** công ty phải nằm trong cây công ty đang làm việc **và** cấp `VIEW` app tương ứng **tại chính công ty đó** (không kế thừa — RBAC đã bỏ `include_children`). Chi tiết §7.3.
  - Ghi chỉ ở công ty hiện tại.
  - Gán chặng chỉ trong cùng công ty.
  EN: cross-company search checked by RBAC on the server; writes and assignment stay in the current company.
- **D16 — Street turn (RU).**
  - `tms_bill_container.round_use_from_container_id → tms_bill_container` (cont của bill nhập, công ty cùng).
  - Khi set: chặng / leg stop EMPTY_RETURN của cont nhập ⇒ `cancelLeg` hoặc bỏ leg stop đó (nếu chặng chưa gán); bill xuất không cần EMPTY_PICKUP.
  - Chi phí RU thuộc `tms-charge`.
  EN: an export container can point at the import container it reuses; the import's empty return is cancelled.
- **D17 — Khoá chuyến.**
  - `tms_trip.locked_at`, `locked_by`. Tự khoá khi `COMPLETED`; `lock` / `unlock` tay (mở khoá cần app `tms.trip_unlock` WRITE — §7.1).
  - Chuyến khoá: không sửa xe / thầu / stop / chặng.
  EN: trips lock on completion or by hand; locked trips are read-only.
- **D18 — Chuyến huỷ** `cancel(tripId)`: chỉ khi chưa có event. Chặng ⇒ `OPEN` (`trip_id = NULL`); chuyến `CANCELLED`.
  EN: trips can be cancelled only before any event; their legs return to OPEN.

### 4.1 Rev 2.1 — quyết định dev 2026-12-14/15 / dev decisions

Nghiên cứu cho từng mục: sơ đồ (artifact) + Summary brainstorm; nguồn chính ghi ở cuối mục.
EN: each item was researched in the brainstorm thread; main sources at the end of this section.

- **D19 — Đội xe nhà = partner tự thân; bỏ `tms_fleet`** (thay D5 / D6 phần đội xe).
  - Mỗi công ty có đúng 1 partner tự thân (`core_partner.own_company`, role SUBCONTRACTOR) — chi tiết `partner.md` §3.4 / §3.4.1.
  - Không còn bảng `tms_fleet` (đội nhà chưa chia nhóm). Xe / tài xế có `owner_partner_id → core_partner`; cấu hình đội (khu vực, điều phối viên…) ở `core_partner_subcontractor`. Cần chia nhóm sau ⇒ thêm bảng nhóm + `team_id` (migration cộng thêm).
  - Giữ 2 role **SUBCONTRACTOR** (nhà xe) và **CARRIER** (hãng tàu / bay / sắt) — không gộp kiểu SAP / OTM (§4.2 thuật ngữ).
  EN: the own fleet is a self partner; `tms_fleet` is dropped and vehicles/drivers point to an owner partner; the two roles stay separate.
- **D20 — Nguồn thầu** (thay D5).
  - Bill / phần tách: `planned_subcontractor_partner_id` **tuỳ chọn**, chọn thẳng partner (có "Đội nhà") — dùng báo thầu sớm, tự điền khi tạo chuyến, cờ lệch thầu (≈ OTM *Buy Service Provider*, nhưng chỉ cảnh báo).
  - Chuyến: `subcontractor_partner_id` = bên ta trả tiền = **thầu thật duy nhất** (chi phí, đối soát). Mặc định = `owner_partner_id` của xe; sửa được khi thầu thuê lại xe thầu khác ⇒ cờ "thầu ≠ chủ xe" (≈ SAP carrier vs executing carrier); xe nhập tay ⇒ bắt buộc chọn; đội nhà ⇒ khoá ở partner tự thân.
  - Thầu chuyến ≠ thầu dự kiến ⇒ cờ lệch thầu (cảnh báo). Sửa bill không bao giờ đổi thầu của chuyến.
  EN: the planned subcontractor is optional and advisory; the trip's subcontractor is the only real one, defaulted from the vehicle owner.
- **D21 — Xe / tài xế trên chuyến = FK + bản chụp** (thay D6, D11).
  - `vehicle_id`, `transporter_id` nullable (NULL = nhập tay); **luôn lưu** `vehicle_plate`, `driver_name`, `driver_phone`, `driver_id_no`, `trailer_no`, `vehicle_type` (chọn danh mục ⇒ chép lúc chọn; gõ tay ⇒ chữ chuẩn hoá). **Không có cột `ext_*`**, bỏ CHECK D6.
  - Index `UPPER(REPLACE(REPLACE(vehicle_plate,'-',''),'.',''))`. Gõ trúng biển số danh mục ⇒ tự gắn FK; nhiều xe khớp ⇒ `TRIP_VEHICLE_AMBIGUOUS`; đội nhà bắt buộc FK (`TRIP_VEHICLE_REQUIRED`).
  - Chọn xe ⇒ tự điền tài xế mặc định, loại xe, rơ-moóc, thầu. SĐT tài xế sửa riêng cho chuyến.
  - "Lưu vào danh mục" tạo xe / tài xế với `owner_partner_id` = thầu chuyến rồi gắn FK (`TRIP_PLATE_EXISTS` nếu trùng).
  - Sửa danh mục không đổi chuyến cũ (như legacy `vehicleLabel` / `driverFullName`).
  EN: optional FKs plus an always-filled snapshot; no ext_ columns.
- **D22 — Loại xe lưu chuỗi** (thay `*_vehicle_type_unit_id`).
  - `tms_bill.planned_vehicle_type`, `tms_freight_unit.required_vehicle_type`, `tms_trip.vehicle_type` VARCHAR(50) (mã `5T`, `40HC`…); picker gợi ý từ `core_unit` nhóm xe. Khớp legacy `truckType` và `tms_fleet_vehicle.vehicle_type`.
  - `assumption`: loại container / đơn vị kiện vẫn `core_unit` theo id (D3).
  EN: vehicle type is a string code.
- **D23 — Sức chở loại xe + đề xuất tách (không tự tách).**
  - Bảng mới `tms_vehicle_type(company_id, code, max_payload_kg, max_volume_cbm, max_length_cm, fill_rate_pct)` khoá theo mã chuỗi (D22).
  - `confirm` bill **tự tạo phần tách mặc định**: FCL 1 / container; còn lại 1 phần tách chứa toàn bộ hàng (như legacy) — `split_source = DEFAULT`.
  - Vượt sức chở loại xe dự kiến ⇒ **cảnh báo + đề xuất tách** (tính khi xem, không lưu): n = max(⌈kg / payload⌉, ⌈CBM / (volume × fill%)⌉); first-fit-decreasing theo dòng hàng (`tms_bill_item.splittable`), không thì chia đều phần dư vào phần cuối; mỗi phần chọn loại xe nhỏ nhất đủ chở; kiện dài ⇒ nâng loại xe. Điều vận **Áp dụng / Sửa / Bỏ qua**; áp dụng ⇒ phần tách `split_source = SPLIT`. Bỏ qua ⇒ thanh tải chuyến báo đỏ khi gán (cảnh báo, không chặn).
  - Tổng hàng bill luôn hiển thị (grid nhóm theo bill, "đã điều x/n", "chưa phân bổ"); tải chuyến tính ra, không lưu.
  EN: confirm creates the default unit; over-capacity raises a computed split suggestion the dispatcher applies; never automatic (dev decision).
- **D24 — Bổ sung phần tách / container / dòng hàng.**
  - `tms_freight_unit`: `chargeable_weight_kg`, `actual_packages`, `actual_weight_kg` (ghi lúc LOAD / POD), `split_source` (`DEFAULT` / `SPLIT`).
  - `tms_freight_unit_item(freight_unit_id, bill_item_id, packages, gross_weight_kg, volume_cbm)` **tuỳ chọn** — dòng hàng nào lên xe nào (LCL / Air).
  - `tms_bill_container.delivery_stop_id`, `return_stop_id` → `tms_bill_stop` (cont giao / trả khác nơi; `BY_CONTAINER` dùng điểm này).
  - `tms_bill_item.splittable` BOOLEAN DEFAULT true, `delivery_stop_id`.
  EN: chargeable and actual quantities, optional item allocation, per-container delivery/return stops.
- **D25 — Chặng: sửa lỗ hổng khi chạy thử 9 luồng.**
  - `GTOT` / `GTIN` **không** cờ rỗng cũng làm xong PICKUP / DELIVERY (lấy / hạ cont hàng ở cảng, kho bay).
  - Roll-up và "đã giao" **bỏ qua chặng FAILED đã có chặng giao lại** (`redelivery_of_leg_id`) — tránh bill kẹt PLANNING.
  - `setLegStops(legId, billStopIds[])`: sửa điểm của chặng chưa gán (giao lại cần thêm điểm lấy lại).
  - `moveLegs(legIds, toTripId)`: chuyển chặng chưa có điểm xong sang chuyến khác, kể cả khi chuyến đang chạy.
  - Cảnh báo quá tải container trên 1 chuyến (vd > 2 × 20' hoặc > 1 × 40').
  EN: laden gate events complete stops, redelivered failures leave the roll-up, legs can be re-stopped and moved.
- **D26 — Hai lối tắt nhập liệu (theo nhóm user).**
  - **Điều xe nhanh trên list bill** (người chuyên tạo bill): cột thầu thật · biển số · tài xế · SĐT · ngày chạy; sửa được khi bill có đúng 1 chặng chưa gán **hoặc** chặng nằm trên chuyến riêng của bill; RPC `quickDispatch` (tự `confirm` nếu DRAFT, tạo / sửa chuyến 1-1, gán chặng). Nhiều chặng ⇒ "2 xe ▸"; chuyến gộp ⇒ "TR-07 ▸" chỉ đọc. Dữ liệu xe chỉ ở `tms_trip`.
  - **"+ Bill nhanh" trên màn chặng chờ điều xe** (điều vận, đơn gọi điện / gấp): khách, điểm lấy, điểm giao, ngày, loại xe / cont, kiện · kg · CBM ⇒ RPC `quickCreateBill` tạo bill **CONFIRMED** + phần tách + chặng; gán chuyến trên cùng dòng. Phần thương mại (bill-to, giá, PIC sales) CS bổ sung ⇒ cờ **"Thiếu thông tin"**.
  - Địa chỉ gõ mới (cả migrate) ⇒ `core_location` **DRAFT, cần verify** (`core_location.verify_status`, change core riêng).
  EN: quick dispatch on the bill row for bill creators; quick bill on the dispatch grid for dispatchers.
- **D27 — Phân quyền** — ~~chuỗi `tms.bill.*` / `tms.dispatch.*`~~ ⇒ theo rule BE §3: app + `AppOp`, catalog `TmsApps` (`tms.bill`, `tms.dispatch`, `tms.trip_unlock`, `tms.vehicle_type`) — §7.1.
  - Bill nhanh và Điều xe nhanh khai trên app `tms.dispatch` WRITE. **`assumption`: role CS mẫu không có `tms.dispatch` WRITE**.
  - Thầu phụ / tài xế: không có màn v1 (portal / app sau).
  EN: proposed permission set and user groups.

Nguồn rev 2.1 / Sources: SAP TM internal settlement https://help.sap.com/saphelp_tm93/helpdata/en/53/d66e42cf6f4da9a1e040c6e65eef85/content.htm ·
SAP KBA 3480975 (resource owner ⇒ carrier) https://userapps.support.sap.com/sap/support/knowledge/en/3480975 ·
SAP subcontracting / executing carrier https://learning.sap.com/courses/implementing-sap-s-4hana-cloud-public-edition-transportation-management/subcontracting-freight-orders-and-freight-bookings_d0213372-8eda-4959-864b-da3b2147a2e2 ·
OTM order release constraints https://docs.oracle.com/en/cloud/saas/transportation/24c/otmol/planning/order_manager/order_plan_constraints.htm ·
OTM assign driver https://docs.oracle.com/en/cloud/saas/transportation/26a/otmol/planning/shipment_manager/assign_driver_show_options.htm ·
D365 load building workbench https://learn.microsoft.com/en-us/dynamics365/supply-chain/transportation/tasks/load-building-workbench ·
SAP TM split quantity https://help.sap.com/saphelp_tm94/helpdata/en/5a/6749c4614f46e2a12160c775ff19de/content.htm ·
Odoo company partner https://sources.debian.org/src/odoo/18.0.0%2Bdfsg-2/addons/partner_autocomplete/models/res_company.py ·
McLeod quick actions https://www.truckinginfo.com/10251439/mcleods-new-tms-release-promises-smarter-planning-faster-invoicing-and-ai-powere ·
PortPro order entry https://portpro.io/features/drayage-carrier/order-entry ·
Double brokering (MC mismatch) https://www.redwoodlogistics.com/insights/what-is-double-brokering-and-how-to-prevent-it

### 4.2 Thuật ngữ / Glossary

| of1 v2 | SAP TM | Oracle OTM | D365 | Ngành / Industry |
|---|---|---|---|---|
| SUBCONTRACTOR (nhà xe / thầu phụ) | Carrier (freight order đường bộ); việc giao = *subcontracting* | Service Provider | Shipping carrier | motor carrier, haulage contractor |
| CARRIER (hãng tàu / bay) | Carrier (freight booking) | Service Provider | Shipping carrier | ocean / air carrier |
| Bill | Forwarding Order | Order Base | Sales order | booking |
| Phần tách | Freight Unit | Order Release | Load line | — |
| Chặng | FU stage | Order Movement | Route segment | leg |
| Chuyến | Freight Order | Shipment | Load | trip / move |
| Thầu dự kiến | — | Buy Service Provider (ràng buộc) | — | — |
| Thầu chuyến ≠ chủ xe | Carrier ≠ Executing carrier | — | — | double brokering check |

## 5. Data model

Mọi bảng `CompanyEntity` (schema `tms`), trừ `tms_freight_unit_leg_stop`. Bảng đó không có `company_id` riêng: nó luôn đọc qua chặng, giống pattern bảng con của partner. Header không có `@OneToMany`.
EN: every table is a CompanyEntity except the leg-stop child; headers have no child collections.

### 5.1 `tms_bill`
| Cột | Kiểu | Ghi chú |
|---|---|---|
| `code` | VARCHAR(30) NOT NULL | D12, unique `(company_id, code)` |
| `file_no` | VARCHAR(100) | số file / job |
| `customer_partner_id` | BIGINT NOT NULL → `core_partner` | role CUSTOMER |
| `bill_to_partner_id` | BIGINT → `core_partner` | mặc định theo `core_partner_bill_to` |
| `booking_date` | TIMESTAMPTZ | |
| `direction` | VARCHAR(20) NOT NULL | `IMPORT` / `EXPORT` / `DOMESTIC` |
| `mode` | VARCHAR(20) NOT NULL | `FCL` / `LCL` / `AIR` / `FTL` / `LTL` |
| `carrier_partner_id` | BIGINT → `core_partner` | role CARRIER |
| `booking_no`, `bl_no`, `hawb_no`, `declaration_no` | VARCHAR(50) | |
| `customs_channel` | VARCHAR(10) | `GREEN` / `YELLOW` / `RED` |
| `vessel_flight` | VARCHAR(100) | `assumption` |
| `eta`, `etd`, `cut_off_time` | TIMESTAMPTZ | |
| `requested_pickup_from/to`, `requested_delivery_from/to` | TIMESTAMPTZ | |
| `planned_subcontractor_partner_id` | BIGINT → `core_partner` | role SUBCONTRACTOR, tuỳ chọn (D20) |
| `planned_vehicle_type` | VARCHAR(50) | mã chuỗi (D22) |
| `missing_info` | BOOLEAN (tính) | cờ "Thiếu thông tin" (D26) — tính khi đọc, `assumption` |
| `ref_legacy_id`, `ref_legacy_code`, `source` | BIGINT, VARCHAR(50), VARCHAR(20) | `APP` / `LEGACY` / `API` (migrate) |
| `total_packages`, `package_unit_id` | NUMERIC(18,3), BIGINT → `core_unit` | |
| `gross_weight_kg`, `chargeable_weight_kg`, `volume_cbm` | NUMERIC(18,3) | |
| `goods_description` | VARCHAR(2000) | |
| `status` | VARCHAR(20) NOT NULL | D8 (ghi không tăng version) |
| `salesman_account_id`, `pic_account_id` | BIGINT → `core_account` | |
| `external_system_id`, `external_ref` | BIGINT, VARCHAR(100) | D13 |
| `note` | VARCHAR(4000) | |

### 5.2 Bảng con bill
- `tms_bill_stop`:
  - `bill_id` FK CASCADE, `seq` INT, `stop_type`;
  - `location_id → core_location` NOT NULL, `partner_location_id → core_partner_location`;
  - `contact_name`, `contact_phone`, `window_from/to`, `note`;
  - unique `(bill_id, seq)`.
- `tms_bill_container`:
  - `bill_id` FK CASCADE, `container_type_unit_id → core_unit`, `container_no` VARCHAR(11), `seal_no` VARCHAR(50), `gross_weight_kg`, `note`;
  - **`round_use_from_container_id → tms_bill_container`** (D16);
  - `delivery_stop_id`, `return_stop_id` → `tms_bill_stop` (D24);
  - partial unique `(bill_id, container_no) WHERE container_no IS NOT NULL`.
- `tms_bill_item`: `bill_id`, `seq`, `description`, `packages`, `package_unit_id`, `gross_weight_kg`, `volume_cbm`, `length/width/height_cm`, `splittable` BOOLEAN DEFAULT true, `delivery_stop_id` (D24).

### 5.3 `tms_freight_unit`
| Cột | Ghi chú |
|---|---|
| `code` | D12 |
| `bill_id` NOT NULL → `tms_bill` | |
| `bill_container_id` → `tms_bill_container` | partial unique khi khác NULL |
| `packages`, `gross_weight_kg`, `volume_cbm`, `chargeable_weight_kg` | phần riêng; Σ > bill ⇒ cảnh báo |
| `actual_packages`, `actual_weight_kg` | ghi lúc LOAD / POD (D24) |
| `split_source` | `DEFAULT` / `SPLIT` (D23) |
| `required_vehicle_type` VARCHAR(50) | mặc định = bill (D22) |
| `ref_legacy_id` | id tracking legacy |
| `planned_subcontractor_partner_id` → `core_partner` | override (D5) |
| `driver_instruction` VARCHAR(2000) | mô tả cho lái xe |
| `dispatcher_account_id` → `core_account` | điều vận phụ trách |
| `cargo_status` | D8 |
| `empty_returned_at` TIMESTAMPTZ | D8 |

### 5.4 `tms_freight_unit_leg`, `tms_freight_unit_leg_stop`
- `tms_freight_unit_leg`:
  - `freight_unit_id` FK CASCADE, `seq`, `status` (`OPEN/PLANNED/IN_TRANSIT/DONE/FAILED/CANCELLED`);
  - `trip_id → tms_trip` NULL, `redelivery_of_leg_id → tms_freight_unit_leg` NULL, `status_note`;
  - index `(trip_id)`, `(company_id, status) WHERE trip_id IS NULL`.
- `tms_freight_unit_leg_stop`:
  - `leg_id` FK CASCADE, `seq`, `bill_stop_id → tms_bill_stop` NOT NULL (cùng bill — kiểm ở service);
  - `trip_stop_id → tms_trip_stop` NULL ON DELETE SET NULL, `done_at`, `done_event_id → tms_trip_event`;
  - unique `(leg_id, seq)`.

### 5.4b Bảng mới rev 2.1
- `tms_freight_unit_item` (tuỳ chọn, D24): `freight_unit_id` FK CASCADE, `bill_item_id → tms_bill_item`, `packages`, `gross_weight_kg`, `volume_cbm`; unique `(freight_unit_id, bill_item_id)`.
- `tms_vehicle_type` (D23): `code` VARCHAR(50), `max_payload_kg`, `max_volume_cbm`, `max_length_cm`, `fill_rate_pct` NUMERIC(5,2) DEFAULT 85; unique `(company_id, UPPER(code))`.

### 5.5 `tms_trip`, `tms_trip_stop`, `tms_trip_event`
- `tms_trip`:
  - Định danh, kế hoạch: `code`, `trip_date` DATE, `planned_start/end`, `actual_start/end`.
  - Phương tiện, người chạy (D21): `subcontractor_partner_id`, `vehicle_id` NULL, `transporter_id` NULL, bản chụp `vehicle_plate`, `vehicle_type` VARCHAR(50), `trailer_no`, `driver_name`, `driver_phone`, `driver_id_no`. **Không có `fleet_id`, không có `ext_*`.**
  - Trạng thái: `status` (`DRAFT/PLANNED/DISPATCHED/IN_TRANSIT/COMPLETED/CANCELLED`), `dispatch_status` (`NONE/SENT/ACCEPTED/REJECTED`), `dispatch_note`, `locked_at`, `locked_by`.
  - Số liệu: `estimated_km`, `actual_km`, `start_odometer`, `end_odometer`, `note`.
  - Tích hợp: `source_company_code` (webhook thầu, change sau).
  - `ref_legacy_id`, `source`.
- `tms_trip_stop`:
  - `trip_id` CASCADE, `seq`, `location_id`, `stop_type`, `planned_arrival`, `actual_arrival`, `actual_departure`;
  - unique `(trip_id, seq)`.
- `tms_trip_event`:
  - `trip_id`, `trip_stop_id`, `leg_id` NULL, `event_code`, `empty_flag`, `event_time`, `source` (`MANUAL` v1), `note`;
  - `event_code` ∈ `DEPA`, `ARRI`, `PICK`, `DROP`, `GTOT`, `GTIN`, `STUF`, `STRP`, `LOAD`, `UNLOAD`, `POD`, `FAIL`;
  - append-only; huỷ bằng `storage_state = ARCHIVED` ⇒ tính lại.

## 6. Chi phí — hợp đồng cho `tms-charge` / Charges contract

- **Sell**: dòng phí gắn `bill_id` (+ `freight_unit_id`).
- **Buy**: dòng phí gắn `trip_id` (+ `leg_id`); người nhận tiền mặc định = `trip.subcontractor_partner_id`.
- Phân bổ chuyến gộp về phần tách / bill theo `EQUAL` (= "số file" như legacy) | `WEIGHT` | `VOLUME` | `CONTAINER`; giữ nhãn "Nguyên chuyến" / "Kết hợp" làm thuộc tính hiển thị.
- `planned_amount` / `actual_amount` + duyệt (legacy có approve flow).
- RU, LOLO, lương tài xế, dầu = `charge_type`.

EN: sell lines on the bill, buy lines on the trip (payee = the trip's subcontractor), allocation rules for consolidated trips, planned vs actual with approval.

## 7. Backend (module `tms`, package `com.of1.tms.bill`, `com.of1.tms.dispatch`) — theo `rules/backend.md`

### 7.1 App catalog + quyền / RBAC apps (rule §3, thay D27 cũ)

`TmsApps implements AppCatalogProvider` (`com.of1.tms.bill`), cùng kiểu `FleetApps`. Quyền = **app + `AppOp`** (`VIEW / WRITE / DELETE / PRINT / EXPORT`), không có chuỗi `tms.bill.create`.
EN: a `TmsApps` catalog like `FleetApps`; access is app + `AppOp`, no dotted permission names.

| Hằng / Const | App id | Nhãn | Thứ tự | Op dùng |
|---|---|---|---|---|
| `BILL` | `tms.bill` | Bill vận chuyển | 200 | VIEW · WRITE (lưu, xác nhận, huỷ, hoàn tất) · DELETE (archive) · EXPORT |
| `DISPATCH` | `tms.dispatch` | Điều xe | 210 | VIEW · WRITE (tách, gán, chuyến, event, Bill nhanh, Điều xe nhanh) · EXPORT |
| `TRIP_UNLOCK` | `tms.trip_unlock` | Mở khoá chuyến | 220 | WRITE |
| `VEHICLE_TYPE` | `tms.vehicle_type` | Loại xe / sức chở | 230 | WRITE (`search` là `shared = LOOKUP`) |

FE: `webui/tms/src/apps.ts` thêm `TMS_BILL`, `TMS_DISPATCH`, `TMS_TRIP_UNLOCK`, `TMS_VEHICLE_TYPE` (FE rule §10, guard `appIds.test.ts`).

Nhóm user (gán bằng role, không seed cứng): CS / Sales = `BILL` VIEW·WRITE + `DISPATCH` VIEW · Điều vận = `DISPATCH` VIEW·WRITE + `BILL` VIEW · Trưởng điều vận = + `TRIP_UNLOCK` WRITE · Kế toán = VIEW cả hai.
- **`quickCreateBill` khai `app = DISPATCH, op = WRITE`** ⇒ điều vận tạo Bill nhanh mà không cần quyền sửa mọi bill.
- **`quickDispatch` khai `app = DISPATCH, op = WRITE`** (gọi từ list bill) ⇒ CS chỉ thấy / dùng cột điều xe nhanh khi role có `DISPATCH` WRITE — **assumption: role CS mẫu không có**.
- Cần thêm quyền app khác trong cùng hàm ⇒ `guard.requireApp(app, op)` (vd `TmsTripService.save` đổi ngày kế hoạch bill: không cần — bill không bị sửa từ chuyến, D5).
EN: quick bill and quick dispatch both sit on the dispatch app, so dispatchers need no general bill write and CS needs dispatch write to quick-dispatch.

### 7.2 Chữ ký RPC / RPC signatures (rule §1)

Mọi method: `(ClientContext client, ICompany company, …)`; trong service dùng `company.getId()`, **không** đọc ThreadLocal; gọi chéo service truyền tiếp `client, company`. `TmsVehicleTypeService.search` là master data toàn hệ thống ⇒ `(ClientContext client, SqlQueryParams params)`, `shared = RpcShared.LOOKUP`.

| Service | Method (`@RpcMethod(app, op)`) |
|---|---|
| `TmsBillService` (`BILL`) | VIEW: `search(client, company, SqlQueryParams params, List<Long> companyIds)`, `getById(client, company, id)` · WRITE: `save`, `confirm` (tạo phần tách mặc định — D23), `cancel(…, reason)`, `complete` · DELETE: `changeStorageState` |
| `TmsFreightUnitService` (`DISPATCH`) | VIEW: `searchUnassignedLegs(client, company, params, companyIds)`, `getSplitSuggestion(client, company, billId, vehicleType)` · WRITE: `split(…, billId, SplitRequest)`, `save`, `merge`, `delete`, `splitLeg`, `mergeLegs`, `cancelLeg(…, reason)`, `redeliver`, `applySplitSuggestion`, `setLegStops` |
| `TmsTripService` (`DISPATCH`) | VIEW: `search(client, company, params, companyIds)`, `getById` · WRITE: `create`, `save`, `assignLegs`, `unassignLegs`, `moveLegs`, `reorderStops`, `dispatch`, `respond`, `cancel`, `lock`, `saveVehicleToMaster`, `quickDispatch`, `quickCreateBill` (gọi `TmsBillService` nội bộ, truyền `client, company`) |
| `TmsTripUnlockService` (`TRIP_UNLOCK`) | WRITE: `unlock(client, company, tripId, reason)` |
| `TmsTripEventService` (`DISPATCH`) | VIEW: `list` · WRITE: `record`, `voidEvent` |
| `TmsVehicleTypeService` | `search` (`shared = LOOKUP`) · `save` (`VEHICLE_TYPE` WRITE) |

`saveVehicleToMaster` tạo xe / tài xế ⇒ thêm `guard.requireApp(FleetApps.VEHICLE, WRITE)` (và `TRANSPORTER` khi có tài xế).
EN: every RPC takes `ClientContext, ICompany` first; vehicle types are global lookups; saving a typed vehicle also needs fleet write access.

### 7.3 Xem chéo công ty / Cross-company read (rule §3 — thay D15 cũ, bỏ `include_children`)

- `search*` nhận `companyIds` (mặc định = `[company.getId()]`). Với **từng** id: `guard.checkCompanyInScope(id)` (trong cây công ty đang làm việc) **và** `accessLoader.load(client.getAccountId(), id).allows(app, VIEW)` — quyền tính **tại đúng công ty đó**, không kế thừa từ công ty mẹ. Sai ⇒ `PERMISSION_DENIED` (params: `companyId` chỉ khi nằm trong cây).
- Ghi chỉ ở `company` hiện tại; gán chặng / chuyến cùng công ty ⇒ khác ⇒ `CROSS_COMPANY`.
EN: each requested company must be in the working tree and grant VIEW at that company; writes stay in the current company.

### 7.4 SQL (rule §2)

SELECT nằm trong Groovy (extends `SqlBuilder`), gọi bằng hằng `*_SQL` + `SqlQueryParams` + `queryForListCamel`. Kết quả là `List<SqlMapRecord>` (openspec `sql-map-record`; JSON trả FE vẫn là map camelCase):
- đọc bằng getter có kiểu: `r.getLong("billId")`, `r.getString("tripCode")`, `r.getEnum("status", LegStatus.class, null)`, `r.getBoolean("missingInfo", false)`, `r.getInstant("plannedStart")`, `SqlMapRecord.getIds(rows)` (vd id chặng của chuyến cho roll-up); **không** ép kiểu tay `((Number) r.get(..))`, không helper `lng` / `asLong` (guard `SqlCallPatternGlobalTest.noHandCastOfSqlRows`);
- **khai báo kiểu tường minh** cho dòng SQL: `List<SqlMapRecord> legs = sqlQueryManager.queryForListCamel(TRIP_LEGS_SQL, p.toParams());`, `for (SqlMapRecord r : …)` — `var` chỉ khi vế phải lộ kiểu (`var p = new SqlQueryParams();`), không `var` + `<>` (guard `sqlRowsDeclaredWithTheirType`);
- cột bị bảo mật cột che (vd `driver_phone`, `driver_id_no` nếu sau này gắn field group PII như tài xế) chỉ đọc bằng `getString`.
EN: rows are `SqlMapRecord` read with typed getters, declared with their type (no `var`), no hand casts — both guarded by tests.

| File | Dùng cho |
|---|---|
| `sql/bill/TmsBillSearchSql.groovy` | list bill (cont text, cờ lệch thầu, đếm, `emptyReturnPending`, `missingInfo`, cột điều xe nhanh) |
| `sql/dispatch/UnassignedLegSearchSql.groovy` | chặng chờ điều xe nhóm theo bill + tổng hàng |
| `sql/dispatch/TripSearchSql.groovy` | list chuyến (biển số chuẩn hoá, thanh tải) |
| `sql/dispatch/TripLegsSql.groovy` | chặng + điểm dừng của 1 chuyến |
| `sql/dispatch/BillRollupSql.groovy` | dữ liệu tính trạng thái bill / phần tách |
| `sql/dispatch/VehicleTypeSearchSql.groovy` | loại xe + sức chở |

Câu ghi (`assignLegs` UPDATE có điều kiện, roll-up) viết inline `NamedParameterJdbcTemplate` hoặc JPA; tham số luôn đặt tên.

### 7.5 Mã lỗi / Error codes (rule §3 + FE §13)

`new RpcException(code, "<câu tiếng Anh cho dev>", RpcException.params(…))`; mỗi mã có 1 dòng tiếng Việt trong `webui/tms/src/errorMessages.ts` (guard `errorMessages.test.ts`).

| Mã | params |
|---|---|
| `NOT_FOUND`, `CONFLICT`, `INVALID_STATE` | `entity`, `id`, (`status`) |
| `CROSS_COMPANY` | `entity`, `id` |
| `BILL_PARTNER_ROLE_INVALID` | `partnerId`, `role` |
| `BILL_STOPS_INCOMPLETE` | `billCode`, `missing` |
| `BILL_STOP_IN_USE` | `stopId` |
| `BILL_CONTAINER_DUPLICATED` · `BILL_CONTAINER_CHECK_DIGIT` · `BILL_CONTAINER_IN_USE` | `containerNo` |
| `FREIGHT_UNIT_MERGE_INVALID` | `reason` |
| `LEG_ALREADY_ASSIGNED` | `legIds` |
| `LEG_STOP_INVALID` · `LEG_SPLIT_INVALID` | `legId`, `reason` |
| `TRIP_VEHICLE_AMBIGUOUS` | `plate`, `count` |
| `TRIP_VEHICLE_REQUIRED` | `tripCode` |
| `TRIP_LOCKED` | `tripCode` |
| `TRIP_PLATE_EXISTS` | `plate` |
| `PARTNER_IN_USE_BY_TMS` (§7.7) | `partnerId`, `role`, `billCount`, `tripCount` |

Mã dùng chung đã có (`NOT_FOUND`, `PERMISSION_DENIED`, `COMPANY_REQUIRED`) giữ nguyên; mã mới thêm dòng.

### 7.6 Liquibase (rule §4)

Chỉ WP0 tạo changeset, trong changelog **duy nhất** của repo `module/core/src/main/resources/db/changelog/changes/` (cả bảng `tms_fleet_*` cũng ở đây; module tms không có changelog riêng):
- `<ts>-tms-bill-trip-tables.sql` (`--liquibase formatted sql`, `--changeset ai:<id>`, `--comment:`): 12 bảng + index; `--comment` ghi "bảng mới, không có dữ liệu cũ" (rule §4: nói rõ dữ liệu cũ).
- `<ts>-security-app-tms.sql`: **seed 4 dòng `security_app`** (`tms.bill` 200, `tms.dispatch` 210, `tms.trip_unlock` 220, `tms.vehicle_type` 230; module `tms`, label, visibility `ASSIGNED`), `ON CONFLICT DO NOTHING` — như `20261215170000-security-app-partner.sql`. Khoá bằng `TmsAppsSeedIT` (mẫu `FleetAppsSeedIT`: seed khớp `TmsApps` — code, module, label, sort). `AppCatalogSync` chỉ đối chiếu lúc khởi động, không thay seed. (Bản trước ghi "không cần changeset" — sai, sửa 2026-12-16.)
- DB dev `of1_tms` drop được — báo dev trước.
EN: changesets live in module/core (the only changelog); WP0 also seeds the 4 apps by changeset, guarded by `TmsAppsSeedIT`.

### 7.7 Chặn bỏ vai trò đối tác / Partner role guard (partner SPI)

`TmsPartnerRoleGuard implements PartnerRoleGuard` (`module/tms`, như `VehicleOwnerRoleGuard`; `CorePartnerService` gọi trước khi bỏ vai trò / lưu trữ, đối tác đã khoá `FOR UPDATE`):
- bỏ **CUSTOMER** khi còn bill **chưa kết thúc** (khác `COMPLETED` / `CANCELLED`, chưa lưu trữ) có `customer_partner_id` hoặc `bill_to_partner_id` = đối tác;
- bỏ **SUBCONTRACTOR** khi còn bill chưa kết thúc có `planned_subcontractor_partner_id` hoặc chuyến chưa kết thúc có `subcontractor_partner_id` = đối tác;
- bỏ **CARRIER** khi còn bill chưa kết thúc có `carrier_partner_id`; lưu trữ đối tác ⇒ kiểm cả ba.
- Lỗi `PARTNER_IN_USE_BY_TMS`, params `partnerId`, `role`, `billCount`, `tripCount` (đếm qua `sql/bill/PartnerUsageCountSql.groovy`, mọi công ty — không đưa mã bill công ty khác vào params, rule §3).
- **assumption**: bill / chuyến đã kết thúc giữ tham chiếu (lịch sử), không chặn.
EN: a tms guard blocks removing CUSTOMER / SUBCONTRACTOR / CARRIER (or archiving) while open bills or trips reference the partner.

### 7.8 Quy ước khác / Other conventions (rule §1, §3)

- Test dùng `TestCompanyContext.client()` / `company()` (tms) để gọi service đúng chữ ký.
- Phòng ban người dùng lấy từ `company.getDepartmentId()` / `getDepartmentPath()`, không là tham số RPC. v1 không lọc theo phòng / nhóm điều vận (dev: "chưa chia nhóm và điều phối viên riêng"); khi cần ⇒ `parent_path LIKE :path || '%'`.
- Lỗi: đối tượng ngoài cây công ty người gọi không đưa mã vào `params` (vd `CROSS_COMPANY` chỉ `entity`, `id` của dòng người gọi gửi).
EN: tests use `TestCompanyContext.client()/company()`; department comes from `ICompany` (no v1 filter); no foreign codes in error params.

## 8. Frontend (`webui/tms/src/bill/`, `webui/tms/src/dispatch/`) — theo `rules/frontend.md`

**7 màn / screens:**

| # | Màn | Thành phần | Nhóm user |
|---|---|---|---|
| 1 | List bill (+ cột điều xe nhanh khi `can(WRITE, APPS.TMS_DISPATCH)`) | `BillList extends DbEntityList`, VGrid editor | CS / Sales |
| 2 | Bill editor (Thông tin · Điểm dừng · Container · Dòng hàng · Phần tách · Lịch sử) | `BillEditor extends EntityEditor`, `DefaultTabPane`, popup `75vh` | CS / Sales |
| 3 | Chặng chờ điều xe (nhóm theo bill, tổng hàng, "+ Bill nhanh") | `UnassignedLegList extends DbEntityList`, VGrid editor | Điều vận |
| 4 | List chuyến (xe / tài xế / thầu, gửi / nhận, thanh tải) | `TripList extends DbEntityList`, VGrid editor | Điều vận |
| 5 | Trip editor (Chặng · Điểm dừng · Event · Thông tin) | `TripEditor extends EntityEditor`, `DefaultTabPane` | Điều vận |
| 6 | Phần tách / Đề xuất tách | tầng breadcrumb trong popup bill / chặng | Điều vận (CS xem) |
| 7 | Thao tác chặng (tách, sửa điểm, huỷ, giao lại) | tầng breadcrumb; hộp xác nhận / lý do = dialog thật | Điều vận |

**Áp rule / How the rules apply:**

| Rule | Ở đây / Here |
|---|---|
| §1 Popup → breadcrumb | Từ bill editor mở Phần tách → Đề xuất tách → chặng: `addPageContent`, quay lại `backTo(depth)`; giữ bean đã lưu trong holder. Chỉ hộp xác nhận / nhập lý do (huỷ, FAIL, mở khoá) dùng `createPopupPage`. |
| §2 Toolbar của list | Lọc (trạng thái, chiều, loại, ngày, thầu, "Thiếu thông tin", "Chờ trả rỗng") + Search + nút Tạo / Bill nhanh / Gán chuyến / Archive nằm trong `createToolbar()`; list tự mở editor. |
| §3 BBRef | Khách, bill-to, thầu (`BBRefPartner` lọc theo role), location (`BBRefLocation`, cho tạo DRAFT), xe (`BBRefVehicle` **cho gõ tay** — D21), tài xế (`BBRefTransporter` cho gõ tay), loại cont / đơn vị (`BBRefUnit`), loại xe (`BBRefVehicleType`, lưu mã chuỗi — D22). Bean có `xxxId` + `xxxName`; đổi thầu ⇒ xoá xe / tài xế (id + tên). |
| §4 EntityEditor | `BillEditor`, `TripEditor`: `validate()`, `save()` Promise, `afterSave` reload list con. |
| §5 Gọi backend | `createHttpBackendCall(...).withNotify('Gán chuyến', { success: true })…`; đọc thì không `success`. |
| §6 VGrid | Điểm dừng / container / dòng hàng / phần tách / chặng / event = `DbEntityList` + `observer.createListPlugin(name)`; tổng hàng / đề xuất tách = `memoryListConfig`. List chọn trong popup (Gán chuyến → chọn chuyến, Chuyển chặng → chọn chuyến đích, chọn chặng để gán) = `type="select"` (ẩn Views / Cols / actions, ô tìm bên phải); bảng chỉ đọc nhỏ ẩn toolbar bằng `toolbar.hideConfig` / `hideSearch` / `hideActions` (rule §6, 2026-12-16), không `StaticVGrid`. |
| §7 Bảng sửa được | List 1, 3, 4 bật `record.editor`; input trong `editor.renderCustom`; khoá ô theo dòng bằng `editor.isEditable` (`editorMount: 'active'`) — thay `_vgridLockFields` legacy. "2 xe ▸" / "TR-07 ▸" = `customRender` link. |
| §8 Input BB* | `BBSelectField` cho enum (chiều, loại hàng, lý do FAIL), `BBCheckboxField`, `BBNumberField` (kg / CBM), `BBDateTimeField`. |
| §9 Tab | `DefaultTabPane` cho bill / trip editor. |
| §10 Quyền | `this.can(AppOp.WRITE, APPS.TMS_DISPATCH)` bật cột điều xe nhanh; `pageContext.can(...)` ẩn nút; màn đăng ký `app: APPS.TMS_BILL` / `APPS.TMS_DISPATCH`. |
| §11 Popup | Thân `8px 20px 12px`; popup có tab `height: '75vh'`. |
| §12 Cỡ chữ | Chỉ `var(--of1-fs-*)`; thanh tải / badge trạng thái không đặt px. |
| §13 Câu lỗi | Thêm dòng tiếng Việt cho mọi mã §7.5 vào `errorMessages.ts`. |
| §14 Ô app trang chủ | Nhóm menu mới (vd `tms`, "Vận tải" — Bill / Điều vận / Chuyến) đăng ký trong `Init.tsx` **và** thêm ô cùng `id` vào `ALL_APPS` của `webui/host/src/home/apps.ts`, cùng commit (WP6). |

Ngoài v1: bảng kéo-thả, import booking Excel, BFS One, portal thầu, app tài xế, chi phí.
EN: the seven screens map onto the frontend rules: lists are `DbEntityList` with their own toolbar and VGrid editor, editors extend `EntityEditor` with `DefaultTabPane`, child screens are breadcrumb levels, references are `BBRef*` (vehicle and driver allow typing), access goes through `can(..., APPS.X)`, and every new error code gets a Vietnamese line.

## 9. Q1–Q5 — chốt theo bằng chứng (dev xem lại) / settled by evidence

| Q | Chốt | Lý do / Evidence |
|---|---|---|
| Q1 | 1 cột `subcontractor_partner_id` trên chuyến = **bên ta trả tiền**, mặc định theo chủ xe (D20), cho sửa; xe / tài xế = FK + bản chụp (D21) | legacy cost item lấy `trip.fleetId` làm partner (`VTGTLogic:1471`); thầu A tenant riêng đẩy xe B dạng chữ |
| Q2 | Mặc định **1 chặng / phần tách**; `splitLeg` khi trả rỗng / hạ bãi chạy xe khác | legacy 1 tracking cảng → khách → depot; reviewer muốn tách mặc định — không theo, vì legacy không tách và `splitLeg` đã đủ |
| Q3 | Cho gộp mọi bill / khách | `combineVehicleTripGoodsTrackings` dùng hằng ngày, không kiểm khách |
| Q4 | Cho nhập tay + "lưu vào danh mục" | `allowUserInput` 37 chỗ |
| Q5 | v1 = model + backend + bill + grid chặng / gán chuyến + trip editor + khoá chuyến + xem chéo công ty; **chưa thay được legacy** cho tới khi có `tms-charge`, BFS One, webhook thầu (§11) | §2.3 |

### 9.1 Chốt khi code (dev 2026-12-17) / Decided during the code phase

| # | Chốt | Ghi chú |
|---|---|---|
| C1 | **Mọi cột header** của bill sửa được trực tiếp trên list bill (VGrid editor, khoá theo trạng thái) | `BILL_INLINE_FIELDS`; search row trả đủ cột header |
| C2 | "+ Bill nhanh" = popup form nhỏ (không phải dòng nhập trên lưới); chặng mới được chọn sẵn để gán chuyến | dev sẽ review lại |
| C3 | Lý do huỷ bill / mở khoá / huỷ event: **để tạm** (ghi note / log), nghiên cứu cột riêng sau | cần changeset khi chốt |
| C4 | Khách không có bill-to mặc định ⇒ **bill-to = chính khách** | `TmsBillLogic.defaultBillTo` |
| C5 | Không tạo hàm trùng việc: ô chọn xe / tài xế / đối tác / account của màn TMS dùng RPC master sẵn có, mở bằng `@RpcMethod(app = {…})` | rule BE §3 |
| C6 | Chuyến mà mọi chặng kết thúc, không chặng nào DONE (chỉ FAILED / huỷ) ⇒ trạng thái **`FAILED`**, tự khoá như COMPLETED | changeset `20261217100000-tms-trip-status-failed` |
| C7 | Điểm đầu chặng bắt đầu tại điểm tách (chặng trước giao ở đó) hiện **"Lấy rỗng"** nếu phần còn lại chỉ trả rỗng, ngược lại "Lấy hàng" | chỉ hiển thị |
| C8 | **TODO điều chỉnh sau**: điểm nối giữa 2 chặng hiện xong với **bất kỳ** event rời điểm (DEPA / PICK / GTOT / LOAD), không xét cờ rỗng — xem lại khi có dữ liệu thật | `TmsStatusRollupImpl.junctionStarts` |
| C9 | Ô BBRef: ô nhập + 🔗 / 🔍 **liền một khối** như input-group (chung viền, bo góc 2 đầu, vạch ngăn giữa nút; không có nút ⇒ ô thường; trong ô lưới giữ phẳng) — áp cho mọi BBRef | `BBRefEntity.renderField` (`bb-ref-joined`), `ui/wbootstrap/input/stylesheet.scss` |
| C10 | Bill chỉ hỏi **ETA / Cut-off** (1 ô theo Chiều: Nhập ⇒ `eta`, Xuất ⇒ `cut_off_time`, Nội địa không có), **Ngày booking**, **Ngày giao / nhận hàng** (Xuất ⇒ `requested_pickup_from` "nhận hàng", còn lại ⇒ `requested_delivery_from` "giao hàng"). ETD và các cửa sổ từ / đến vẫn giữ trong model (API, đồng bộ legacy) nhưng bỏ khỏi editor và list. Đổi Chiều thì chuyển ngày sang cột mới nếu cột đó trống. Lọc ngày bill + lọc cửa sổ màn điều xe lấy ngày nào bill có. *Assumption*: ngày giao / nhận chỉ là ngày (không giờ) | `billModel` `etaCutOffField` / `planDateField` / `carryDirectionDates`, `rowDateCol`, `TmsBillSearchSql`, `UnassignedLegSearchSql` |
| C11 | Tab Thông tin của bill xếp theo hàng như code cũ (`bs.Row` / `bs.Col`): mỗi dòng 1 `Row` đủ 12 cột, nhóm "Vận đơn / Hải quan", "Hàng hoá"; ô ngày rộng bằng cột (`.bb-field .rdt`). Rule frontend §15 | `BillEditor.renderInfo`, `ui/wbootstrap/input/stylesheet.scss` |
| C12 | Tab Thông tin sắp lại theo dev: Khách hàng · Bill-to / **Số file / BL** · Ngày giao (nhận) · Chiều · Loại hình / Sales · PIC · Thầu dự kiến · Loại xe / Hãng tàu · Mã tàu / chuyến bay · Ngày booking · ETA (Cut-off) / HAWB · Luồng · Booking code · Số tờ khai / Số kiện · Đơn vị · Kg · CBM / Mô tả · Ghi chú. Bỏ **Kg tính cước** và ô **BL** riêng (cột `bl_no`, `chargeable_weight_kg` giữ trong DB / API cho đồng bộ legacy). BL nhập vào `file_no` ⇒ "Thiếu thông tin" tính `file_no` là chứng từ. *Assumption*: Khách hàng / Bill-to vẫn là dòng đầu | `BillEditor.renderInfo`, `BillList`, `BillMissingInfo`, `TmsBillSearchSql` |
| C13 | **Loại xe dự kiến** của bill chọn bằng `BBRefUnit` lọc nhóm `truck` — `BBRefUnit` viết lại thành `BBRefEntity` (🔗 / 🔍 liền khối), lọc bằng prop `groupNames`, `valueField` name / id; `BBRefUnitId` bỏ, gộp vào (rule frontend §3) (`core_unit`, lưu tên đơn vị vd `5T`, `40HC`) — editor + cột danh sách. Đề xuất tách tra `tms_vehicle_type` theo cùng mã ⇒ mã loại xe nên trùng tên đơn vị truck. Ghi chú: Chuyến / Bill nhanh vẫn dùng `BBRefVehicleType` (master `tms_vehicle_type`) — cần thống nhất 1 nguồn | `BillEditor`, `BillList`, `TRUCK_UNIT_GROUPS` |
| C14 | Danh sách bill ghim cột: trái (sau #) Số file / BL · Khách hàng · Ngày giao / nhận; phải Trạng thái (kèm nhãn Thiếu TT). Mã bill (link mở bill) cuộn cùng các cột khác | `BillList` `PINNED_LEFT` / `PINNED_RIGHT` |
| C15 | Ô ngày ở màn nghiệp vụ dùng `BBDateInputMask` (gõ theo mask như legacy), có giờ: ETA / Cut-off, **Ngày giao / nhận (thêm giờ)**, Bắt đầu / Kết thúc dự kiến của chuyến, Lấy từ / Giao trước của Bill nhanh; Ngày booking chỉ ngày. `BBDateTimeField` chỉ còn ở báo cáo nhiên liệu (lọc). Sửa thư viện: xoá ⇒ `null`, blur không sửa ⇒ không ghi, nhận `focus`, theo giá trị bean đổi từ ngoài. Rule frontend §16 + guard `dateInputs.test.ts`. Chưa làm: "Ngày chạy" của chuyến (`tripDate`, LocalDate) vẫn là ô chữ `yyyy-mm-dd` | `ui/wbootstrap/input` `BBDateInputMask` / `WDateInputMask`, `BillEditor`, `billCells`, `QuickBillEditor`, `TripEditor` |

## 10. Work breakdown (rule "Task lớn")

Nhánh `ai/tms-bill-trip` từ `develop` **sau khi `ai/partner` vào develop — kèm changeset partner rev 2.1 (partner tự thân, bỏ `tms_fleet`, `owner_partner_id`)**. `ai/partner` đang sau develop (thiếu entity-base, đổi tên fleet), nên có thể rebase xung đột.
EN: branch after `ai/partner` merges; expect rebase conflicts.

| WP | Mục tiêu | File sở hữu | Đợt |
|---|---|---|---|
| WP0 | Liquibase (12 bảng + `tms_code_seq`; rev 2.1 thêm `tms_freight_unit_item`, `tms_vehicle_type`), entity, enum, repository cơ bản, DTO / RPC interface, mã lỗi, `docs/tms-bill-trip-contracts.md`, `webui/.../bill/api.ts`, `dispatch/api.ts`; **interface + stub** `TmsStatusRollup`, `TripStopGenerator`, `TmsCodeCounter` (thật) | changelog, `**/entity/**`, `**/repository/*Repository.java`, `*Api.java`, `api.ts` | 1 |
| WP1 | `TmsBillService` + search SQL (+ `companyIds` RBAC) | `bill/TmsBill*Logic.java`, `bill/repository/*Query*.java`, `sql/bill/*` | 2 |
| WP2 | `TmsFreightUnitService` (split 4 kiểu, splitLeg / mergeLegs / cancelLeg / redeliver, unassigned list) | `dispatch/FreightUnit*`, `dispatch/Leg*`, `sql/dispatch/UnassignedLeg*` | 2 |
| WP3 | `TmsTripService`, `TmsTripEventService`, **thay stub** `TmsStatusRollup`, `TripStopGenerator`, lock, cancel; bill `cancel` gọi qua interface | `dispatch/Trip*`, `dispatch/TmsStatusRollup*`, `dispatch/TripStopGenerator*`, `sql/dispatch/Trip*` | 2 |
| WP4 | FE bill list / editor / split | `webui/tms/src/bill/**` (trừ `api.ts`) | 2 |
| WP5a | FE grid chặng + gán chuyến + trip editor | `webui/tms/src/dispatch/**` (trừ `api.ts`) | 2 |
| WP6 | Tích hợp: menu, RBAC seed, E2E IT, suite đầy đủ | menu, seed, `*FlowIT` | 3 |
| Review | Agent độc lập | — | 3 |
| (WP5b) | Bảng điều phối kéo-thả | `webui/tms/src/dispatch/board/**` | sau |

- WP1–WP3 test bằng stub WP0, nên không chờ nhau.
- Thêm finder: mỗi WP viết `*QueryRepository` riêng, không sửa repository của WP0.
- Agent: 1 + 5 + 1 + 1 ≈ 8 lượt, tối đa 5 song song.
- Rủi ro: chờ partner; DB dev dùng chung có test đỏ sẵn; logic sinh stop + roll-up (WP3) nặng nhất — có thể tách WP3a (trip / assign / stop) và WP3b (event / roll-up).

EN: stubs from WP0 let WP1–3 run in parallel; each WP owns its own query repository; about 8 agent runs, at most 5 at once; WP3 is the heaviest and may be split.

## 11. Lộ trình thay legacy / Go-live roadmap

1. `tms-bill-trip` (change này).
2. **`tms-charge`**: thu/chi theo bill / chuyến / chặng, duyệt, chia chi phí chuyến gộp, nhập Excel.
3. **BFS One** (HAWB, costing, POD).
4. **Webhook / portal thầu** (tenant ↔ tenant, `source_company_code`).
5. Sau: Zalo cho PIC, dầu / lương tài xế, EDI Goertek, app tài xế / GPS.
6. **Migrate legacy** — `research-tms-legacy-migration.md` (bỏ bill IMS; địa chỉ thiếu location ⇒ location DRAFT; `assumption`: lịch sử DONE / CANCELED để legacy chỉ đọc).

EN: this change, then charges, BFS One and the subcontractor webhook/portal before go-live; the rest later.

## 12. Assumptions

- `assumption`: Nhập/Xuất ⇒ `direction` (+ `DOMESTIC`); Air/LCL/FCL ⇒ `mode` (+ `FTL` / `LTL`).
  EN: import/export maps to `direction`, the transport form to `mode`.
- `assumption`: cân / khối chuẩn hoá kg / m³; đơn vị kiện theo `core_unit`.
  EN: weights in kg, volumes in m³.
- `assumption`: Σ phần tách vượt bill ⇒ cảnh báo, không chặn (legacy làm vậy).
  EN: over-allocation warns only, as legacy does.
- `assumption`: house bill, job tracking, combine-trip confirmation của salesman (`TMSBillCombineTrip` cron 3 ngày), COD **không** vào v1; nhãn "Nguyên chuyến / Kết hợp" tính khi hiển thị.
  EN: house bill, job tracking, the salesman combine confirmation and COD are not in v1.

### C16 — Tạo = thêm dòng trên danh sách / Create = a new row on the list (dev 2026-12-17)

- **Tạo** thêm 1 dòng bill DRAFT (IMPORT / FCL) lên đầu lưới, đánh dấu mới; nhập trực tiếp các cột header; **Lưu các dòng** gửi `TmsBillService.save` (không `getById`) với các cột đã nhập + danh sách con rỗng. Kiểm tra phía client trước (`validateBill`: khách hàng, chiều, loại hình) — sai thì giữ dòng, cảnh báo. EN: Tạo adds a new DRAFT row at the top; header columns are typed inline; Lưu các dòng saves it as a new bill with empty child lists after the client checks.
- Dòng mới: Mã bill hiện `(mới)`; bấm mở popup không làm gì (lưu trước); cột điều xe nhanh khoá (cần bill đã lưu + chặng). Clone vẫn mở popup. EN: new row shows `(mới)`, does not open the popup, quick-dispatch cells locked; Clone still uses the popup.
- **Để lại cho popup (danh sách con) / Left to the popup (child lists)**: Lộ trình (điểm dừng: lấy / giao / trả rỗng + địa điểm), Container (số cont, loại cont, seal, điểm giao / trả), Hàng hoá chi tiết (items), Phần tách (tự sinh khi lập kế hoạch), các cột điều xe nhanh (Thầu chuyến, Biển số, Tài xế, SĐT, Ngày chạy).
- **Biểu tượng cột danh sách con / Child-list column marker** (dev 2026-12-17): cuối tiêu đề cột có icon (`withChildListMarker`, bọc header gốc nên giữ nút sort / filter) — `List` cho Container, Lộ trình, Phần tách; nhóm cột chuyến xe (Thầu chuyến … Ngày chạy) chỉ hiện `Truck` trên cột chính **Biển số**. Tooltip nói nhập ở đâu. EN: an icon at the end of the header of child-list columns; the trip group shows one on its main column.
- **Loại xe phần tách / Split part vehicle type** (2026-12-18): cột Loại xe của phần tách (BY_QUANTITY) dùng `BBRefUnit` nhóm `truck` (lưu `name`), cùng giá trị với Loại xe dự kiến của bill. Tên đơn vị xe tải (`5T`, `40HC`…) trùng mã `tms_vehicle_type` mà `FreightUnitLogic` tra để lấy tải trọng / thể tích khi đề xuất tách. EN: the split part vehicle type uses the truck unit picker; unit names match the `tms_vehicle_type` codes used for capacity.
- **Còn mở / Open**: `QuickBillEditor` và `TripEditor` vẫn dùng `BBRefVehicleType` (danh mục `tms_vehicle_type`, có tải trọng). Hợp nhất 2 danh mục cần dev quyết. Lưu ý: `tms_vehicle_type` trên DB dev đang rỗng, nên đề xuất tách chưa có tải trọng để kiểm tra. EN: quick bill / trip still use `BBRefVehicleType`; unifying the two catalogs is a dev decision. The dev DB `tms_vehicle_type` is empty, so split suggestions have no capacity to check.
