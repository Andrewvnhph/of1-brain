# VGrid — thanh giá trị ô (kiểu formula bar) / Cell value bar

> TODO: `brainstorms/of1-tms/mchien.md` — "[+ui] VGrid: click ô → giá trị ô hiện 1 dòng trên Total; chỉ hiện khi focus 1 ô" (2026-12-17)
> OpenSpec: `openspec/changes/vgrid-cell-value-bar/` · Code: of1-tms `ai/vgrid-row-border-opacity` `47ab215b77` · tmsv2 `cf82234`

## 1. Bối cảnh / Context

Giá trị nhiều cột (vd địa chỉ sender / receiver của TMSBillListV2) dài hơn ô / input → không đọc hết được.
Dev muốn: click (focus) 1 ô → hiện 1 dòng ngay trên Total chứa giá trị ô đó; không focus ô nào → ẩn.
EN: long values don't fit the cell; show the focused cell's full value in one row above the totals, hidden otherwise.

## 2. Nghiên cứu / Research

| Hệ thống / System | Cách làm / How | Ghi chú |
|---|---|---|
| Excel — Formula bar | Thanh trên lưới luôn hiện nội dung đầy đủ của ô đang chọn; mở rộng bằng Ctrl+Shift+U hoặc kéo; không tự giãn | [Ablebits — formula bar](https://www.ablebits.com/office-addins-blog/2016/01/21/formula-bar-excel/), [MrExcel — long formulas](https://mrexcel.com/excel-tips/long-formulas-in-the-formula-bar) |
| Google Sheets — formula bar | Tương tự Excel (thanh trên lưới) | `unverified` (không tra riêng) |
| AG Grid — Status Bar | Thanh dưới lưới (`statusBar`) gồm các panel; một số panel **chỉ hiện khi có vùng chọn ô**; panel tuỳ biến được | [AG Grid status bar](https://www.ag-grid.com/react-data-grid/status-bar/) |

Phương án / Options:
- **A. Thanh trên toolbar (như Excel)** — loại: dev chỉ định vị trí "trên Total"; xa ô đang sửa ở bảng cao.
- **B. Dòng chiếm chỗ (giảm vùng dữ liệu khi hiện)** — loại: mỗi lần hiện / ẩn đổi chiều cao react-window → nhảy layout, ô đang chọn ở dòng cuối có thể bị đẩy khuất.
- **C. (chọn) Lớp phủ 1 dòng ngay trên Total** (giống footer auto-hide overlay + AG Grid status panel chỉ hiện khi chọn ô): không đổi layout; ẩn khi không có ô focus.
  Nhược: che dòng dữ liệu cuối đang thấy khi hiện. EN: chosen overlay; drawback: covers the last visible data row while shown.

## 3. Thiết kế / Design

- `RecordConfig.cellValueBar?: boolean` (mặc định tắt) — TMSBillListV2 bật.
- `view/CellValueBar.ts` (thuần): `cellValueText(field, dRecord)` — cùng nguồn với ô read-only (`fieldDataGetter` → `format` → `getFormatValue`; hiển thị không phải chữ → giá trị thô); `FocusedCellStore` (1 / grid, WeakMap theo VGridContext); `valueBarTop(...)`.
- `NavigationModel._onFocusCell` (click / phím mũi tên / Tab): ô dữ liệu → `store.set(fieldName, dRecord)`; cột `_control_` / ô footer → `clear()`.
- `view/CellValueBarView.tsx`: nhãn cột (đậm) + giá trị (chọn / copy được, dài thì cuộn ngang, `title` = giá trị); mousedown ngoài grid → ẩn (trừ popup của editor: `.popover`, `.dropdown-menu`, `.modal`, `[role=listbox|dialog]`); `focusout` / `change` → vẽ lại để thấy giá trị mới sau khi editor commit.
- Vị trí: ngay trên footer overlay (auto-hide đang hiện), nếu không thì ngay trên thanh cuộn ngang cuối vùng dữ liệu; z-index 6.
- CSS `.of1-tms-v-grid-value-bar` (nền slate-2, viền trên slate-7, bóng nhẹ).

## 4. Kiểm thử / Tests

- `__tests__/CellValueBar.test.ts` (7): `cellValueText`, store set / clear / unsubscribe, 1 store / grid, `valueBarTop`, wiring (focus → store, TableView render theo cờ, `cellValueBar?: boolean`, CSS).
- `TMSBillListV2EditorMount.test.ts`: TMSBillListV2 có `cellValueBar: true`.
- of1-tms: test:v2 205/205, tsc 81 = baseline, dev-build ✓. tmsv2 `cf82234`: vitest 537/537, tsc 28, host build ✓ (chưa grid tmsv2 nào bật cờ).

## 5. Giới hạn / Open points

- Thanh che dòng dữ liệu cuối đang thấy; nếu ô đang chọn nằm ở dòng đó thì bị che (cuộn lên 1 dòng). EN: covers the last visible row.
- Giá trị đọc từ record: khi đang gõ, thanh hiện giá trị **đã commit** (cập nhật khi rời / đổi input), chưa theo từng phím.
- Reload dữ liệu không xoá thanh; click ô khác sẽ cập nhật.

## 6. Cập nhật 2026-12-17 — chiếm chỗ riêng sát Total + nổi bật hơn / Own row on the totals + accent look

- Dev: khi hiện, thanh **sát dòng Total và đẩy thanh cuộn ngang lên**; làm thanh **nổi bật hơn** → chuyển từ phương án C (phủ) sang **B (chiếm chỗ)**.
  EN: the bar now takes its own row flush on the totals, pushing the scrollbar up; accent styling.
- `reserveValueBar(h, barH, shown)`: vùng dữ liệu bớt 1 dòng khi thanh hiện → thanh cuộn ngang đi lên; `valueBarTop = dataTop + dataHeight` (ngay dưới thanh cuộn).
  Total ghim: footer được đẩy xuống (`marginTop = valueBarSpace()`), nút ghim theo (`getFooterTop + valueBarSpace`). Total auto-hide (overlay) giữ vị trí cũ trên thanh cuộn.
- TableView subscribe `FocusedCellStore` → vẽ lại khi thanh hiện / ẩn; vừa hiện mà ô focus bị khuất → `keepFocusedCellInView` cuộn lưới cho thấy ô.
- Giao diện: nền `blue-3`, viền trên 2px `blue-8`, nhãn cột dạng chip `blue-9` chữ trắng, giá trị `blue-12` đậm vừa.
- Bỏ giới hạn "che dòng cuối" ở §5 (không còn phủ). Đánh đổi: vùng dữ liệu co / giãn 1 dòng mỗi lần thanh hiện / ẩn.
- of1-tms `651d8e6049`: test:v2 207/207, tsc 81, dev-build ✓. tmsv2 `2d77409`: vitest 539/539, tsc 28, host build ✓.

## 7. Cập nhật 2026-12-17 — thanh tuỳ biến theo cột / Custom bar per column

Dev: cho phép custom cell-value-bar. VD cột Dim (1 list) → thanh render Goods Items, cao tối đa 5 × rowHeight, ẩn toolbar,
Add / Delete / Save riêng. EN: per-column custom bar content; Dim shows the editable goods items list.

### Nghiên cứu / Research

| Hệ thống | Cách làm | Ghi chú |
|---|---|---|
| AG Grid — Master / Detail | `detailCellRenderer` tuỳ biến (form / grid con), chiều cao cố định `detailRowHeight` (mặc định 300px) hoặc auto; điều hướng phím trong panel do renderer tự lo | [Custom detail](https://www.ag-grid.com/react-data-grid/master-detail-custom-detail/), [Detail height](https://www.ag-grid.com/react-data-grid/master-detail-height/) |
| DevExtreme DataGrid — masterDetail | `masterDetail.template` nhận dữ liệu dòng cha, dựng DataGrid con bên trong | [Master-Detail Interface](https://js.devexpress.com/Documentation/Guide/UI_Components/DataGrid/Master-Detail_Interface/) — sửa trong grid con: `unverified` (không có nguồn) |

Chọn: giữ vị trí thanh (trên Total) thay vì mở dòng chi tiết giữa lưới như master/detail — không đổi số dòng react-window,
một chỗ cố định cho mọi dòng; lấy ý tưởng renderer tuỳ biến + chiều cao cố định của AG Grid.
EN: kept the bar position instead of an inline detail row; borrowed AG Grid's custom renderer + fixed height.

### Thiết kế / Design

- `FieldConfig.cellValueBar?: FieldCellValueBar { render(ctx, dRecord), rows? }` — thay nhãn + giá trị; cao `rows` dòng (1..5, mặc định 5, `MAX_VALUE_BAR_ROWS`).
- `valueBarRows(field)`; TableView `valueBarSpace()` = rows × rowHeight → vùng dữ liệu co đúng chiều cao đó; Total ghim bị đẩy xuống tương ứng.
- Nội dung remount theo `field:record.id` (chuyển dòng → nạp lại). Phím / chuột trong thanh không đi vào điều hướng lưới (thanh nằm ngoài `.grid-container`).
- TMSBillListV2 Dim → `TMSBillGoodsItemsBar`: `getTMSBillById` → `UITMSGoodItemListEditor` (cùng cột với popup Dim) với `toolbar.hide`; cột trái Add / Delete / Save (`ButtonEntityCommit` → `saveTMSBill`); lưu xong cập nhật dim / volume / quantity / goodsItemCount của dòng + vẽ lại list. Bill chưa lưu → thông báo "Save the bill first".
- Code: of1-tms `9d753b3feb` (test:v2 212/212, tsc 81, dev-build ✓); tmsv2 `275bec0` (phần VGrid; vitest 541/541, tsc 28, host build ✓).
- Giới hạn: thanh 5 dòng lấy 5 dòng của vùng dữ liệu (màn hình thấp sẽ còn ít dòng); Add / Delete chỉ sửa trên màn hình, phải bấm Save mới lưu; Save lưu cả bill (như popup).

### 7.1 Sửa sau góp ý dev (2026-12-17) / Fixes after dev feedback

- Nút Add / Delete / Save chưa đều → cùng `BAR_BUTTON_CLASS` (w-100, cùng padding); Save là `bs.Button` tự gọi `saveTMSBill` (cùng luồng `ButtonEntityCommit` của popup) thay cho nút commit to của lib.
- List Goods Items không sửa được. Nguyên nhân **suy luận, chưa xác nhận trên UI**: input Dim (`alwaysMount`, prop `focus`) lấy lại focus mỗi lần lưới vẽ lại; thanh cũng vẽ lại nội dung theo lưới / focusout.
  Sửa: bỏ editor ô Dim (dev yêu cầu) + `CustomBarHost` chỉ render nội dung 1 lần / record + cột, bỏ refresh focusout / change cho thanh tuỳ biến.
- Ô Dim không còn editor (input D*R*C, chọn đơn vị, nút popup): chỉ hiện giá trị; sửa trong thanh.
- of1-tms `b9f247b8c9` (test:v2 213/213, tsc 81, dev-build ✓); tmsv2 `88d5d30` (vitest 542/542, tsc 28, host build ✓).

### 7.2 Nguyên nhân thật: list không sửa được / Real cause: list not editable (2026-12-17)

- Dev đoán đúng: ẩn toolbar → nút bật editor không render → cột không nhận chế độ sửa.
  Trong of1-webui `wbootstrap/grid/view/Plugin.tsx` (render của nút Eye / EyeOff), lib gán `record.editor.enable` xuống `field.editor.enable` từng cột; `TableDataCell` đọc `field.editor.enable` để vào editMode. Toolbar ẩn → không gán → ô chỉ hiện giá trị.
  EN: the lib copies record.editor.enable onto each column only inside the hidden toolbar's edit toggle.
- Sửa: `GoodsItemsBarListEditor.createVGridConfig` bật `enable: true` cho record editor + mọi field editor. → đổi `afc544690b`: không ép cứng, lấy theo config — `enable = !!config.record.editor?.enable` rồi gán xuống từng field editor (đúng việc nút toolbar làm). of1-tms `5a799fe78e` (test:v2 213/213, tsc 81, dev-build ✓). Không đụng VGrid → không port tmsv2.
- Ghi chú cho of1-webui (read-only, không sửa): việc đồng bộ `enable` nằm trong render của nút toolbar là phụ thuộc ngầm; nếu muốn, dev có thể chuyển xuống lúc init context.
- §7.1 suy luận "input Dim giành focus" không phải nguyên nhân chính (bỏ editor Dim vẫn giữ theo yêu cầu dev).

## 8. Icon cuối ô + License Plate (2026-12-17) / End icon + License Plate

Dev: thêm icon cuối cho các ô có thanh tuỳ biến để phân biệt; làm tương tự cho License Plate.

- VGrid: `FieldCellValueBar.icon?: Icon | false` (mặc định `ChevronsDown`) — `CellEdges.valueBarIcon` thêm 1 slot cuối ô (sau `renderCellEnd`), chỉ khi `record.cellValueBar` bật. CSS `.of1-tms-v-grid-value-bar-icon` (blue-9).
- License Plate: bỏ editor ô (input + nút popup); `TMSBillTruckBar` (5 dòng):
  - bill có `vendorBills` và không có `trackings` → `UITMSVendorBillTrackingList` (`getOrCreateVendorBillByTmsBill` / `saveVendorBill`), như popup vendor bill;
  - còn lại → `QuickInputTrackingVehicleInfoList` (`searchTrackingVehicleInfo` / `saveTrackingVehicleInfos`) + cột chọn dòng để Delete chạy trên dòng đã tick (1 confirm, `deleteVehicleTripGoodsTrackings`); nút Clone / Delete từng dòng giữ nguyên; cần có vendor (như nút popup cũ).
  - Lưu trips xong → `updateTMSBillData` cho dòng bill + reload list (dòng mới có id, Save lần 2 không tạo trùng).
- `ValueBarList.ts`: `barListConfig` (ẩn toolbar + footer, editor cột theo `record.editor.enable`) + `BAR_BUTTON_CLASS`, dùng chung Dim / License Plate.
- **Giả định / assumption**: "làm tương tự" = như Dim — bỏ editor ô License Plate (không gõ biển số trực tiếp trong ô nữa), sửa trong thanh.
- of1-tms `3b3531149d` (test:v2 217/217, tsc 81, dev-build ✓); tmsv2 `b3cab82` (phần icon VGrid; vitest 543/543, tsc 28, host build ✓).

## 9. Stop Location (2026-12-18)

- Dev: "Làm cho cột StopLocation" — như Dim / License Plate. Ô giữ danh sách địa chỉ (customRender), **bỏ editor** (BBStopLocations + nút popup); `TMSBillStopLocationBar` (5 dòng): `TMSBillStopLocationList` qua `barListConfig` + cột chọn dòng; Add (`onNewAction`, displayOrder kế tiếp), Delete (dòng đã tick, 1 confirm, xoá cục bộ — `saveStopLocations` gửi cả list), Save (`onSaveStopLocations` → cập nhật `stopLocations` của dòng + reload list). Bỏ dòng tuyến (Pickup → … → Delivery) phía trên list vì chiều cao thanh. Icon cuối ô tự có (VGrid §8).
- of1-tms `7f37a0c8e4` (test:v2 219/219, tsc 81, dev-build ✓). Không đổi VGrid → không port tmsv2.

## 10. Giữ thay đổi chưa lưu của list phụ / Unsaved child-list changes (2026-12-18)

Vấn đề (dev): list phụ trong thanh thêm / sửa dòng rồi click ô khác hoặc thao tác làm huỷ thanh → mất dữ liệu chưa lưu.

### Nghiên cứu / Research
| Hệ thống | Cách làm |
|---|---|
| SAP Fiori — Save Changes dialog | Khi rời vùng đang sửa mà app không auto-save: hộp thoại lưu / bỏ, Cancel để ở lại; không dùng khi user chưa rời vùng sửa — [nguồn](https://www.sap.com/design-system/btp/patterns/dialogs-pre-horizon/save-changes-dialog/usage) |
| SAP Fiori — data loss message | Cảnh báo khi Cancel hoặc rời trang bằng điều khiển trong app (message box) — [nguồn](https://www.sap.com/design-system/fiori-design-web/v1-136/foundations/best-practices/global-patterns/messaging/messaging) |
| SAP Fiori — draft handling | Tự lưu nháp, rời trang không mất — [nguồn](https://www.sap.com/design-system/fiori-design-web/v1-151/foundations/best-practices/global-patterns/object-handling/draft-handling) |
| Odoo | Module bên thứ 3: Odoo 15 / 16 tự lưu khi rời form; module thêm hộp thoại Lưu / Bỏ; Odoo 17 gốc `unverified` — [nguồn](https://apps.odoo.com/apps/modules/17.0/prevent_auto_save_form_view) |

Phương án: (1) đóng băng list chính + nút X — loại: không chặn được click ngoài lưới / đổi trang (vẫn cần hỏi), khoá nặng, đụng nhiều tính năng VGrid;
(2) **chọn**: hỏi Lưu / Bỏ / Ở lại đúng lúc rời thanh (giống Fiori); (3) nháp trong bộ nhớ — để sau.

### Thiết kế
- VGrid: `FieldCellValueBar.render(ctx, dRecord, api)`; `ValueBarApi.setLeaveGuard(guard) → release`; `ValueBarLeaveGuard { isDirty, confirmLeave(proceed) }`.
  `FocusedCellStore.requestLeave(proceed)`; `NavigationModel._onFocusCell` hỏi trước khi chuyển (trừ `sameValueBarCell`), phát lại sau Lưu / Bỏ (ô đã bị gỡ khỏi DOM → chỉ đóng thanh).
  Click ngoài lưới khi còn thay đổi → giữ thanh. Đóng tab / reload → prompt trình duyệt (`unsavedGuardRegistry` khi có guard).
- TMS: `ValueBarComponent` (base của 3 thanh): dirty = records ≠ snapshot sau load / save (`snapshotOf`, bỏ key `_…` trừ `_state.deleted`); hộp thoại Lưu / Bỏ / Ở lại (`bs.dialogShow`); khi dirty: nhãn "Unsaved" + nút Cancel (bỏ + nạp lại). Re-check dirty theo `mouseup` / `keyup` / `change` trên window.
  List editor remount theo plugin mới (`key`) — trước đây sau Save list vẫn giữ model cũ.
- Giới hạn: đổi màn hình **trong app** (SPA) không chặn được việc huỷ component → vẫn có thể mất (hướng 3 nếu cần). Reload / lọc list chính không huỷ thanh.
- of1-tms `bcdd9ad020` (test:v2 225/225, tsc 81, dev-build ✓); tmsv2 `88568f4` (phần VGrid; vitest 546/546, tsc 28, host build ✓).

## 11. Quyền đọc / ghi theo ngữ cảnh ô input / Read-write by the input cell's context (2026-12-18)

Vấn đề (dev): list trong thanh luôn sửa được — kể cả khi lưới ở chế độ xem (nút Eye), list bill `readOnly`, hoặc user không có quyền ghi.
Ô input cũ của cột thì không (vd Stop Location `isEditable: () => writeCap`, `writeCap = hasUserWriteCap() && !readOnly`).
Nguyên nhân: thanh chỉ xét `pageContext.hasUserWriteCap()`; list con bật editor theo config riêng (`enable: true`); VGrid không cho thanh biết lưới đang sửa hay xem.

### Nghiên cứu / Research
| Hệ thống | Cách làm |
|---|---|
| SAP Fiori object page | Bảng con theo chế độ của trang: Display → chỉ đọc, nút tạo / xoá ẩn; Edit → sửa được (`unverified` — link chưa mở lại phiên này) — [nguồn](https://www.sap.com/design-system/fiori-design-web/v1-136/ui-elements/object-page) |
| AG Grid | `editable` theo cột, có thể là hàm theo dòng (`params => …`) — cùng kiểu `isEditable(ctx, dRecord)` (`unverified`) — [nguồn](https://www.ag-grid.com/javascript-data-grid/cell-editing/) |

### Thiết kế
- VGrid: `FieldCellValueBar.isEditable?(ctx, dRecord)`; `valueBarEditable()` = `record.editor.enable` (chế độ sửa) && hook. `render(ctx, dRecord, api, editable)`;
  `renderKey` gồm `editable` → đổi chế độ thì vẽ lại cùng instance (giữ thay đổi chưa lưu).
- TMS: 3 cột `isEditable: () => writeCap`. `ValueBarComponent.barPageContext()` — không sửa được → page context chỉ đọc
  (`createPageContextWithCapability` + `withFunctionPermission({…, canWrite: false, canDelete: false})`), list popup dùng lại tự ẩn input / nút dòng;
  không có cột Add / Delete / Save. Còn thay đổi chưa lưu → vẫn sửa được tới khi Lưu / Bỏ. `barListConfig(config, editable)`; selector chỉ khi có quyền ghi; list `key` theo trạng thái.
- of1-tms `ef8c1cb96a` (test:v2 231/231, tsc 81, dev-build ✓); tmsv2 `3ac3297` (phần VGrid; vitest 548/548, tsc 28, host build ✓).

### 11.1 Cột bị khoá / Locked columns — License Plate (2026-12-18)

Ô input gốc (`TMSBillRecordConfig` V1, wrapper `renderCustom`) khoá License Plate khi: đã push thông tin xe (`lockTripDate`) hoặc có tracking
`editMode == 'LOCKED'` (`TRUCK_LOCK_FIELDS`) → ô chỉ đọc, **cả nút mở popup xe cũng mất**. V2: `tmsBillLockFields` → `record[LOCK_FIELDS]`
(VGrid `isFieldLocked`, `TableDataCell`), nhưng thanh chưa xét → vẫn sửa được xe. Sửa: `valueBarEditable` thêm `isFieldLocked(record, field.name)`.

Các khoá khác của ô License Plate cũ, đối chiếu thanh:
| Điều kiện (V1) | Ô input | Thanh (V2) |
|---|---|---|
| `!writeCap` (quyền ghi, list `readOnly`) | chỉ đọc, nút popup disabled | chỉ đọc (§11) |
| Không có vendor (`!vendorFullName`) | chỉ đọc, nút popup trip disabled | thông báo "Choose the vendor first…", nút disabled |
| > 1 tracking / > 1 vendor bill | chỉ khoá ô gõ biển số (popup vẫn mở) | list sửa được (= popup) |
| Bill chỉ có vendor bills | nút popup vendor không xét writeCap; popup ẩn Save khi không có quyền | list vendor theo §11 |
| `lockTripDate` / tracking LOCKED | khoá cả ô + popup | **chỉ đọc (mới)** |

Dim (dev 2026-12-18 quyết: khoá): Save goods items ghi đè `quantity` / `volume` đang bị khoá → `goodsItemsLocked(bill)` (một trong `GOODS_ITEMS_LOCK_FIELDS` = quantity / weight / volumeAsText bị khoá) → thanh Dim chỉ đọc (`isEditable: writeCap && !goodsItemsLocked`). Khác V1 (popup vẫn mở) — chủ ý. of1-tms `b4f110a9a5`.
Stop Location không nằm trong `TRUCK_LOCK_FIELDS` → giữ như V1.
of1-tms `74c47e7e1d` (test:v2 232/232, tsc 81, dev-build ✓); tmsv2 `47b5301` (vitest 549/549, tsc 28, build ✓).

