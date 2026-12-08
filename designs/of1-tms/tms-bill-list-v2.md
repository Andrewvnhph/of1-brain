# Design — UITMSBillListV2 trên VGrid v2 (màn Demo)

> Repo: `of1-platform/of1-tms` · Branch: `ai/tms-bill-list-v2` (stacked trên `ai/vgrid-to-webui-ui`, vì cần `@of1-tms/ui/vgrid`)
> Tag: `[bill,+ui]` · Date: 2026-12-04 · TODO: `brainstorms/of1-tms/mchien.md`

## 1. Phân tích UITMSBillList hiện tại / Analysis of the current list

`webui/tms/src/app/logistics/tms/bill/UITMSBillList.tsx` (1201 dòng) + `TMSBillRecordConfig.tsx` (4694 dòng), dựa trên
`entity.DbEntityList` / `grid.*` của `@of1-webui/lib`.
EN: built on the lib's `entity.DbEntityList` + `grid.*`; columns live in a 4.7k-line config.

| Phần | Nội dung |
|---|---|
| **Plugin** `UITMSBillListPlugin` | backend `tms` · `TMSBillService.searchTMSBills` (hoặc `TMSRoundUsedService.searchTMSBillsRoundUsed` khi `flagRU`) · body `{ params: SqlSearchParams }`. Filters: `search`, `searchHblNo`, `searchFileNo`, `searchCustomerFullName`, `searchVendorFullName` (STRING_LIKE). Option filters: `source` (INTERNAL_BILL), `storageState` (ACTIVE/ARCHIVED), `optDataScope` (lưu localStorage). Range `date_time` qua `withDate(n)` = đầu tháng (now − n tháng), `to` rỗng, `dateEmpty=false`. `maxReturn` 3000, chặn > 10000. ~20 builder `withXxx()` (ids, vendor, processStatus, pushBfsOne*…). |
| **Cột** (`createTMSBillRecordConfig`) | ~80 cột: định danh (File No, HWB, V.HblNo, Customer, Date/Time), vận chuyển (Mode, Transport, Truck Type, Container, Seal, Qty/Weight/Volume, Carrier, Booking, địa chỉ gửi/nhận, Stop Location), thầu phụ (Vendor, Transport Vendor, License Plate, Truck Info), tiền (Fixed/Extra/Total, Vendor Fixed/Extra/Cost, Previous*, Price Increase), trạng thái (Verify/Lock Payment/Trip, LOLO, Combine, Process Status, JOB) + `_actions`/`_ext`. Phần lớn có **inline editor** + BBRef picker + popup (tracking, vendor bill, BFSOne fee…). |
| **Toolbar** | Summary popup, Actions (Copy/Paste, BFSOne Data, Process Request), Add Row, Delete, Storage State, Favorites, filter search; filterActions: Pin filter, Pending Plans (All / ngày kế tiếp), **Check LOLO** (gọi `checkLOLOStatus`), Notification, PUSH filter (COSTING/TRUCK_INFO), Auto refresh. |
| **Views** | `table` (footer "Total Selected" = sum quantity/weight/fixed/extra/total/final/profit) · `aggregation` (Date desc mặc định / Customer / Verify Hbl No, SumAggregation 9 cột). Control panel: `TMSBillTreeExplorer` theo ngày khi view COSTING/TRUCK_INFO. |
| **Hành vi** | Click row → `getTMSBillById` → `TMSBillEditor` mở trong **tab của VGrid**. Modified row → `fw-bolder fst-italic`; `isHighlightRecord` prop. Delete `deleteTMSBills {model: ids}`. Nhiều popup (fee, sync cost, vendor rating, message). |
| **Coupling** | Config + popup đều nhận `UITMSBillList`/`grid.VGridContext` của lib → **không tái dùng trực tiếp** cho VGrid v2 (khác type). |

## 2. Mục tiêu V2 / Goal

`UITMSBillListV2` = list TMS Bill chạy trên **VGrid v2** (`@of1-tms/ui/vgrid`) + `DbEntityListV2`, đặt ở **màn Demo**
(nav "TMS Bill V2"), **không sửa** `UITMSBillList` / `TMSBillRecordConfig` hiện tại.
EN: a VGrid-v2 TMS bill list on the Demo screen; the existing list stays untouched.

### Phạm vi phase 1 (assumption) / Phase-1 scope

- **Read-only**: không inline edit, không Add/Delete/Storage state, không popup nghiệp vụ (fee, sync, LOLO, BFSOne…).
  Lý do: màn Demo là `publicPage` (không check quyền) → không cho thao tác ghi. EN: demo is public → no writes.
- Cùng search backend + cùng search params mặc định với bản cũ (filters, source, storageState=ACTIVE, `date_time`, maxReturn).
- ~35 cột chính, nhóm như bản cũ; format số tiền / ngày; pin trái File No/Customer/Date.
- Views: Table (footer Total) + Aggregation (Date desc / Customer / Verify Hbl No, sum 9 cột) — giống bản cũ.
- Header page: khoảng ngày nhanh (Tháng này / 3 tháng / 6 tháng), Reload, số record.
- Click File No → `getTMSBillById` → `TMSBillEditor` **readOnly** trong tab VGrid v2 (`addTab`).
- Column filter / sort / favorites / pin / resize: có sẵn trong VGrid v2.

### Không làm (phase sau) / Later

Inline editors + BBRef, actions/popup nghiệp vụ, Check LOLO, Pending Plans, Data Scope, RU (`flagRU`), Tree explorer theo ngày.

## 3. File / module boundary (mới hết, `webui/tms/src/app/demo/tms-bill-v2/`)

| File | Vai trò |
|---|---|
| `TMSBillListV2Logic.ts` | Logic thuần (không React/lib): build search params, date range, maxReturn guard, footer sum, format tiền/ngày. |
| `TMSBillListV2Logic.test.ts` | Test `node:test` (chạy qua `tsx` đã có sẵn trong devDeps — không thêm dependency). |
| `TMSBillListV2.tsx` | `TMSBillListV2Plugin` (backend tms) + `TMSBillListV2` (VGridConfig: cột, views, footer, onDefaultSelect). |
| `TMSBillListV2Page.tsx` | Page header (range, reload, count) + list. |
| `shell/init/DemoScreen.tsx` | Thêm nav item `tms-bill-v2-demo`. |
| `package.json` | Script `test:v2` = `node --import tsx --test <file>`. |

## 4. Data model

```ts
interface TMSBillV2SearchOptions {
  monthsBack: number;      // 0 = tháng này; range from = startOf(month − n), to = null (giống withDate(n, true))
  maxReturn?: number;      // default 3000; > 10000 → lỗi (giống bản cũ)
  storageStates?: string[];// default ['ACTIVE']
}
// body gửi BE: { params: { params: { dateEmpty: false }, filters: [...5], optionFilters: [source, storageState],
//                          rangeFilters: [{ name: 'date_time', type: 'DATE', fromValue, toValue: null }], maxReturn } }
```
Date format: `DD/MM/YYYY@HH:mm:ssZ` (compact datetime của platform, như `util.TimeRange.fromFormat()`).

## 5. Kết quả / Result

- Commit `ccb2cca55d` trên `ai/tms-bill-list-v2` (pushed). Tests 10/10 ✓ (`pnpm test:v2`), tsc 81 = baseline, webpack dev-build ✓.
- Footer: tổng 9 cột tiền/lượng hiển thị (= aggregation), **khác bản cũ** (bản cũ sum `finalPayment` — V2 không có cột này — và không sum vendor cost). EN: footer totals every amount column V2 shows.
- Chưa chạy runtime trên browser (platform FE 3000 tắt, cần login Keycloak). Dev-server TMS (3006) đang chạy cần **restart** để nhận `webpack.config.ts` mới (alias `@of1-tms/ui`).

## 6. Task plan

1. RED: `TMSBillListV2Logic.test.ts` (search params shape, range, maxReturn guard, footer sum, format).
2. GREEN: `TMSBillListV2Logic.ts`.
3. UI: `TMSBillListV2.tsx` + Page + DemoScreen.
4. `tsc` không thêm lỗi; webpack dev-build OK.
5. Review.

## 7. Follow-up — `DbEntityListV2Plugin` giữ cấu trúc `DbEntityListPlugin` / keeps the lib plugin structure

