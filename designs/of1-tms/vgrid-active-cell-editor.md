# VGrid — chỉ mount editor cho ô đang chọn / mount the editor only on the active cell

- TODO: `brainstorms/of1-tms/mchien.md` — `[bill,+ui] VGrid: chỉ mount editor cho ô đang chọn…`
- Slug: `vgrid-active-cell-editor` · OpenSpec: `openspec/changes/vgrid-active-cell-editor/`
- Repo: of1-tms `webui/ui/src/vgrid/grid/` (lõi / core) + `webui/tms/src/app/logisticsv2/tms/bill/` (áp dụng / adoption); port tmsv2 `webui/ui/src/wbootstrap/grid/`.
- Trạng thái: **code xong, pushed, chờ dev test tay + MR** (of1-tms `ai/vgrid-active-cell-editor`, tmsv2 `ai/vgrid-sync` `692f925`). EN: implemented and pushed; waiting for manual UI test + MR.

## 1. Bối cảnh / Context

- `TableDataCell.render()` (`view/TableDataCell.tsx:371-385`): khi `state.editMode` (= `field.editor.enable`) và ô không bị lock → **luôn** gọi `renderCellEditor()` → mỗi ô là 1 component input (`BBStringField`, `BBDateTimeField`, BBRef qua `editor.renderCustom`…).
  EN: every editable cell always mounts an input component.
- TMSBillListV2: 40 cột có editor (37 `renderCustom`). ~30 dòng hiển thị × 40 ≈ **1.200 component input**; react-window huỷ / mount lại các ô khi cuộn → lag (đã phân tích ở `tms-bill-list-v2.md` §35, "phương án A").
  EN: ~1,200 inputs mounted, remounted on every scroll window change.
- Điều hướng hiện tại (`ListViewModel.tsx` `NavigationModel`): thuần DOM — `_onFocusCell` đặt class `cell-focus`, lưu `currentRow` / `currentVisibleColumnIndex`, rồi `querySelector('[tabindex]')` → focus `input` bên trong. `_moveToCell` tìm ô theo `tabindex = visibleFields.length * row + col`. Click ô **không** re-render các ô (chỉ đổi class).
  EN: navigation is DOM-based; clicking does not re-render cells.
- `VGridContext.registerCell / unregisterCell` (`IVGrid.tsx:608`) đã giữ map `cells[`${field}-${type}-${row}`]` → tra được instance ô để gọi method.

## 2. Mục tiêu / Goals

1. Chế độ `active`: chỉ ô đang chọn mount editor; ô khác hiện chữ (giống read-only). Excel-like.
2. Mặc định giữ nguyên (`always`) → mọi grid khác (list cũ, tmsv2) không đổi hành vi. TMSBillListV2 bật `active`.
3. Không mất dữ liệu khi rời ô (blur commit), Tab / Shift+mũi tên / click vẫn chạy, fill-down + lock fields + row redraw vẫn đúng.
4. Đo được: số input mount trên màn hình từ ~1.200 → ≤ 1 (+ checkbox nếu giữ, xem §4.5).

Ngoài phạm vi / Non-goals: gõ phím để bắt đầu sửa (type-to-edit), F2 / Enter / Escape kiểu Excel, double-click để sửa — để TODO sau nếu dev muốn.

## 3. API

```ts
// IVGrid.tsx — RecordConfig (record-level, áp cho cả bảng)
/**
 * 'always' (default): every editable cell mounts its editor (old behaviour).
 * 'active': only the selected cell mounts its editor; the others render as display text (Excel-like).
 */
editorMount?: 'always' | 'active';

// FieldConfig.editor — tuỳ chọn, cho cột cần text hiển thị khác giá trị thô
/** display content while the editor is not mounted (editorMount 'active'); default = customRender / read-only cell */
renderDisplay?: (ctx: VGridContext, dRecord: DisplayRecord) => any;   // ⚠ đã bỏ — xem §7.8 / removed, see §7.8

// VGridCell (interface ô) — thêm
setEditorActive?(active: boolean): void;
```

TMSBillListV2 (`TMSBillListV2.tsx` / `createVGridConfig`): `record: { ..., editorMount: 'active' }`.

## 4. Thiết kế / Design

### 4.1 Logic thuần (testable) — `view/ActiveEditor.ts` (mới)

```ts
export type EditorMount = 'always' | 'active';
export function cellKey(fieldName: string, row: number): string;          // `${fieldName}-data-${row}` (= khoá registerCell)
export function shouldMountEditor(opts: {
  mode: EditorMount | undefined; editorEnabled: boolean; locked: boolean;
  active: boolean; type?: string;                                          // editor.type ?? dataType
}): boolean;
// always  → editorEnabled && !locked            (giống hiện tại)
// active  → editorEnabled && !locked && (active || type === 'boolean')    (§4.5)

export class ActiveCellTracker {                                           // 1 instance / VGridContext (WeakMap như _fillHandleMap)
  key: string | null;
  activate(key: string): { previous: string | null; next: string };      // previous = ô cần tắt
  clear(): string | null;
  isActive(key: string): boolean;
}
```

### 4.2 TableDataCell

- State thêm `active: boolean`, khởi tạo `tracker.isActive(cellKey(field.name, record.row))` → ô cuộn ra rồi vào lại vẫn giữ editor nếu đang chọn.
- `render()`: nhánh editor đổi điều kiện thành `shouldMountEditor(...)`. Khi editor **không** mount mà `field.editor` có:
  `editor.renderDisplay` → `field.onClick` → `field.customRender` → `renderReadOnlyCell` (thứ tự giống nhánh không-editor hiện tại).
- Class `cell-input` chỉ thêm khi editor thực sự mount (ô hiển thị không có viền input).
- `setEditorActive(active)`: nếu `!active` và DOM của ô đang chứa `document.activeElement` → `activeElement.blur()` **trước** `setState` (BB* commit ở `onBlur`; unmount trước blur = mất giá trị). Rồi `setState({ active })`.
- `componentDidUpdate`: vừa chuyển `active` false → true → focus `input,select,textarea` đầu tiên trong ô (hoặc `[tabindex]`) — vì `_onFocusCell` chạy query **trước** khi editor kịp mount.
- `onCellClick` (toggle boolean): giữ nguyên.

### 4.3 ListViewModel / NavigationModel

- `_onFocusCell(model, cell)`: sau khi xác định `fieldName` + `row` → `tracker.activate(cellKey)`; tra `context.cells` cho `previous` → `setEditorActive(false)`, cho `next` → `setEditorActive(true)`. Ô không có trong map (đã cuộn ra ngoài) → bỏ qua, state lấy lại từ tracker khi mount.
- Chỉ làm khi `editorMount === 'active'`; chế độ `always` không đụng tracker.
- Tab / Shift+mũi tên đi qua `_moveToCell` → `_onFocusCell` → tự áp dụng. Ô đích phải đang render (giống hiện tại — không tự cuộn).
- Fill handle (`fillHandle.showAtCell`) không đổi: vẫn dựa `cell-focus` + `field.editor.enable`.
- `focusout` khỏi grid (`_attachFocusOutListener`): **không** tắt editor (Excel giữ ô chọn) — assumption.

### 4.4 Tương tác các tính năng đã có / Existing features

| Tính năng | Tác động |
|---|---|
| Fill-down (`FillDown.ts`, key `fillDownVersion`) | Ô hiển thị đọc thẳng record → tự đúng; key remount chỉ còn tác dụng cho ô active. |
| Lock fields (`_vgridLockFields`) | `locked` → không bao giờ mount editor (giống hiện tại). |
| Row redraw sau sửa (`EditorChange.ts`, `notifyCellStateChanged`) | Re-render không mất `active` (state + tracker). |
| `renderCellStart/End`, `rowActions` (File No pill) | Bọc ngoài `cellUI` → không đổi. |
| Agg / bucket / footer rows | `editMode` đã false → không đổi. |
| Grid `readOnly` | Không đổi. |

### 4.5 Assumptions

- **assumption**: 1 click = chọn **và** mount editor + focus (như hiện tại click là focus input). Không có bước "chọn rồi double-click mới sửa".
- **assumption**: cột `boolean` vẫn mount checkbox (rẻ, và người dùng cần nhìn trạng thái checkbox); có thể đổi bằng `renderDisplay`.
- **assumption**: rời grid (focusout) giữ ô active.

### 4.6 Rủi ro / Risks