Commit `27464cfa68` (`ai/tms-bill-list-v2`). Yêu cầu dev: plugin V2 giữ nguyên cấu trúc code của `entity.DbEntityListPlugin`.
EN: dev asked for the V2 plugin to keep the lib plugin's code structure, so existing plugins port by switching the base class.

| Lib `DbEntityListPlugin` | V2 `DbEntityListV2Plugin` |
|---|---|
| `backend`, `searchParams?: sql.SqlSearchParams`, `listModel`, `recordFilter` | giống / same |
| `addSearchParam` / `removeSearchParam` / `getSearchParams` (→ `searchParams.params`) | giống / same |
| `update`, `updateByRecordId(uiList, r)`, `addOrUpdate*(uiList, …)` | giống; refresh = `uiList.refreshView()` |
| `loadData(uiList)` (override → `createBackendSearch(uiList, { params: this.searchParams }).call()`) | giống / same |
| `createBackendSearch` / `createBackendDelete` / `backendDelete` (dialog confirm) / `createBackendChangeState` / `backendChangeState` / `_getEntityLabel` | giống; thêm `withFail` → `uiList.onLoadDataFail` |

- `DbEntityListV2` gọi `plugin.loadData(this)` (mount + `reloadData`); plugin gọi lại `onPostLoadData` → `update` → `onLoadDataSuccess`.
  EN: the list calls `plugin.loadData(this)`; the plugin calls back into the list, same flow as the lib.
- Bỏ: API promise `fetch/search/deleteRecords/changeStorageState(IGridBackend)` và guard bỏ response cũ khi reload liên tiếp (lib cũng không có).
  EN: removed the promise API and the stale-response guard (the lib has neither); `IGridBackend` stays only for grid favorites.
- `buildTMSBillSearchParams` trả `SqlSearchParams` trần; `TMSBillListV2Plugin.loadData` bọc `{ params }` như `UITMSBillListPlugin`.

## 8. Follow-up — `TMSBillListV2Plugin` = bản sao `UITMSBillListPlugin` / a verbatim copy

Commit `37d70bc4c8`. Dev: "làm như bản gốc, ko tự ý sáng tạo".
EN: dev asked to follow the original exactly, with no invented code.

- `TMSBillListV2Plugin` chép nguyên `UITMSBillListPlugin` (constructor, `loadData`, `withDate`/`withDateTime` dùng `util.TimeRange`, các `withXxx`). Diff chỉ 2 dòng: class cha `DbEntityListV2Plugin` + kiểu param `loadData(uiList: DbEntityListV2<any>)`.
  EN: a verbatim copy; the diff is only the base class and the `loadData` param type.
- Xoá `buildTMSBillSearchParams` / `monthRangeFrom` / `TMSBillV2SearchOptions` (+ test) — §4 "Data model" ở trên không còn đúng.
  EN: removed the hand-written search builders; §4 above is superseded.
- Page Demo tạo plugin như `app/logistics/tms/init.tsx`: `new TMSBillListV2Plugin({ dataScope: pageContext.getFunctionDataScope() }).withDate(2)`; bỏ nút range tự thêm.
  EN: the demo page builds the plugin like the main bill screen; the invented range buttons are gone.

## 9. Fix UI VGrid — header-group + toolbar / clearer groups, toolbar flush on the grid

Commit `fe9339876d`. Dev feedback (screenshot): header-group chưa rõ; nhóm Views/Cols cách xa bảng.

- Nguyên nhân: ô group căn giữa + cùng nền header, ô trống (cột không group) trông như 1 group, không có vạch ranh giới; hàng `bottom-toolbar` rỗng (`pt-1`) + `pb-1` + `margin-bottom` tạo khoảng trống.
  EN: centered same-color group cells, empty cells looking like groups, no boundaries; an empty filter row plus padding made the gap.
- Sửa: nền group riêng (`--grid-cell-header-group`), label căn trái (group rộng vẫn đọc được), accent bar cyan + separator mỗi ranh giới group, ô không group → `cell-header-group-empty`; hàng filter chỉ render khi có filter/filterActions, bỏ `pb-1`/margin; `File No.` vào group Bill.
  EN: distinct group band, left label, accent + separator per group, empty cells blank; filter row only when needed; File No. in the Bill group.
- Follow-up commit `30e4092b64` (dev): group-header **căn giữa**, **bỏ accent bar xanh** đầu group. EN: centered labels, accent bar removed.

## 10. Toolbar filters — `DbEntityListConfigTool.TOOLBAR_FILTERS`

Commit `7045ada8a3`. Toolbar `TMSBillListV2` dùng đúng dòng của `UITMSBillList`: `filters: [...DbEntityListConfigTool.TOOLBAR_FILTERS(!!plugin.searchParams, 'filter')]`.
EN: same toolbar filter line as the old list.

- `DbEntityListConfigTool` gốc gắn type lib (`grid.VGridContext`, `grid.WGridFilter`, `entity.DbEntityList`) → bản copy `app/logistics/common/vgrid-v2/DbEntityListConfigTool.tsx`, diff chỉ ở import/type.
  EN: the original is tied to lib grid types, so a V2 copy differs only in imports/types.
- VGrid v2 chưa có `WGridFilter` / `RECORD_FILTER_HANDLER` → copy từ lib vào `webui/ui/src/vgrid/grid/{WGrid.tsx,event/index.tsx}` + shim `WStringInput`.
  EN: ported the lib's `WGridFilter` + filter handler into VGrid v2.

## 11. Bug — wheel trên cột fixed-left/right ra vùng trắng / blank fixed panels on wheel

Commit `8060e8a67a`. Triệu chứng: ở cuối bảng hoặc khi dữ liệu không đủ để scroll, lăn chuột trên cột fixed-left/right → phần lớn bảng trắng, chỉ còn vài dòng cuối.
EN: wheeling over the pinned columns at the end of the list (or on a short list) blanked most of the table.

- Nguyên nhân: `TableView._nativeWheel` tính `scrollTop = max(0, state.scrollTop + deltaY)` — **không chặn trên**. react-window 1.8 `scrollTo()` cũng không clamp trên → render dòng cho offset vượt nội dung; `onScroll` đẩy offset sai sang fixed-left/right/aggregation; offset còn cộng dồn mỗi lần lăn.
  EN: the wheel handler had no upper bound; react-window doesn't clamp either, so the bad offset rendered blank rows and was synced to the fixed panels, growing with every wheel tick.
- Sửa: clamp `scrollTop`/`scrollLeft` bằng `clampScrollOffset` (đã có, dùng cho restore scroll) theo kích thước `.of1-tms-v-grid-scrollable`; không gọi `scrollTo` khi offset không đổi.
  EN: clamp to the scrollable content with the existing `clampScrollOffset`; skip no-op scrolls.

## 12. Fix Data Scope — giống màn Bill Planning gốc / same data scope as the original

Commit `1d35c8567c`.

- Nguyên nhân: nav "TMS Bill V2" dùng `publicPage` → không bọc `FunctionPermissionRenderUI` + `p.withFunctionPermission(perMap.get('tms-bill'))` → `pageContext.getFunctionDataScope()` không phải scope của `tms-bill` → option/default của filter Data Scope (`optDataScope`) khác bản gốc. Thêm nữa page chưa dùng `useOwnerScopeAsDefault`/`source` như `TMSBillScreenTabs`.
  EN: the public page skipped the function-permission wrapper, so the data scope wasn't the `tms-bill` one; the plugin options also differed from the original tabs.
- Sửa: đăng ký bằng `page("TMS Bill V2", TMS_BILL, 'tms-bill', …)` (export `TMS_BILL` từ `BillScreen.tsx`); Page: write cap → `{ source: 'INTERNAL_BILL', dataScope, useOwnerScopeAsDefault: true }.withDate(2)`, ngược lại `{ dataScope }.withDate(2)`. Bỏ `withFilterByCompanyId(selectCompanyId)` (không có company selector → no-op).
  EN: register with the `tms-bill` function code and build the plugin like the original tabs.
- Hệ quả: màn Demo "TMS Bill V2" giờ cần quyền `tms-bill` (không còn public). EN: the demo now needs the `tms-bill` permission.

## 13. Search box — 1 ô, chế độ Local | Online / one box, Local | Online mode