- **Text hiển thị khác editor**: 37 cột `renderCustom` của TMSBillListV2 (BBRef, select, date…) — nếu record chỉ giữ id / code thì ô hiển thị sẽ ra id. Phải rà từng cột (task 4.2); cột lệch → thêm `field.format` / `customRender` / `editor.renderDisplay` trong `TMSBillRecordConfigV2.tsx`.
- **Mất giá trị khi rời ô**: xử lý bằng blur chủ động (§4.2); test tay đủ loại editor (string, number, date, BBRef, select, textarea).
- **Popup BBRef đang mở** khi click ô khác: blur đóng popup — chấp nhận (giống click ra ngoài hiện nay).
- Ô active nhấp nháy 1 frame (text → input) khi click — chấp nhận.

## 5. Kiểm thử / Tests

- node:test (`pnpm test:v2`, of1-tms `webui/ui` + `webui/tms`):
  - `ActiveEditor.test.ts`: `shouldMountEditor` (always / active / locked / disabled / boolean), `ActiveCellTracker` (activate trả previous, clear, isActive), `cellKey` khớp khoá `registerCell`.
  - Source-level (như các test V2 trước): `TableDataCell` dùng `shouldMountEditor` + có `setEditorActive` blur trước setState; `NavigationModel._onFocusCell` gọi tracker; `TMSBillListV2` đặt `editorMount: 'active'`; `IVGrid` có `editorMount?`, `renderDisplay?`.
- tsc baseline 81 (`webui/tms`), `pnpm run dev-build`.
- Tay (dev, :3006): đếm input (`document.querySelectorAll('.grid-all-container input').length`) trước / sau; cuộn nhanh 3.000 bill; sửa + Tab qua 5 loại editor, giá trị giữ sau khi rời ô; fill-down; ô lock; Save Rows.
- tmsv2: vitest `__tests__/ActiveEditor.test.ts`, tsc 28, host build.

## 6. Task plan

Xem `openspec/changes/vgrid-active-cell-editor/tasks.md`. Nhánh: `ai/vgrid-active-cell-editor` off `develop` (hoặc tiếp nhánh `ai/vgrid-footer-filter-counts` nếu chưa merge — theo rule stack-unmerged-ui-branches).

## 7. Kết quả / Results (2026-12-09)

Commits of1-tms `ai/vgrid-active-cell-editor`: `0adf57f69d` (lõi / core) · `23bf49def0` (TMSBillListV2) · `48d1ee73b6` (CSS editable / locked) · `04ca48a883` (sửa theo review / review fixes). tmsv2: `ai/vgrid-sync` `692f925` → merge `ai/vgrid-company` `f99ac91`.

### 7.1 Thay đổi so với §3–§4 / Changes vs §3–§4

- **`editor.alwaysMount?: boolean`** (mới / new): cột giữ editor trên mọi dòng vì editor chứa nút / tooltip / side effect riêng. TMSBillListV2: `label` (tooltip `TMSInfoSummary`), `collect` (nút List), `dim` (select đơn vị + nút goods items), `licensePlate` (nút Edit chuyến + seed `licensePlate`). Còn ~4/40 cột mount mọi dòng.
  EN: columns whose editor carries its own buttons / tooltips / side effects keep it mounted; ~4 of 40 columns.
- **Phân biệt ô / telling cells apart** (dev yêu cầu, chọn CSS thay vì mount editor khi hover dòng): `editorStateClass` → `cell-editable` (con trỏ chữ, hover dòng → viền mờ như input) / `cell-locked` (con trỏ cấm, chữ xám). Không mount gì, dùng class DOM `cell-row-hover` sẵn có.
  EN: CSS only, nothing mounted on hover (mounting a row's editors on hover was rejected: 40 mounts per row change, flicker, data-loss risk).
- **Nút / link trong ô chưa active** (tree toggle, link `onClick`, row actions): mousedown không kích hoạt editor (`onCellClick(..., { activateEditor: false })`) — nếu không, nút bị remount giữa mousedown và click → mất click.
  EN: buttons / links in a non-active cell do not activate the editor, otherwise their click is lost.
- **Focus**: `pickInputIndex` chọn input dưới điểm click (editor nhiều input, vd Previous Fixed mỗi tracking 1 input).
- **Blur**: `_onFocusCell` blur phần tử đang focus nằm ngoài ô mới (portal BBRef / date picker) trước khi chuyển editor.
- **Đăng ký lại ô / re-register**: `componentDidUpdate` chuyển khoá `context.cells` khi react-window dùng lại instance cho field / row khác.
- **Tracker gắn record**: `ActiveCellTracker.activate(key, record)` → sort / reload không chuyển ô active sang record khác.

### 7.2 Rà cột / Column audit (§4.6, task 4.2)

45 cột có editor. Lệch & đã sửa / mismatched & fixed: `estimateTime` (giờ NCC xanh), `previousFixedCharge` / `previousExtraCharge` (mỗi tracking 1 giá trị, giữ side effect `trackings = []`), `_storageState` (editor bind `storageState`). `label`, `collect`, `dim`, `licensePlate` → `alwaysMount`. Còn lại hiển thị giống editor. Lệch nhỏ chấp nhận / minor accepted: `mode` `PORTTRANSFER_*` khác hoa thường (có sẵn ngoài edit mode), `stopLocations` liệt kê đủ địa chỉ thay vì "N Stops", `truckNo` (ẩn) hiện thêm thông tin vendor bill; các nút phụ (verify HWB, sync CDS, (i), đổi vendor) chỉ hiện ở ô active.

### 7.3 Open questions / finding ngoài phạm vi

- ~~Bug có sẵn / pre-existing `previousExtraCharge` ghi `bean["previousFixedCharge"]`~~ → **đã sửa** ở `85181046ea` (§7.6). EN: fixed in `85181046ea`.
- Path tmsv2 trong rule `brainstorms/of1-tms/CLAUDE.md` (`/c/OF1/forgejo/of1-tms-platform/of1-tms`) khác path thực tế trên máy này (`C:\OF1\of1-tms-platform\of1-tms`). Worktree port: `C:\OF1\of1-tms-platform\of1-tms-vgrid-sync`.

### 7.4 Kiểm thử / Verification

of1-tms `pnpm test:v2` 140/140 (red → green từng bước) · tsc `webui/tms` 81 = baseline · `dev-build` ✓ · `/code-review` high: 7 finding, đã sửa hết. tmsv2 vitest 195/195 · tsc ui 28 / host 37 = baseline · host build ✓. **Chưa test tay trên UI (:3006)** — task 1.2 / 5.2 còn chờ dev.

### 7.5 `editor.isEditable` — ô không sửa được / non-editable cells (`4391ca633d`, tmsv2 `6bfd10d` → `3445b0d`)

`isEditable(field, dRecord)` (hook fill-down đã dùng, giờ có type) là **công tắc đóng/mở editor theo điều kiện**: `true` → ô mount editor khi được chọn (`cell-editable`); `false` → không mount, hiện chữ (`onClick` → `customRender` → read-only) + `cell-locked`; fill-down bỏ qua dòng đó. `alwaysMount` vẫn mount nhưng mang `cell-locked`. Chế độ `'always'` không đổi.
EN: `isEditable` is the per-row switch that opens / closes the editor: true → editor on select; false → display text + `cell-locked`, fill-down skips the row.

Cột TMSBillListV2: `containerQty` (FCL), `typeOfTransport` (`typeOfTransportEditable`), `estimateTime` (không giờ NCC, `estimateTimeLocked` 15 phút trừ moderator), `truckNo` (không trackings + write cap), `fixedPayment`/`extraPayment` (`paymentEditable`), `previousFixed/ExtraCharge` (có tracking), `salesmanFullName`/`stopLocations`/`_storageState` (write cap), `sender/receiverAddress` (write cap hoặc nhánh PartnerAddress). `vendorFullName` cố ý không có (nút đổi vendor nằm trong editor).

### 7.6 `field.customTooltip` + dọn cột / cleanup (`ca094738ee`, `85181046ea`; tmsv2 `a38c6f6` → `5979704`)

- `FieldConfig.customTooltip { render(ctx, dRecord), width? }`: tooltip tùy biến cho ô hiển thị (read-only, link `onClick`, `customRender`); thắng `dataTooltip`. Dùng khi cần hover tùy biến như cột `label` (TMSInfoSummary) → `label` bỏ `alwaysMount`, editor chỉ còn input. Còn `alwaysMount`: `collect` (nút List), `dim` (đơn vị + goods items), `licensePlate` (nút Edit + seeding `licensePlate`).
  EN: custom hover content on display cells; `label` no longer needs `alwaysMount`.
- Dọn vì `isEditable` chặn mount (TMSBillListV2 luôn `'active'`, config chỉ dùng ở đây): `containerQty`/`truckNo`/`fixedPayment`/`extraPayment` dùng editor mặc định của `editor.type`; `estimateTime` bỏ nhánh giờ NCC + `disabled`; bỏ `disable` không bao giờ true ở 6 cột. Xóa code chết (`renderBtnVendorTracking`, `onShowVendorBill`, `sumFooter`, `_onLoadCustomerAddress`, `formatName`, các khối comment) + 3 import. −384 dòng.
- Bug có sẵn đã sửa: `previousExtraCharge` ghi nhầm `previousFixedCharge`; đổi mode import↔export xóa `receiverMapLg`/`senderMapLg` (typo) → `*MapLng`.
- **Đề xuất chưa làm / proposed, not done** (refactor lớn hơn, chờ dev): helper `editorCss(fieldCtx)` (≈20 chỗ lặp `cssClass + computeCssClasses`); gộp `_lockPaymentDate`/`_lockTripDate`, `_verifyPaymentInfo`/`_verifyVehicleTrip`, 6 `computeCssClasses` so khớp payment, editor `previousFixed/ExtraCharge`, `fieldDataGetter` `truckNo`/`truckInfo`, factory `sender/receiverAddress`; `customTooltip` cho `hwbNo`/`vendorFullName`/địa chỉ (INV); bỏ `customRender` trùng `dataTooltip` (`senderContact`/`receiverContact`/`description`); `computeCssClasses` trùng mặc định (`description`, `receiverContact`, `receiverAddress`); `as any` `docPlugin` (2 chỗ); `customsChannelLaf` fallback khi kênh lạ.

### 7.7 Kiểm thử / Verification (sau 7.5–7.6)

of1-tms `pnpm test:v2` 157/157 · tsc 81 = baseline · `dev-build` ✓. tmsv2 vitest 202/202 · tsc ui 28 / host 37 · host build ✓. Chưa test tay UI.

### 7.8 Bỏ `editor.renderDisplay` — hiển thị = `field.customRender` (`9c88390d33`; tmsv2 `06e13f3` → `3aca5dd`)

Quyết định dev (2026-12-09): config chỉ có **2 loại render** — **hiển thị** (cột/ô không edit được: `field.customRender`, nếu không có thì giá trị read-only) và **editor** (`editor.renderCustom`). Ô không mount editor (read-only, LOCK_FIELDS, `isEditable` false, hoặc không phải ô active ở `'active'`) đi **cùng một chuỗi** `onClick` → `customRender` → read-only. Đã xóa `editor.renderDisplay`, `renderDisplayCell` (+ override TableTreeView) và `renderInactiveEditorCell` (trùng chuỗi trong `render()`).
EN: dev decision — two kinds of render only: display (`field.customRender` / read-only value) and editor (`editor.renderCustom`); `renderDisplay` removed.

- TMSBillListV2: `estimateTime` (`renderEstimateTime`), `previousFixed/ExtraCharge` (`renderTrackingCharges`), `_storageState` (`storageState`) → `field.customRender`, **chỉ dòng data** (`d.isDataRecord()`), vì `customRender` cũng vẽ dòng Total / agg. Lợi thêm: ô read-only / bị khóa của các cột này giờ hiện đúng như editor (trước: `_storageState` trống, `estimateTime` không hiện giờ NCC).
- Lưu ý khi thêm `customRender` cho cột tổng (`TMS_BILL_SUM_FIELDS`): `withSumCellRender` chỉ gắn `amountCell` khi cột **chưa** có `customRender` → phải tự vẽ dòng Total.
- Kiểm thử: of1-tms `pnpm test:v2` 157/157 · tsc 81 · `dev-build` ✓. tmsv2 vitest 202/202 · tsc ui 28 / host 37 · host build ✓. **Flaky có sẵn / pre-existing**: `src/entity/__tests__/EntityListEditor.test.tsx` (mount, Dialog/Split) fail ngẫu nhiên 1–2 test khi chạy full suite, chạy riêng luôn pass; tái hiện cả trên `5979704` (trước thay đổi) → không liên quan grid.

### 7.9 Sửa CSS sau test tay / CSS fix after manual test (`a1ef349bca`; tmsv2 port, merge `ai/vgrid-company`)

Dev báo (ảnh Previous Fixed/Extra): `'-'` lệch trái và trỏ vào ô khóa không hiện con trỏ "không sửa được".
EN: dev report — '-' left-aligned and no not-allowed cursor on locked cells.
- Nguyên nhân con trỏ: lib CssTooltip `.tooltip-trigger { cursor: pointer }` đè `cursor` của `.cell-locked` (dấu '-' nằm trong tooltip). Sửa: `.cell-locked .tooltip-trigger { cursor: not-allowed }`, `.cell-editable .tooltip-trigger { cursor: text }`.
- `'-'` căn giữa: helper `renderLockedDash(tooltip?)` — `previousFixed/ExtraCharge` (kèm lý do "Yêu cầu file gửi thầu phụ…"), `containerQty` (không FCL; FCL giữ số căn phải).
- of1-tms `pnpm test:v2` 159/159 · tsc 81 · `dev-build` ✓. tmsv2 grid tests 136/136 · tsc ui 28 · host build ✓ (full suite: chỉ `EntityListEditor` flaky có sẵn, §7.8).

### 7.10 Tô nền ô sửa được / Editable cell tint (`2d1f65f908`; tmsv2 port)

Dev yêu cầu thử highlight các ô input được. `.cell-editable` luôn có nền nhạt `--grid-cell-editable` (mặc định `var(--amber-2, #fefbe9)`, kiểu ô input của Excel), đè zebra; hover / highlight / selected giữ nền riêng; trạng thái dòng (modified / new / deleted) và class status `bg-*` của bill (`!important`) vẫn thắng. Đổi màu: override `--grid-cell-editable` trên `.of1-tms-v-grid` (tmsv2 `.of1-v-grid`).
EN: editable cells always get a pale tint (CSS var, default amber-2); hover / selection / row state / status colors still win.

**Cập nhật / Update (`b018901c54`, tmsv2 port):** dev chọn **chỉ tô khi hover dòng** — nền luôn hiện làm ~40 cột của TMSBillListV2 vàng gần hết, mất zebra và lẫn với màu modified / status. `--grid-cell-editable` giờ tô ô sửa được **của dòng đang hover** (+ viền inset); bỏ biến `--grid-cell-editable-hover` (gộp vào `--grid-cell-editable`).
EN: dev chose hover-only tint; the always-on tint is removed.

### 7.11 Hành động click phủ cả ô / Whole-cell click action (`sender/receiverAddress`)

Dev báo: cột S.Address / R.Address bấm vào luôn chạy link, không mở được editor. Nguyên nhân: `customRender` bọc cả ô trong `<bs.Button laf='link'>` (popup `showPartnerAddress`); lõi giữ click của button/link (không mở editor) → bấm đâu cũng trúng link; mode import còn không làm gì. Ở `'always'` không gặp vì ô có quyền ghi luôn hiện editor.
EN: the whole-cell link took every click, so the editor never opened.
- Giải pháp A (dev chọn): display chỉ còn text + tooltip; popup chuyển sang icon MapPin cuối ô (`renderCellEnd: partnerAddressAction(side)`, `HOVER_ACTIONS_CLASS`, hiện khi hover dòng) — chỉ khi write cap + sender export/domestic, receiver import/domestic. Bấm text → editor; bấm icon → popup.
- **Quy tắc / rule**: cột có editor không được có display bấm được phủ cả ô — hành động phải là control nhỏ. Test guard: chỉ `containerNo` / `bookingCode` (link chỉ ở list `selector`) và `vendorFullName` (icon Award nhỏ) có link.
- Chỉ đổi config TMS (không đổi lõi grid) → không port tmsv2. of1-tms `pnpm test:v2` 162/162 · tsc 81 · `dev-build` ✓.
- **Cập nhật / Update (`b6ab75b80d`, tmsv2 port):** dev yêu cầu thống nhất → `FieldConfig.cellEndOnHover?: boolean`: `true` → grid tự bọc `renderCellEnd` trong `HOVER_ACTIONS_CLASS` (hiện khi hover dòng, nổi ở cuối ô như rowActions); `false`/không đặt → nằm trực tiếp trong ô (như cũ). Không render gì → không có pill rỗng. `sender/receiverAddress` dùng `cellEndOnHover: true`, không tự bọc class nữa.
  EN: `cellEndOnHover` — the grid wraps renderCellEnd in the hover pill; columns no longer use HOVER_ACTIONS_CLASS themselves.

### 7.12 Fill up (`bc5db62628`; tmsv2 port)

Dev yêu cầu fill-down kéo lên được. Fill handle kéo **cả hai chiều**: thả trên dòng dưới nguồn → fill down, trên dòng phía trên → fill up, ngoài vùng dòng → không fill. Helper thuần `FillDown.ts`: `fillTargetRows(source, target)` (gần nguồn trước) + `fillOverlayRange` (overlay dưới / trên ô nguồn; ước theo chiều cao dòng khi ô đích bị virtualize). `_applyFillDown` → `_applyFill`: cùng quy tắc cho 2 chiều (LOCK_FIELDS → `isEditable` → `fillDownGuard`, báo dòng bỏ qua, `onInputChange` từng dòng). Tên API giữ `fillDown*` (`fillDownFields`, `fillDownGuard`…) để không vỡ config.
EN: the fill handle drags both ways (down / up) with the same skip rules; API names kept.

### 7.13 Gom test vào `__tests__` / Tests moved into `__tests__` (`0de5a8f58d`)

Dev yêu cầu gom file test cho gọn code. 22 file `*.test.ts(x)` của of1-tms chuyển sang `__tests__` cạnh module, giống tmsv2: `vgrid/grid/__tests__` (view + model), `vgrid/entity/__tests__`, `logisticsv2/tms/bill/__tests__`, `logistics/common/vgrid-v2/__tests__`. Import / đường dẫn đọc file đã sửa; `test:v2` cập nhật; 166/166. Test không nằm trong bundle (đã kiểm tra `dist`), giữ lại theo rule TDD.
EN: tests moved into per-module `__tests__` folders (like tmsv2); not bundled, kept per the TDD rule.

### 7.14 Icon đầu ô PIC / Salesman / Person icon at the cell start (`e7b06b2247`)

Dev muốn cột PIC (`responsibleFullName`) và Salesman (`salesmanFullName`) trực quan hơn. Helper `personIconStart(nameField, Icon, cssClass)` trong `TMSBillRecordConfigV2.tsx` → `renderCellStart`: PIC `FeatherIcon.UserCheck` `text-primary`, Salesman `FeatherIcon.Briefcase` `text-info`, chỉ khi bill có người (ô trống không icon). Hiện cả lúc hiển thị và lúc sửa (`withCellEdges`). Không dùng avatar (mỗi dòng 1 request ảnh). Chỉ config TMS → không port tmsv2.
EN: icon at the start of the PIC / Salesman cells via `renderCellStart`, only when a person is set; TMS config only, no tmsv2 port.

### 7.15 Tìm cột / Find column (`a52b15700d`, `e26894296c`; tmsv2 `dd9a3ad` → `421b774`)

Nhiều cột (TMSBillListV2 ~60) → khó tìm. Nút **Find col** trên toolbar (khối Views / Cols), hoặc **Ctrl+Shift+F** khi focus / chuột trong grid:
- `view/ColumnFinder.ts` (pure): `normalizeSearch` (bỏ dấu, `đ`→`d`), `findColumns` xếp hạng: nhãn bắt đầu bằng → nhãn chứa → hint → tên field; cột hiện trước cột ẩn; `columnFlashCss(token, field)`.
- `view/ColumnFinderControl.tsx`: popup danh sách, ↑↓ / Enter / click, Esc / click ngoài để đóng; cột ẩn có nhãn `hidden`.
- `VGridContext.columnRevealer` ← `TableView.revealColumn` (gán ở `componentDidMount`, gỡ ở `componentWillUnmount`): cột ẩn → `setVisibleFieldConfig(true)` + `forceUpdateView` rồi reveal lại sau 150ms; cột `default` → `scrollToItem({ columnIndex, align: 'center' })` (header / footer cuộn theo qua `onScroll`); cột fixed chỉ nháy.
- Nháy: `<style>` tạm scoped theo `data-vgrid-flash` trên root của grid, 1.6s, keyframes `*-col-flash` — không re-render, ô render thêm khi đang cuộn cũng nháy.
- Test `__tests__/ColumnFinder.test.ts` (5) red→green; of1-tms 172/172, tsc 81, dev-build ✓; tmsv2 vitest 146/146, tsc 28/37, host build ✓.
EN: toolbar "Find col" / Ctrl+Shift+F: accent-insensitive column search; picking a column shows it if hidden, scrolls it to the middle and flashes header + cells for 1.6s. Core change, ported to tmsv2.

### 7.16 Nút Editor vào dropdown Views / Editor toggle in the Views dropdown (`5301766ce6`; tmsv2 synced)

Toolbar gọn hơn: `TableViewModePlugin` / `TableAggregationViewModePlugin` bỏ `createToolbarViewControl`; `RecordEditorControl` render trong `createViewDropdownItem` (trên Summary), kiểu hàng full-width như Summary. Khung `view-plugin-btns` chỉ render khi plugin có nút (khung rỗng vẫn vẽ vạch chia `.grid-tools`). Test `__tests__/ToolbarViews.test.ts` (2); of1-tms 174/174, tsc 81, dev-build ✓; tmsv2 148/148, tsc 28/37, host build ✓.
EN: the Editor toggle moved from its own toolbar button into the Views dropdown, above Summary; core change, ported to tmsv2.

### 7.17 Sửa §7.16: Editor về lại toolbar (chỉ icon) / Fix of §7.16: Editor back on the toolbar, icon only (`07abd3ffaa`; tmsv2 `4a42d06` → `66786c9`)

Lỗi: sau §7.16 mọi ô đều read-only. Nguyên nhân: `RecordEditorControl.render()` là nơi đồng bộ `field.editor.enable ← record.editor.enable` (ô đọc cờ này ở `TableDataCell` → `editMode`); đưa vào popover Views (chỉ mount khi mở) → không bao giờ đồng bộ. Dev chọn: kéo về toolbar nhưng bỏ chữ "Editor" — nút chỉ còn icon Eye / EyeOff, hint "Editor: on / off". Khung `view-plugin-btns` rỗng vẫn chỉ render khi có nút. Test hồi quy `__tests__/ToolbarViews.test.ts`: Editor ở `createToolbarViewControl`, không nằm trong dropdown. of1-tms 175/175, tsc 81, dev-build ✓; tmsv2 148/148, tsc 28/37, host build ✓.
EN: §7.16 left every cell read-only (the field-editor sync lives in RecordEditorControl.render, never run inside the unopened popover). Reverted to a toolbar button, icon only.

### 7.18 Độ mờ viền dòng trong Cols / Row border opacity in the Cols modal (`539aef9f06`; tmsv2 `1f1470f`)

Slider "Row borders" (0–100 %) trong modal Columns Control, chỉ áp viền ngang; màu mờ qua `@property --of1-tms-grid-row-line` (`<color>`) nên ô không tự `color-mix`. Chi tiết: `vgrid-row-border-opacity.md`. Cập nhật: mặc định 50 %; slider đổi thành "Cell borders", áp cả viền cột thân bảng (header giữ đặc) — `f430eec122`, tmsv2 `1a3c03c`. Cuối cùng (cuộn lag): chỉ checkbox hiện | ẩn viền — `a5f58bdd84`, tmsv2 `7d45945` (§7 file chi tiết). Hiện tại: độ dày Thin / Normal / Thick — `df372e268e`, tmsv2 `8b26095` (§8). Hiện tại: mức màu đặc Light / Normal / Strong — `cf8a9daae9`, tmsv2 `78530dc` (§9).
EN: "Row borders" slider in the Cols modal, row lines only, via a registered `<color>` property. Details in `vgrid-row-border-opacity.md`.

### 7.19 `renderCellEnd` inline có ô riêng / Inline cell end gets its own slot (`7d208dd9ae`; tmsv2 `0bf01c6`)

Địa chỉ dài ở TMSBillListV2 tràn khỏi khối nội dung và vẽ dưới icon cuối ô. `withCellEdges`: khối nội dung thêm `overflow: hidden`; `renderCellEnd` inline (không `cellEndOnHover`) được bọc `<div style={{ flex: '0 0 auto' }} className='… ms-1'>` nên luôn giữ chỗ. Pill hover không đổi.
EN: long content overflowed under the end icon; the content box now clips, and an inline cell end sits in its own non-shrinking slot.