Commit `ee48e225ad`. Vấn đề: 2 ô "Filter Expression" (lọc local) + "Search Term" (search server) đứng cạnh nhau gây khó hiểu. Dev chọn: gom 1 ô + switch Local | Online.
EN: two side-by-side boxes confused users; merged into one box with a mode switch (dev's choice).

```
[Local|Online] 🔍 Filter 3000 loaded records...  ✕  24 / 3000   MAX  DATA SCOPE  DATE  [⚙‹]
```

| | Local | Online |
|---|---|---|
| Khi nào lọc / When | mỗi phím gõ / every keystroke | Enter |
| Lọc gì / What | `model.getRecordFilter().withPattern()` trên record đã tải | `searchParams.filters[search].filterValue` + `reloadData()` |
| Hint | `shown / total` | placeholder "Search on the server (Enter)..." |

- Đổi mode giữ chữ đã gõ, xoá filter của mode cũ → **luôn chỉ 1 filter hoạt động**; local→online có chữ thì search server ngay, online→local reload nếu đang có server term. EN: one active filter at a time.
- Mode lưu `storage` (`of1-tms-vgrid-search-mode`); mặc định theo `defaultFilterMode` ('search' → Online); `enableSearch=false` → chỉ Local, không switch.
- Panel nâng cao (offcanvas) + badge giữ nguyên, icon đổi Search → Sliders; panel set server term → box chuyển Online.
- Logic thuần `vgrid-v2/SearchFilterLogic.ts` (`initialSearchMode`, `get/setServerSearchTerm`, `planModeSwitch`, `filterCountLabel`) — 9 test.
- Chỉ áp cho bản V2 (`app/logistics/common/vgrid-v2/`); `DbEntityListConfigTool` gốc không đổi. EN: only the V2 tool changed.
- Layout (commit `d222666a87`): 3 cột CSS grid `1fr auto 1fr` — trái trống · **giữa: [Local|Online] + ô search (+ `shown / total`), căn giữa** · phải: badge + panel nâng cao. Nút mode đang chọn tô `--cyan-9` inline vì `.grid-actions .btn` của toolbar ép nền trong suốt.
  EN: three-column grid, search centered; active mode button styled inline.
- Badge (commit `953e21a421`): Max / filter / option filter / range — cùng tập với lib `_renderFilterLabels` — chuyển xuống **hàng 2 cột giữa, dưới ô search**, kèm giá trị hiện thời (`Max: 3000`, `Data Scope: <optionLabel>`, `Date: 01/10/2026 → …`). Cột phải chỉ còn nút panel nâng cao. Logic: `describeSearchParams`, `formatRangeValue`.
  EN: badges moved under the search box with their current values.
- Bố cục cuối (commit `1e214361fc`), cột giữa là grid 2x2 / final layout:
  ```
  Local   [🔍 input search ✕] 24/3000
  Online  Max: 3000  Data Scope: Company  Date: 01/10/2026 → …
  ```
- Commit `c539852c96`: bỏ icon kính lúp; nút panel search nâng cao nằm ngay sau ô input (cột phải trống). EN: no search icon; advanced button next to the input.
  ```
  Local   [input search ✕][⚙‹] 24/3000
  Online  Max: 3000  Data Scope: Company  Date: 01/10/2026 → …
  ```

## 14. Toolbar 1 hàng + nút Delete / one-row toolbar + Delete

Commit `46251b500a`.

```
[Views][Cols][⚙][🐞]     Local  [input search ✕][⚙‹]                       [🗑 Del]
(dưới-trái / bottom-left) Online Max: 3000  Data Scope: …  Date: …   (dưới-phải / bottom-right)
```

- `VGridToolbar.renderLargeScreen`: 1 hàng `.toolbar-row` (`grid 1fr auto 1fr`, `align-items: end`) — trái: Views/Cols/favorites/debug + `filterActions`; giữa: `filters`; phải: `actions` + `dropdownActions`. Thay cho 2 hàng top/bottom cũ. Áp cho mọi list VGrid v2 (small screen giữ nguyên).
  EN: tools, search and actions share one bottom-aligned row; applies to every VGrid v2 list on large screens.
- Delete: `DbEntityListConfigTool.TOOLBAR_ACTION_DELETE` (vgrid-v2, copy lib) + `TMSBillListV2` actions `TOOLBAR_ACTION_DELETE(!pageContext.hasUserDeleteCap(), T('Del'))` + `onDeleteAction` chép nguyên `UITMSBillList` (`TMSBillService.deleteTMSBills { model: ids }`).
  EN: Delete copied from the original list (same permission check and backend call).
- Page bỏ `writeCap={false}` → checkbox chọn dòng theo quyền trang (`tms-bill`), cần để chọn dòng xoá. **List không còn read-only** cho user có quyền ghi/xoá.
  EN: the list is no longer forced read-only; selection follows page capabilities.
- Nút DB Search (commit `20776247a9`): gộp với ô input thành 1 input group `.of1-tms-search-box` — `[input][✕] | [⚙ Filters]`, viền bo 4px chung, focus-within → viền + ring cyan; nút ghost (trong suốt, vạch ngăn trái), hover nền `--cyan-3`. Bỏ khối `btn-primary` + `ChevronLeft`.
  EN: the advanced-search button is now a ghost "Filters" button inside the search input group.

### 14.1 Style hiện đại cho toolbar / modern toolbar styling (commit `4e3c8bb210`)

| Thành phần / Part | Style |
|---|---|
| Mọi `.btn` toolbar | bo 6px, transition 150ms, `:focus-visible` ring cyan, `:active` nhấn xuống 1px |
| Tools trái (Views, Cols, fav, debug) | cao 26px, nền `--slate-1`, viền `--slate-6`, shadow nhẹ; hover `--slate-3` |
| Actions phải | cao 26px, nền `--cyan-9` + shadow; hover `--cyan-10`; `del` → đỏ `--red-9/10` (class `of1-tms-action-<name>` trên EventButton) |
| Local / Online | pill (`.of1-tms-search-mode`), active nền cyan |
| Option search hiện tại | chip trung tính "label **value**" (`.of1-tms-search-param`) thay badge xanh lá |
| Search box | 380×28, bo 8px, shadow; `[input][✕] \| [⚙ Filters] \| [⟳]` — nút **Reload** mới gọi `reloadData()` |

## 15. Loading khi reload / search xuống server / loading screen for server loads

Commit `33dcbbfeb5`. Trước: chỉ lần tải đầu có skeleton; Reload, search Online, Submit panel nâng cao (đều qua `reloadData()` → `markLoading(true)`) không có phản hồi.
EN: previously only the first load showed a loading UI.

- `loadingUI(isLoading, firstLoadDone)` (`webui/ui/src/vgrid/entity/LoadingState.ts`): `skeleton` (lần đầu) · `overlay` (các lần sau) · `none`.
- Overlay (`DbEntityListV2.renderLoadingOverlay`): phủ toàn list (gồm toolbar → chặn bấm trùng), nền mờ + blur, progress bar cyan chạy ở mép trên, thẻ spinner "Loading…" ở giữa; grid giữ nguyên bên dưới (không mất scroll / tab / view). Hết khi `onLoadDataSuccess` / `onLoadDataFail`.
  EN: overlay over the kept grid; cleared on success or failure.
- Giới hạn: `TMSBillListV2Plugin.loadData` (copy gốc) return sớm khi `maxReturn > 10000` mà không tắt loading → overlay sẽ treo; UI hiện chỉ cho chọn tối đa 10000 nên chưa xảy ra.
  EN: the copied `loadData` returns early above 10000 without clearing loading; not reachable from the UI today.

## 16. Footer Total: ghim / tự ẩn / pin or auto-hide

Commit `ed83d389b8`. Yêu cầu: "Cột total cho option ghim hoặc chỉ show khi chuột lia xuống chân trang".
EN: the Total footer row can be pinned, or shown only when the mouse reaches the bottom of the table.

- Logic thuần `webui/ui/src/vgrid/grid/view/FooterState.ts` (+ test): `footerLayout(pinned, hover)` → `{reserveSpace, show, overlay}`; `isNearBottom(clientY, bottom, zone)`; `readFooterPinned(stored)` (mặc định ghim).
  EN: pure logic + tests; default is pinned.
- **Ghim** (mặc định): giống bản gốc — Total luôn hiện dưới hàng dữ liệu, chiếm chiều cao riêng.
  EN: pinned = original behaviour.
- **Bỏ ghim**: hàng dữ liệu dùng cả chiều cao footer (`getTableDataHeight()`); Total hiện dạng overlay (`.of1-tms-v-grid-footer-overlay`, có bóng + animation) ở đáy mỗi `grid-container` (fixed-left / default / fixed-right), phía trên track scrollbar ngang 12px, khi chuột cách đáy bảng ≤ chiều cao footer + 12 + 24px. Footer mount lại tại `scrollLeft` hiện tại (`initialScrollLeft`).
  EN: unpinned = rows take the full height; the footer appears as an overlay when the mouse is near the bottom.
- Nút tròn Lock/Unlock ở góc dưới-trái (trên ô footer cột control, thường trống), chỉ hiện khi footer đang hiện; lưu `localStorage` key `of1-tms-vgrid-footer-pinned` (áp cho mọi VGrid v2).
  EN: Lock/Unlock toggle at the bottom-left, saved in localStorage for all VGrid v2 tables.
- Không đổi: chế độ Summary (vẫn footer cố định).
  EN: summary mode unchanged.
- Giả định: khi không có scrollbar ngang vẫn chừa 12px dưới overlay (đơn giản, căn đều 3 container).
  EN: assumption — the overlay always sits 12px above the bottom, even without a horizontal scrollbar.
- **Fix `d75450b5ca` — Total che thanh scroll ngang / Total covered the horizontal scrollbar:** `grid-container` cao hơn nội dung ~17px (`scrollAreaH` trừ `5 + 12`), overlay đặt theo `bottom` của container nên rơi đúng lên scrollbar. Nay chính grid footer được `position: absolute` với `top = footerOverlayTop(dataTop, dataHeight, footerHeight, 12)` (đáy grid dữ liệu trừ track scrollbar) — vẫn là `.grid-container > .grid` nên giữ style cell. Nút ghim canh giữa hàng Total (`getFooterTop()`), không còn đè đầu trái scrollbar.
  EN: the container is taller than its content, so a bottom-anchored overlay landed on the scrollbar; the footer grid is now placed from the data grid's bottom, right above the scrollbar, and the pin button follows the Total row.

## 17. Chuyển sang screen TMS Bill / moved to the TMS Bill screen

Commit `76623a1381`. `TMSBillListV2Page` được đăng ký là menu con **"Bill Planning V2"** của **"TMS Bill"** (`webui/tms/src/shell/init/BillScreen.tsx`), giữa "Bill Planning" và "House Bill"; `feature: TMS_BILL`, `functionCode: 'tms-bill'` (dùng chung với "Bill Planning" — `TmsNavItem.functionCode` cho phép) → quyền + data scope như list gốc. Đã gỡ khỏi `DemoScreen.tsx` (chỉ còn "VGrid Demo").
EN: registered as the "Bill Planning V2" child of "TMS Bill" with the same functionCode as "Bill Planning"; removed from the Demo screen.
- Commit `7d03b906bd`: code chuyển từ `webui/tms/src/app/demo/tms-bill-v2/` sang **`webui/tms/src/app/logisticsv2/tms/bill/`** (`TMSBillListV2.tsx`, `TMSBillListV2Logic.ts`, `TMSBillListV2Page.tsx`; `git mv`, không đổi logic). Các path `app/demo/tms-bill-v2/...` ở các mục trên là vị trí cũ.
  EN: the code now lives in `app/logisticsv2/tms/bill/`; `app/demo/tms-bill-v2/` paths in earlier sections are the old location.

## 18. Migrate toàn bộ cột `createTMSBillRecordConfig` / all original columns

Commit `51768ccec7` (`ai/tms-search-box-compact`). TODO: migrate mọi cột trừ `FIELD_INDEX`, `_copy`, `label`.
EN: every original column except FIELD_INDEX, _copy and label.

- `logisticsv2/tms/bill/TMSBillRecordConfigV2.tsx` = **copy nguyên văn** `TMSBillRecordConfig.tsx`, chỉ đổi `grid` → `import * as grid from '@of1-tms/ui/vgrid/grid'`, import tương đối → `app/logistics/...`, `UITMSBillList` (type) → `TMSBillListV2`.
  EN: verbatim copy on VGrid v2 types.
- Bỏ: `FIELD_SELECTOR` (V2 có `fieldSelector()`), `FIELD_INDEX`, `_copy` + `WTMSGridInsertRow`, `label` (V2 giữ `fieldOnSelect`), control items add/del, `summary` (renderSummary dùng component lib), `TMS_BILL_PIN_FILTER_TOOL.applyPinHeaderRender` (thuộc toolbar pin filter, V2 chưa có).
  EN: dropped the index/copy/label columns plus row controls, summary mode and pin-filter headers (toolbar features).
- **Bridge (dev chọn phương án 1)**: helper TMS gõ kiểu lib grid (`updateTMSBillData`, `onSaveTMSBillModified`, `WBtnMail`, `NotificationMessage`, `ConfirmContainerNo`, `renderBtnTrackingAPI`, `WBtnTMSBillRuJobTracking`, `dimCol`, `ENTITY_COLUMNS`, `onRenderCellHeaderMultiplier`) gọi qua 1 khối cast duy nhất `toLibGridContext` / `toLibDisplayRecords` / `toLibFieldConfig` / `toLibOnInputChange` / `fromLibFieldConfig(s)`. Runtime: các helper chỉ dùng `getVGrid()`, `uiRoot.props`, `model.*`, `cells` — VGrid v2 có đủ; `_state` cùng key.
  EN: one documented cast block; the helpers only use APIs VGrid v2 also has.
- **Code cũ không đổi**: `TMSBillRecordConfig`, `UITMSBillList`, các helper không bị sửa.
  EN: the original list and helpers are untouched.
- `TMSBillListV2`: props `type?/view?/readOnly?`; copy từ `UITMSBillList`: `multiplierBean`, `entityState`, LOLO / reminder filter (`processLOLOFilter`…), `getOverdueDays`, `onPostLoadData`, `showPopUpTMSVendorRating`, `onShowTMSBillFee(Change)`, `onShowCombinedShippingPaidBillFee`. Mọi truy cập field instance trong config đều lazy (callback) → an toàn dù `createVGridConfig` chạy trong constructor base.
- Cột tổng không có `customRender` (quantity, weight, fixedPayment, extraPayment) → `withSumCellRender` gắn `amountCell` để dòng Agg/Total vẫn hiện (VGrid v2 chỉ vẽ ô agg qua `customRender`).
- Giả định / assumption: **chưa bật inline edit** (không truyền `record.editor`) vì V2 chưa có toolbar Save; các nút trong ô (vendor rating, sync cost, LOLO, mail, job tracking…) vẫn hoạt động. Row height theo VGrid v2 (bỏ `computeDataRowHeight`). Cột `profit` của V2 cũ không có trong bản gốc → không còn.
- Test `TMSBillRecordConfigV2.test.ts` (trong `test:v2`): tập cột V2 = gốc − `_copy`/`label`, đúng thứ tự.

### 18.1 Dòng nhóm Agg + filter cột / group rows + column filter (commit `25657594ea`)

- Dòng nhóm (bucket, vd `All[3000]`, `Invalid date[581]`) hiện `0` ở Total / Vendor…: record của bucket luôn là `{}` (`AggregationModel._addDisplayRecord`) nhưng `TableDataCell` vẫn gọi `customRender` cho cả `agg` lẫn `bucket`. Fix core VGrid: `aggCellHasContent(type)` (`view/AggRowHeight.ts`) → chỉ dòng `agg` (Total) vẽ nội dung. Đồng bộ tmsv2 `862b2d8`.
  EN: bucket rows carry an empty record but still ran customRender; only Total (agg) rows draw cell content now.
- Bỏ `grid.FILTER_BUTTON` (kính lúp) ở 5 header (`vendorCostStatus`, `_verifyPaymentInfo`, `_lockPaymentDate`, `_verifyVehicleTrip`, `_lockTripDate`) và header tuỳ biến `processStatus` (nút sort + kính lúp, che mất label) → header mặc định VGrid v2 có menu sort + filter cột (các cột vẫn `filterable: true`).
  EN: magnifier headers removed; the VGrid v2 header menu gives sort + column filter.

## 19. Page control (thanh nút chân list) / footer page control — commit `5e68217557`

TODO: "Clone các chức năng TMSBillController sang đây". Không có class `TMSBillController` → giả định = `UITMSBillListPageControl` (`footer.page` của `UITMSBillList`: Save, Collect, Request OPS, Combine Trip, BFSOne template, LOLO vendor mail, report vendor, import Excel…).
EN: no `TMSBillController` exists; assumed to be `UITMSBillListPageControl`, the old list's footer button bar.

- `logisticsv2/tms/bill/TMSBillListV2PageControl.tsx` = copy nguyên văn class + 2 popup list riêng (`TMSReportVendorBill`, `TMSBillAccountingList` — vẫn là list lib, đổi `grid.` → `libgrid.`). `updateTMSBillData` / `onSaveRows` import từ file gốc (không copy).
- `TMSBillListV2`: `footer.page` render `<TMSBillListV2PageControl context={ctx} />`, ẩn khi `hideToolBar` / `type == 'selector'` (giống gốc); copy `onShowUIMessageCustomerFCL`.
- `LibGridBridge.ts`: gom mọi cast lib ↔ V2 (chuyển từ `TMSBillRecordConfigV2`), thêm `toLibListPlugin` (UITMSBillMessage) + `toLibEntityList` (sendLOLOVendor, TMSBillMissingVendorDialog) — các helper này chỉ dùng `props.plugin`, `getListModel()`, `getVGridContext()`.
- Diff copy vs gốc: 40 dòng, toàn là đổi type / bridge. Test `TMSBillListV2PageControl.test.ts`: tập method V2 = gốc.

### 19.1 Bật inline edit / inline editing on — commit `5df63ddd5b`

- Dev: "View lại chưa edit được dữ liệu". Nguyên nhân: §18 giả định read-only nên `TMSBillListV2` không truyền `record.editor`; page cũng không truyền `type='page'` (màn gốc `init.tsx` có) → `editor.enable = type === 'page'` = false.
  EN: the list didn't pass `record.editor` and the page didn't pass `type='page'`, so all editors were disabled.
- Sửa: `record.editor = billRecord.editor` (config gốc: `supportViewMode: ['aggregation', 'table']`, xoá khi không có write cap / readOnly) + `<TMSBillListV2 type='page' />`. Giả định §18 "chưa bật inline edit" hết hiệu lực.
- Lưu: ô V2 tự `markModified()` khi đổi giá trị → nút Save (`TMSBillListV2PageControl` → `onSaveRows`) gửi `saveTMSBillModels`. Các khoá sửa của bản gốc (lock payment / trip / điều vận) giữ nguyên.
- View Tree (Collect) (`viewMode: 'tree'`) không nằm trong `supportViewMode` → không edit, giống gốc chỉ table + aggregation.

## 20. Fill-down cột BBRef / fill-down on BBRef columns — commit `c48a074008` (+ tmsv2 `75c3f71`)

- Nguyên nhân: fill-down copy đúng dữ liệu, nhưng editor lib `BBRefEntity` (BBRefTMSCustomer, BBRefTMSCarrier, BBRefUnit, BBRefAccount, BBRefVehicleFleet, BBRefTMSPartnerAddress, BBRefLocation) chỉ đọc `bean[labelField]` trong constructor (`getDerivedStateFromProps` trả nguyên state) → `cell.forceUpdate()` vẫn hiện chữ cũ; Enter/Tab với `allowUserInput` ghi lại chữ cũ + id null.
  EN: data was copied but BBRef editors never re-read the bean.
- VGrid: `view/FillDownVersion.ts` — mỗi lần fill tăng version theo record (WeakMap, không lưu vào record → không gửi BE); `TableDataCell` dùng làm `key` của editor → dòng được fill remount editor. Áp cho mọi cột, không cần sửa từng cột.
- Rà soát 47 cột có editor — field phụ cần copy kèm label:

| Cột | Fill kèm |
|---|---|
| `customerFullName` | `customFillDownFields` = `onPostUpdate`: customerId, customerPartnerId, salesmanAccountId, salesmanFullName; đổi customer → xoá payOnBehalf* + địa chỉ sender*/receiver* (khi có LocationId) |
| `payOnBehalfCustomerName` | payOnBehalfCustomerId |
| `salesmanFullName` | salesmanAccountId |
| `carrierFullName` | carrierId |
| `vendorFullName` | vendorId |
| `senderAddress` / `receiverAddress` | *PartnerAddressId, *LocationId, *LocationAddress, *InvAddress, *MapLat, *MapLng |
| `truckType`, `quantityUnit` | — (id = chính field) |
| còn lại (string / số / ngày / select) | — |

- Không replicate (side-effect, cần dev quyết): `truckType` (gọi `updateVehicleTypeByCoordinator` + popup phí), `vendorFullName` (popup phí / tracking), `licensePlate` / `previous*Charge` (cờ trackings — vẫn chạy qua `onInputChange` chung). `stopLocations` (mảng có id của bill nguồn) fill-down sẽ copy tham chiếu mảng → nên tránh fill cột này.

## 21. Khoá cột theo record — `_lockFields` / per-record column locks — commit `5eb362bf32` (+ tmsv2 `e32b3ca`)

Dev: thay wrapper `renderCustom` (khoá editor theo điều kiện) bằng: list tính lại rec trước khi render, gắn `_lockFields: [...]` vào rec; khi render ưu tiên `_lockFields` để quyết định cột có được edit không.
EN: replace the editor wrapper with a per-record `_lockFields` computed before each render.

```
VGrid.render() ─► context.prepareRecords() ─► recordPreparer(rec) = DbEntityListV2.computeRecord(rec)
                                                 └─ TMSBillListV2: rec._lockFields = tmsBillLockFields(rec)
TableDataCell.render: editMode && field.editor && !isFieldLocked(rec, field) ? editor : read-only (customRender / format)
ListViewModel: không hiện fill handle trên ô khoá; fill-down bỏ qua dòng có cột bị khoá
```

- VGrid (`grid/model/LockFields.ts`): `LOCK_FIELDS = '_lockFields'`, `isFieldLocked(record, field)` (mảng không hợp lệ → không khoá).
- `VGridContext.recordPreparer` + `prepareRecords()`: chạy cho mọi record **đầu mỗi `VGrid.render`** — vì sau push cost / thông tin xe, `updateTMSBillData` chỉ `forceUpdateView()` (không qua list) nên khoá phải tính lại ở render.
- `DbEntityListV2.computeRecord(record)`: điểm override, mặc định no-op; chỉ gắn làm `recordPreparer` khi subclass override (list khác không tốn vòng lặp).
- TMS: `TMSBillListV2Logic.tmsBillLockFields(bill)` thuần + `TRUCK_LOCK_FIELDS` / `FEE_LOCK_FIELDS` — cùng luật wrapper gốc (cost pushed → fee; vehicle info pushed / dispatcher LOCKED → truck; có push → + hwbNo, label; cả hai → + truckType; vehicle info → + truckNo). Bỏ wrapper + `TRUCK_LOCK_FIELDS` local trong `TMSBillRecordConfigV2`.
- Hiển thị ô khoá: đường read-only chuẩn của VGrid (onClick → customRender → format), tương đương `readOnlyCell()` cũ.
- `_lockFields` nằm trên record → được gửi kèm khi Save (giống `_state`, `log`, `_loloMatch` của bản gốc) — BE bỏ qua field lạ.
- tmsv2: port phần grid; tmsv2 không có `DbEntityListV2` → list tmsv2 tự gán `context.recordPreparer` nếu cần.

## 22. Key khoá thư viện, báo dòng fill bị bỏ qua, guard địa chỉ — commit `e177b6a17d` (+ tmsv2 `168d81a`)

- **Key cố định**: `LOCK_FIELDS = '_vgridLockFields'` (đổi từ `_lockFields`) — tiền tố `_vgrid` thuộc thư viện, không trùng field DB / entity; một field DB tên `_lockFields` không còn khoá gì.
- **`DbEntityListV2.computeLockFields(record): string[]`** thay `computeRecord`: subclass chỉ trả danh sách cột; list tự ghi `record[LOCK_FIELDS]` (gắn `recordPreparer` chỉ khi override). `TMSBillListV2.computeLockFields` → `tmsBillLockFields(bill)`; list không còn import `LOCK_FIELDS`.
- **Fill-down báo dòng bị bỏ qua** (`grid/view/FillDown.ts`, thuần): mỗi dòng đích → `fillDownSkipReason` theo thứ tự *khoá (`LOCK_FIELDS`) → `editor.isEditable` → `editor.fillDownGuard(root, child)`*; dòng bị bỏ qua gom vào list `{ displayRow, reason }`; xong → `notificationShow('warning', '<Cột>: n / m rows not copied', ...)`, mỗi dòng một lý do: `Locked: rows 5, 7` · `Khác Customer: row 9`.
- **`editor.fillDownGuard(root, child)`** (mới, IVGrid): trả lý do để bỏ qua dòng, `null` để copy — kiểm tra trước khi ghi giá trị.
- **Địa chỉ sender / receiver**: `fillDownGuard: sameCustomerAndModeGuard` — chỉ copy sang bill cùng `customerId` **và** `mode` (địa chỉ thuộc customer, phụ thuộc import / export); khác → 'Khác Customer' / 'Khác Mode'; nguồn không có customer → bỏ qua.
- Lý do mức thư viện (`Locked`, `Not editable`) tiếng Anh; lý do của cột do app đặt (TMS: tiếng Việt).

## 23. Căn lề ô / cell alignment — commit `f938182e2a`

- Triệu chứng: dòng bị khoá ở cột Vendor (hiển thị bằng `customRender`) chữ nằm giữa ô, dòng sửa được chữ căn trái.
- Nguyên nhân: CSS lib `.tooltip-container .tooltip-trigger { display:flex; justify-content:center; align-items:center }` không bị lưới override → mọi chữ bọc `CssTooltipToggle` không ghi rõ căn lề đều căn giữa: toggle hàng (`flex-hbox` không `justify-content-*`: Notes, `UITMSBillUtils.renderTooltip` của sender/receiverAddress) căn giữa ngang qua `justify-content`; toggle cột (`flex-vbox`: Vendor, Stop Location) căn giữa ngang qua `align-items`.
- Định dạng thống nhất: **chữ căn trái** (như `.cell-text`), số / ngày căn phải (`.cell-number`, `.cell-date`), icon / trạng thái căn giữa khi cột tự ghi `justify-content-center` / `text-center`.
- Sửa: VGrid `stylesheet.scss` — `.tooltip-container > .tooltip-trigger:not(.flex-vbox):not([class*="justify-content-"]) { justify-content: flex-start }` trong ô; `vendorFullName` toggle `flex-hbox justify-content-start`; `stopLocations` toggle `flex-vbox align-items-start`. Các cột trạng thái (`_verify*`, `_lock*`, `customsSupervisionRequired`, `_ext`…) giữ căn giữa (có class riêng).
- tmsv2 không bị (CssTooltip của `wbootstrap/core` không có rule căn giữa) → không port.

## 24. Nút dòng UITMSBillList + chèn div đầu / cuối ô — commit `54ba44dd9a` (+ tmsv2 `1419235`)

Bản gốc (ảnh dev): `[🗑 control 'del'] [☐] [🔒 244 FIELD_INDEX] [➕ _copy] [⚠ ✎ label editor] File No`.

- Lần 1 (`7659c48621`): `RowHeadExt` — gom mọi nút vào ô `_rowNum`. **Dev bỏ**: không để Delete ở cột số dòng; Clone / Edit / Delete vào nhóm `control`; VGrid cho chèn div vào đầu | cuối ô **mọi cột**.
- VGrid: `FieldConfig.renderCellStart(ctx, dRecord)` / `renderCellEnd(ctx, dRecord)` — `view/CellEdges.tsx` (`withCellEdges`), gọi trong `TableDataCell` sau khi chọn nội dung ô (editor / read-only / onClick / customRender), chỉ dòng `data`; không có gì để chèn → giữ nguyên nội dung. Đã gỡ `RowHeadExt`, `FieldConfig.rowHead`, phần bọc lại trong `TableAggregationView`, `fieldSelector(ext)`.
- TMS `createTMSBillRowActionsV2(uiRoot)` (copy logic gốc):
  - `control: { width: 70 (25 màn nhỏ), items: [clone, edit, del] }` — clone = `_copy` (`cloneBill` + `validateNewTMSBill` + chèn dòng dưới, `markModified`), edit = popup `TMSBillEditor fullView` (chỉ dòng có id; readOnly khi không quyền ghi / đã push cost; commit → `updateTMSBillData` nạp lại bill), del = control item `del` (`editState = DELETED` → `saveTMSBillModels`).
  - File No: `renderCellStart` = Lock (tooltip FIELD_INDEX: push cost / push xe / điều vận khoá) | Warning (`getWarningInfo` + `TMSWarningInfoSummary`) — chỉ hiện khi có. Cột File No 170 → 190.
- Không còn nền đỏ / xanh của FIELD_INDEX (cột này đã bỏ từ §18).

## 25. Clone / Edit / Delete hiện khi hover / row-hover actions — commit `f4308300f2` (+ tmsv2 `e2c4761`, `f0e7e86`)

Dev chọn (trong 4 phương án: hover trong ô File No / cột control ẩn tới khi hover / nút ⋮ menu / thanh nổi cuối dòng): **hover trong ô File No**.

```
Bình thường: | ☐ 244 | 🔒⚠ BLHPH029751/26        |
Rê chuột:    | ☐ 244 | 🔒⚠ BLHPH0297… [➕][✎][🗑] |
```

- VGrid: `HOVER_ACTIONS_CLASS` (`view/CellEdges`, export từ grid) — `display:none`; dòng có `cell-row-hover` (TableView gắn cho mọi ô của dòng đang rê chuột) → `inline-flex`, `position:absolute; right:2px` (không chiếm độ rộng, đè phần cuối chữ), nền + bóng màu hover. Wrapper `withCellEdges` thêm `position-relative`.
- TMS: `TMSBillRowActionsV2` = `{ renderFileNoStart (Lock | Warning), renderFileNoEnd (Clone · Edit · Delete) }`; nút `e.stopPropagation()` để không kích hoạt click mở tab bill của ô File No; bỏ `record.control`.
- Giới hạn: màn hình cảm ứng không có hover → không thấy nút (bản gốc cũng bỏ cột control trên màn nhỏ).

### 25.1 Nút hover dạng pill / hover actions as a pill — commit `dad84f90a3` (+ tmsv2 `af8b562`)

- Dev: icon xanh (Clone) / cam (Edit) trên nền hover khó nhìn với nhãn File No (link xanh) và nền dòng tô màu.
- Sửa `HOVER_ACTIONS_CLASS`: pill riêng — nền `var(--grid-cell-bg, #fff)`, viền `1px solid var(--slate-6)`, bo 6px, bóng `0 1px 3px`, bỏ dải mờ `box-shadow: -8px` đè lên chữ; nút `color: var(--slate-11)`, rê vào nút → `--slate-12` + nền `--slate-4`; nút `.text-danger` (Delete) giữ đỏ, hover nền `--red-3`.
- TMS: bỏ `text-warning` của Edit; Delete key `tms-bill-delete text-danger`.

## 26. Editor File No + màu nút hover / File No editor + hover colors — commit `7c61c1cd56`

- Màu nút hover theo bản gốc: Clone `text-info`, Edit `text-warning`, Delete `text-danger` (class trên nút; pill §25.1 giữ nguyên — `text-*` của Bootstrap có `!important` nên thắng màu trung tính).
- `createTMSBillRecordConfigV2` trả `TMSBillRecordConfigV2Result = RecordConfig & { labelEditor }`: copy editor cột `label` gốc — `BBStringField` (đổi → `verifyHblNo = false` + `onInputChange` chung), `SyncBFSOneDataBillButton mode='fileNo'` cho bill chưa có id / hblId (thay dòng bằng các bill từ BFSOne), tooltip `TMSInfoSummary`. Phần Warning + nút Edit của editor gốc không lặp lại (đã ở `renderCellStart` / hover `renderCellEnd`). `enable` = `records.editor?.enable` như các editor khác.
- `TMSBillListV2`: cột File No (`fieldOnSelect`) có `editor: billRecord.labelEditor`. Bill bị khoá (`label` trong `tmsBillLockFields` khi đã push) → chỉ đọc → click mở tab bill như trước.
- Sự cố: commit `5eb362bf32` (§21) đã xoá nhầm class `TMSInfoSummary` (143 dòng) khi gỡ wrapper — lúc đó class không được dùng nên `tsc` không báo. Đã khôi phục nguyên văn; đối chiếu khai báo cấp file / trong hàm config với bản gốc: chỉ còn các khác biệt có chủ đích.

## 27. `record.rowActions` — config VGrid cho nút dòng / declarative row actions — commit `e3cdd00699` (+ tmsv2 `228ca43`)

```ts
record: {
  rowActions: {
    field: 'label',                       // cột hiển thị nhóm nút (cuối ô, khi hover dòng)
    items: [
      { name: 'clone', hint: 'Clone row', icon: FeatherIcon.PlusSquare, color: 'info',    onClick: (ctx, dRecord) => … },
      { name: 'edit',  hint: 'Edit',      icon: FeatherIcon.Edit,       color: 'warning', visible: (_ctx, d) => !!d.record.id, onClick: … },
      { name: 'del',   hint: 'Delete',    icon: FeatherIcon.Trash2,     color: 'danger',  onClick: … },
    ],
  },
}
```

- VGrid (`IVGrid`): `RowAction { name, hint?, icon, color?, visible?, onClick }`, `RowActionsConfig { field, items }`, `RecordConfig.rowActions?`.
- `view/CellEdges.renderRowActions`: pill `HOVER_ACTIONS_CLASS` với nút `btn btn-link row-action-<name> text-<color>`, `title = hint`, `stopPropagation` rồi `onClick(ctx, dRecord)`; bỏ item `visible() = false`; không còn item nào → không vẽ. `withCellEdges` thêm pill vào cuối ô của cột `rowActions.field` (sau `renderCellEnd` của cột).
- TMS: `createTMSBillRowActionsV2` trả `{ renderFileNoStart, items }`; `TMSBillListV2` khai báo `rowActions: { field: 'label', items: rowActions.items }`; bỏ `renderFileNoEnd` tự dựng.

### 27.1 `RowAction.disable` + quyền write — commit `eb9b570639` (+ tmsv2 `5e4845c`)

- VGrid: `RowAction.disable?(ctx, dRecord): boolean` — nút vẫn hiện nhưng `disabled`, click không chạy `onClick` (vẫn `stopPropagation`). Khác `visible` (ẩn hẳn).
- TMS: `writeCap = pageContext.hasUserWriteCap() && !uiRoot.props.readOnly` (cùng luật bật editor); Clone / Delete `visible: () => writeCap`, Edit `visible: writeCap && !!record.id`. Chưa dùng `disable` cho nút nào (chờ dev chỉ định điều kiện).

## 28. Bật lại Favorites / grid favorites back on — commit `39a5b9bb0a`

- Nguyên nhân thiếu Fav: `TMSBillListV2` override `favoritesEnabled(): false` từ commit đầu `ccb2cca55d` (bản demo read-only trên trang public). VGrid chỉ hiện Favs khi `config.backend` có **và** `config.id` cố định (`VGridToolbar`: `hasStableConfigId && !!config.backend`).
- Sửa: xoá override → `DbEntityListV2` gán `config.backend = ResourceFavoriteBackend` (favorites → platform `ResourceService`, resource type `of1-tms-vgrid-fav`, theo account); `id: 'tms-bill-list-v2'` cố định → nút Favs hiện.

## 29. Filter cột kiểu Excel / Excel-like column value filter — commit `7b495dd06e` (+ tmsv2 `b96b29b`)

Menu cột (`TableHeaderCell` → `ValueListFilter`, cột có `dataType`, không phải ngày):

```
[ Equal | Not equal ]
[Search…            ]
☑ (Select All)            ← 3 trạng thái, theo các giá trị đang hiện (sau search)
☐ (Blanks)                ← ô trống — luôn dòng đầu (`1d7b720ad8`)
☐ 388 Lê Thái Tông, xã…   ← cắt …, tooltip = full text
[ Clear ] [ Apply ]
```

- `maxWidth: COL_MENU_MAX_WIDTH` (400px); `useAnchoredPopover` định vị với 400 → chạm mép phải thì mở sang trái (trước đây menu tràn ra ngoài màn hình, nút Apply bị che).
- Equal = giữ các giá trị đã tích; Not equal = ẩn chúng (`addMultiValueFilter(field, values, isNotEqual)`; mở lại menu đọc mode từ filter hiện tại).
- (Blanks) = `BLANK_VALUE ''` (filter so null/undefined như '').
- Logic thuần `view/ValueListFilterLogic.ts`: `filterValueOptions`, `selectAllState`, `toggleSelectAll` (+ test). Locale: `filterSelectAll`, `filterBlank`, `filterEqual`, `filterNotEqual`.

### 29.1 Title tên cột trong menu / column title in the menu — commit `c2a4a74696` (+ tmsv2 `da43f34`)

- Đầu menu cột (trên Sort / Filter / Pin): tên cột `renderI18nString(field.label)` (đậm, cắt `…`), dòng 2 = `field.hint` khi khác label (`colMenuSubtitle` — nhiều label là viết tắt: `COT/ETA`, `C.Qty`, `S/WH.Contact`), ngăn bằng vạch mảnh.

## 30. Checkbox chọn bucket chỉ hiện khi hover / hover-only bucket checkbox — commit `b5ea3b82f7` (+ tmsv2 `f764f39`)

- Panel Buckets (`TableAggregationView`, container `aggregation`): ô bucket + ô Total thêm `data-row={row}` → `TableView` gắn `cell-row-hover` cho cả ô panel khi rê chuột vào dòng (trước đây ô panel không có `data-row`).
- `BucketSelectCheckbox` bọc trong `BUCKET_SELECT_CLASS` (`view/AggRowHeight.bucketSelectClassName`): `visibility: hidden` → hiện khi dòng có `cell-row-hover`; bucket đã chọn hết (icon ⊟ bỏ chọn) có `is-selected` → luôn hiện. Dùng `visibility` (không `display`) để nhãn bucket không nhảy khi hover.

## 31. Cột File No định nghĩa 1 chỗ / File No. column in one place — commit `da56eddfad`

Dev: gộp `labelEditor` về code cột File No để dễ control.

```ts
// createTMSBillRecordConfigV2
const rowActions = createTMSBillRowActionsV2(uiRoot);
let records = {
  rowActions: { field: 'label', items: rowActions.items },      // Clone · Edit · Delete (hover)
  fields: [
    { name: 'label', label: T('File No.'), width: 190, container: 'fixed-left', dataTooltip: true,
      onClick: (_ctx, dRecord) => uiRoot.onSelect(dRecord),     // mở tab bill (ô chỉ đọc)
      renderCellStart: rowActions.renderFileNoStart,             // Lock | Warning
      editor: { type: 'string', onInputChange, renderCustom(…) { … BBStringField + SyncBFSOne + TMSInfoSummary … } } },
    { name: 'hwbNo', … }, …
```

- Cột `label` về lại vị trí đầu như bản gốc → tập cột V2 = bản gốc − `FIELD_INDEX`, `_copy` (test cập nhật).
- Bỏ `labelEditor` rời + `TMSBillRecordConfigV2Result`; `createTMSBillRecordConfigV2` trả `grid.RecordConfig`. Bật editor File No theo cùng cơ chế các cột khác (vòng editor / toolbar Editor).
- `TMSBillListV2`: `fields: [this.fieldSelector(), ...withSumCellRender(billRecord.fields)]`, `rowActions: billRecord.rowActions`; không còn `fieldOnSelect` / `createTMSBillRowActionsV2` trong list.
- Hệ quả: File No giờ nằm trong `records.fields` → nhận nền Process Status mặc định (`getBgColorBill`) như các cột khác.

## 32. Sync BFSOne → rowActions / BFSOne sync as the last row action — commit `8f80eb20a3` (+ tmsv2 `c2c5c12`)

- VGrid: `RowAction.customRender?(ctx, dRecord): ReactNode` — đặt component riêng vào pill hover thay cho nút icon mặc định; bọc `<span class="row-action-<name>" title=hint>` + `stopPropagation`; `visible` vẫn áp. `icon`, `onClick` thành tuỳ chọn.
- TMS: nút `SyncBFSOneDataBillButton mode='fileNo'` (↻ xanh) rời khỏi editor File No → item cuối `bfsone-sync` của `createTMSBillRowActionsV2`:
  ```ts
  { name: 'bfsone-sync', hint: T('Sync BFSOne'),
    visible: (_ctx, dRecord) => writeCap && !dRecord.record.id && !dRecord.record.hblId,   // chỉ record mới
    customRender: (_ctx, dRecord) => <SyncBFSOneDataBillButton … value={dRecord.record['label']} successData={syncBFSOneSuccess(dRecord)} /> }
  ```
  `syncBFSOneSuccess(dRecord)` = callback gốc (chép nguyên): thay dòng bằng các bill BFSOne, giữ địa chỉ gửi/nhận, mô tả, vendor; `hblId`; `quantity 0 → 1`; đánh dấu modified.
- Thứ tự pill: Clone · Edit · Delete · Sync BFSOne. Editor File No chỉ còn `BBStringField` + tooltip `TMSInfoSummary`.

## 33. Toolbar actions của UITMSBillList (trừ Fav) — commit `e140551e81`

| Action | Hiện khi (giống gốc) | V2 |
|---|---|---|
| Summary | `writeCap && type == 'page'` | `onShowSummary(ctx)` (copy) → popup `UITMSBillSummary` (context bridge) |
| Actions ▾ | `writeCap && type == 'page' && !readOnly` | `TMSBillListV2Actions` = copy `TMSBillListActions`: Copy/Paste (`UITMSCopyPaste`), BFSOne Data (`convertBFSOneDataToTMSBills` → reload), Process Request (`processingGoodsRequest` copy → `UITMSBillMessage`) |
| Add Row | `writeCap && type == 'page' && !readOnly` | `UITMSBillUtils.onAddRow(toLibGridContext(ctx))`; list có `idTracker` / `idTrackerNext()` (copy) |
| Del | `hasUserDeleteCap()` | đã có (§14) |
| Storage states ▾ | `!needConfirm && writeCap` | `DbEntityListConfigTool.TOOLBAR_ACTION_STORAGE_STATES([ACTIVE, ARCHIVED])` → `DbEntityListV2.onChangeStorageStateAction` |
| ~~Fav~~ | — | bỏ: Favorites của VGrid v2 đã bật (§28) |

- `DbEntityListConfigTool` (vgrid-v2): thêm `TOOLBAR_ACTION`, `TOOLBAR_ACTION_STORAGE_STATES` — copy từ `of1-webui/src/entity/DbEntityConfigTool.tsx`, kiểu V2.
- Không copy `extraActions` (prop của `UITMSBillListProps`, V2 chưa có nơi truyền).

## 34. Vẽ lại dòng sau mỗi lần sửa / redraw the row after every edit — commit `588e848041` (+ tmsv2 `50d5f8e`)

- Triệu chứng: sửa File No / HBL No rồi bấm ↻ Sync BFSOne → vẫn tìm theo số cũ (từ lần sửa thứ 2).
- Nguyên nhân: `SyncBFSOneDataBillButton` nhận `value={record['label' | 'hwbNo']}` **lúc render**. `TableDataCell.onInputChange` chỉ gọi `notifyCellStateChanged(row)` khi dòng lần đầu thành modified (và trước `editor.onInputChange` của cột) → các phần tử render từ record (nút ↻, pill `rowActions`, ô suy ra từ field khác) giữ giá trị cũ. Bản gốc: cột `label` có `listener.onDataCellEvent → cell.forceUpdate()` (nhận `broadcastCellEvent` từ `onInputChange` của config) — bị bỏ sót khi gộp File No (§31); `hwbNo` gốc không có listener.
- Sửa (dev chọn A, chung cho VGrid): `view/EditorChange.editorChangeEffects(oldVal, newVal)` → đổi giá trị thật (`!=`) thì `markModified` + **vẽ lại cả dòng sau** `editor.onInputChange` / `DO_NOT_USE_onInputChange`, mọi lần. Cùng giá trị → không làm gì. Chi phí: vẽ lại 1 dòng mỗi lần commit.

## 35. Lag render — viền ô cố định 50% / fixed 50% cell borders — of1-tms `0f626a8a1d` (+ tmsv2 `ae9304a`)

- Dev: bảng render rất lag sau các thay đổi. Phân tích (chưa profile trình duyệt):
  - 🔴 40/61 cột hiện có inline editor (§19.1) → mỗi ô là 1 component input/BBRef (~1.200 component trên màn hình), react-window mount lại khi cuộn.
  - 🟡 `prepareRecords` (lock fields, §21) ≈ 1,5 ms mỗi VGrid render với 3.000 bill (không chạy khi cuộn).
  - 🟢 Slider "Cell borders" (`601e7847e5`): `applyBorderOpacity` chỉ khi mount / kéo slider; `color-mix` mỗi ô khi tính style (< 1 µs).
- Dev chọn: gỡ slider (revert `601e7847e5` / tmsv2 `18f0985`), viền **cố định 50%** bằng `rgba` tính sẵn: light `--grid-cell-border: rgba(224,225,230,.5)` (slate-5), `--grid-col-border: rgba(217,217,224,.5)` (slate-6); dark `rgba(54,58,63,.5)` (slate-6).
- Nếu còn lag → phương án A: chỉ mount editor cho ô đang chọn (ô khác hiện chữ) + cache `prepareRecords`.

### 35.1 Rollback Cell borders / back to pre-slider — of1-tms `cd108dbc17` (+ tmsv2 `693442b`)

- Dev: rollback, nghi CSS tăng / giảm viền gây lag. Viền 50% (`rgba`) của §35 → trả lại `var(--slate-5)` / `var(--slate-6)` (light), `var(--slate-6)` (dark).
- Kết quả: `stylesheet.scss`, `VGrid.tsx`, `Plugin.tsx` giống hệt bản trước `601e7847e5` (of1-tms) / `18f0985` (tmsv2); không còn slider, `BorderOpacity`, `--grid-border-alpha`, `color-mix`. Test giữ lại để chặn tái xuất.

- Dev xác nhận (2026-12-08): sau rollback Cell borders bảng **mượt hơn**. Phương án A (chỉ mount editor ô đang chọn) + cache `prepareRecords` để dành nếu còn lag.

## 36. Footer gọn + filter cột có đếm / compact footer + counted column filter — of1-tms `a494539820`, `615c1d218c` (+ tmsv2 `d1e5f77`)

Nhánh `ai/vgrid-footer-filter-counts` off develop (MR `ai/tms-search-box-compact` đã merge `53ab225804`).
EN: new branch off develop because the previous one was merged.

### 36.1 Khoảng trắng dưới Total / blank band under Total
- Nguyên nhân: `TableView` trừ thêm 12px cho scrollbar ngang, nhưng scrollbar được vẽ bên trong data grid → dải trắng 12px dưới Total.
  EN: the 12px reserved track was unused because the horizontal scrollbar lives inside the data grid.
- Fix: `FooterState.tableScrollAreaHeight(height, header, groupHeader) = height - (header + groupHeader + 5)`.

### 36.2 Footer 1 hàng / one-row footer (`TMSBillListV2PageControl`)
- Trái: nút plan (All / ngày kế) cạnh nhau + `RequestTripChips` (chip pill: chấm màu `bg-<laf>`, nhãn, **số**, %, tooltip gợi ý) thay `UITMSBillRequestTripSummary` 2 dòng.
- Phải: action button nhỏ (`.of1-tms-bill-footer-actions`). Bỏ bố cục 3 phần bằng nhau (`thirdStyle`). Style ở `TMSBillListV2PageControl.scss`.

### 36.3 Filter cột: đếm + sort / counts + sort (VGrid)
- `filterValueCounts(records, getValue, sort)` → `{value, count}[]`; `sort = 'alpha'` (A→Z) | `'count'` (giảm dần, hoà thì A→Z); `(Blanks)` luôn đầu.
- Ô tìm kiếm có toggle `[A→Z][#]`; mỗi option hiện số rec căn phải. Locale `filterSortAlpha`, `filterSortCount`.

### 36.4 Rollback footer 1 hàng / one-row footer rolled back — `cacfeba52b` + `e6ceced5a1`
- Dev: rollback §36.2; nút chức năng ở giữa (3 phần bằng nhau) là đúng ý đồ; chỉ cần thẻ request-trip gọn hơn.
  EN: the 3-part layout with actions in the middle is intended; only the tiles should be more compact.
- `UITMSBillRequestTripSummary` thêm prop `countFontSize?` (mặc định `1.2em` → UITMSBillList không đổi); V2 truyền `1em`.
