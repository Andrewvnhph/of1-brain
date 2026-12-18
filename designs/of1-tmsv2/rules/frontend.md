# of1-tmsv2 — Frontend rules

> Project: `C:/OF1/of1-tms-platform/of1-tms/` (`webui/{host,tms,ui}`).
> Load before designing or coding UI for of1-tmsv2. Add a rule here when the dev sets one.

## 1. Popup → breadcrumb (dev 2026-12-07)

**Rule:** inside a popup, opening another screen (child record, detail, related entity) **does not open
another popup**. The new screen becomes the next **breadcrumb level of the same popup**.

VN: Trong popup, click sang màn khác **không mở thêm popup**; màn mới được thêm làm **breadcrumb** của chính popup đó.

**How:**

- The popup content receives the popup's own `PageContext` as the 2nd argument of `create`:
  `pageContext.createPopupPage(id, title, (appContext, popupPageContext) => <Editor pageContext={popupPageContext} … />)`.
- Open the next screen with `popupPageContext.addPageContent(name, label, (ac, pc) => <Screen pageContext={pc} … />)`.
- Go back with `pc.backTo(depth)` (depth = `getBreadcrumbs().length` before the push) or `pc.back()`.
- The host `PopupRenderer` shows the header as `Root › Level 1 › Level 2` (earlier crumbs clickable →
  `backTo`) and renders only the top level (`popupView()` in `ui/src/app/PageContext.ts`).
- A level is re-mounted when navigated back to → keep the latest saved bean in a holder passed by the opener
  (`onSaved={(b) => holder.x = b}`) so the screen re-opens with saved data, and reload its lists on mount.
- `createPopupPage` from inside a popup is only for real dialogs (confirm, picker, small form), not for navigation.

**Reference implementation:** `webui/tms/src/settings/company/CompanyTreeList.tsx` `openEditor` — the page list opens the popup;
the list embedded in `CompanyEditor` (`embedded`) adds the next breadcrumb level (`addPageContent`, back with `backTo(depth)`).

## 2. List owns its VGrid toolbar (dev 2026-12-07, rev 2026-12-10)

**Rule:** a list screen puts every control in the **VGrid toolbar of the list itself** (`createToolbar()` inside
`createVGridConfig()`), never in a row above the grid and never passed in through props.

VN: Mọi nút / bộ lọc của màn danh sách nằm trong **toolbar VGrid của chính list** (`createToolbar()`), không làm hàng riêng phía trên
grid, không truyền qua props.

| Vị trí / Position | Nội dung / Content |
|---|---|
| trái / left | công cụ grid (Views, Cols, Find col, Favs, ⚙) — do VGrid tự vẽ |
| giữa / centre | `DbEntityListConfigTool.TOOLBAR_FILTERS(!!plugin.searchParams, 'filter')` → `[Filter n \| Search \| ô nhập ✕ \| 🔍 \| ⟳]` |
| panel 🔍 Filters | bộ lọc thêm (status, storage state Active / Archived…) = option filter khai báo trên plugin (`withStatusOption`, `withStorageStateOption`) |
| phải / right | `toolbar.actions`: tạo mới, Archive / Restore… (nhãn động → `createComponent`) |

- The list opens its own editors (`onOpen(record)`, `onNew()`); the page only passes data props and an `onChanged` callback.
  EN: no `onOpen` / `onNew` / `onSelectX` props.
- Reference: `settings/company/CompanyTreeList.tsx`, `settings/unit/UnitList.tsx`.

## 3. Reference fields use `BBRef*` (dev 2026-12-11)

**Rule:** a field that points to another entity (`xxxId` → another table) uses the matching `BBRef*` component
(`BBRefCountry`, `BBRefProvince`, `BBRefWard`, `BBRefTransporter`, `BBRefUnit`…), never a `BBSelectField` / `<select>`
filled from a preloaded list. A missing `BBRefX` is created next to its list (extends `BBRefEntity`).

VN: Trường tham chiếu entity khác dùng **BBRef tương ứng**, không dùng select tự nạp danh sách. Chưa có BBRef thì tạo mới (extends `BBRefEntity`).

- Bean carries both `xxxId` and `xxxName` (`beanIdField` / `beanLabelField`); the backend returns the name
  (`@Formula` read-only or a join in the search SQL), and `save()` keeps the picked name.
- Dependent refs filter by the parent (`countryId` → province, `provinceId` → ward); `onPostUpdate` of the parent clears the
  children's id **and** name.
- `BBSelectField` stays for enums / fixed small option sets (gender, category, plugin name, unit group).
- Reference: `settings/company/CompanyEditor.tsx` (address), `fleet/VehicleEditor.tsx` (transporter).
- Units (dev 2026-12-17): **one** `BBRefUnit` (`settings/unit/BBRefUnit.tsx`, a `BBRefEntity`) for every screen — filter with
  `groupNames` (`truck`, `packing`, `weight`…), `valueField="name"` (default: the bean keeps the unit name, e.g. vehicle type
  `5T`) or `valueField="id"` (+ `beanLabelField`). Never a second unit picker per screen.

## 4. Editors extend `EntityEditor` (dev 2026-12-10)

**Rule:** entity editors extend `EntityEditor<T, P, S>` (`@of1-tms/ui/entity`): `validate()` → field map, `save()` returns a
Promise calling `pageContext.createHttpBackendCall`, follow-ups in `afterSave(saved)`; footer Lưu / Huỷ comes from the base.
VN: Editor kế thừa `EntityEditor`; việc sau khi lưu đặt trong `afterSave`. Reference: `CompanyEditor`, `UnitEditor`.

## 5. Backend calls: one builder chain with `withNotify` (dev 2026-12-11)

**Rule:** every backend call from a screen is
`pageContext.createHttpBackendCall(service, method, params).withNotify(label[, { success: true }]).withSuccessData(cb)[.withFail(extra)].call()`.
No local `rpc(...)` helpers, no hand-written `withFail(resp => notificationShow('danger', …))`.
VN: Mọi lời gọi backend dùng đúng chuỗi builder trên; không viết helper `rpc` riêng, không tự dựng toast lỗi.

| Step | Role |
|---|---|
| `withNotify(label)` | `label` = action name, no suffix (`'Đặt mặc định'`, `'Tải vai trò'`). Failure → notification "`label` thất bại" + the Vietnamese text of the backend error code (§13). |
| `{ success: true }` | Writes only (save, delete, assign, change status…) → toast "`label` thành công". Reads stay silent. Leave it off when the screen shows its own, more specific success text (e.g. "Đã sao chép thành R-01") or when one action fans out to many calls (one summary toast instead). |
| `withFail(cb)` | Extra work on failure (rollback, reload, close popup, mark field). With `withNotify` it does **not** replace the notification. |
| `{ fail: false }` | Rare: the screen shows the error itself (form field errors, Promise `reject` inside `EntityEditor.save`). |
| no `withNotify` | Legacy / special handling only: `withFail` replaces the default error toast (`SessionStore` 403, Promise wrappers `reject(...)`). |

Reference: `CompanyUserPage`, `UnitList`. Wording lives in `HttpBackendCall.withNotify` only.

## 6. Every table is a VGrid (dev 2026-12-10, rule 2026-12-11)

**Rule:** any tabular data on a screen (lists, detail tables in an editor / panel, popups such as 🔗 info) is a VGrid — never a
hand-written `<table>` / `<thead>` / `<tbody>`.
VN: Mọi dữ liệu dạng bảng dùng VGrid; không tự viết `<table>`.

| Case | Use |
|---|---|
| Rows loaded from the backend with search / filters / paging | `DbEntityList` + plugin with `backend` (§2: list owns its toolbar) |
| Child list of an editor bean, edited in the cells (e.g. role × app matrix) | `DbEntityList` + `observer.createListPlugin(name)` (same ListModel as `observer.list(name)`: dirty / rollback / snapshot) — old of1-webui `createVGridEntityListEditorPlugin` |
| Child list edited row by row in a form, add / delete rows | `EntityListEditor` + `plugin={observer.list(name)}` |
| Rows in memory, no backend, not part of a bean (detail tables of a panel / editor, 🔗 info popup, effective access) | a `DbEntityList` subclass: `createVGridConfig()` returns `memoryListConfig(this.props.id, fields)` (toolbar hidden), `plugin={memoryPlugin(rows, map?)}` (cached per rows array; new array ⇒ list rebinds), box `height: memoryListHeight(n, max)`. Permission-dependent columns come from list props and the list is keyed on them. `StaticVGrid` is removed (dev 2026-12-15; guard `noStaticVGrid.test.ts`) |
| Computed cell text | field `fieldDataGetter: (r) => …` |
| Buttons / selects in a cell (e.g. "Gỡ") | field `customRender` |
| Refresh | backend list: `reloadData()`; in-memory list: a new rows array (`memoryPlugin`) |

- Toolbar parts (dev 2026-12-16): `toolbar.hideConfig` (Views, Cols, Find col, Favs, debug), `toolbar.hideSearch` (filters), `toolbar.hideActions` (actions, dropdown, filter actions), `toolbar.hide` (all). A picker list in a popup uses `type="select"` (= `hideConfig` + `hideActions`), not hand-set flags. With `hideConfig` the search box sits on the right (most grids: MUI DataGrid quick filter, Dynamics 365 "Filter by keyword", Salesforce "Search this list"); an in-memory list (`memoryPlugin`) has no Tải lại.
  VN: Ẩn từng phần toolbar bằng `hideConfig` / `hideSearch` / `hideActions`; list chọn trong popup dùng `type="select"`.
- Height of a short in-memory list: `memoryListHeight(rows.length, <max>)` on the box around it, so short tables do not leave a large empty box.
- Exempt: the VGrid's own internals (`wbootstrap/grid/view/Plugin.tsx` column-settings panel) and non-tabular layouts.
- Height: VGrid takes its height from the parent box (react-window). Only a short read-only list inside a panel that has no
  height of its own uses `memoryListHeight` on its box; in a sized popup / tab the list grows (`flex-grow-1` + `minHeight`). A grid in a
  popup: `createPopupPage(..., { height: '85vh' })` (flex body) and the grid in a `flex-vbox` with a `minHeight`; on a page
  the grid sits in a `flex-vbox` / `flex-grow-1` chain with `minHeight: 0`.
- A list inside a form (editor with header fields + list): only the list's box grows — wrap the header in
  `flex-vbox flex-grow-0` and the list in `flex-vbox flex-grow-1` with `minHeight: 200`. `flex-hbox` / `flex-vbox` have
  `flex-grow: 1` by default, so an unwrapped field row shares the free height with the list (rows stop short of the
  table). The list component itself sets no height. Reference: `RoleEditor` + `RoleMatrix`.
- Call `observer.createListPlugin(name)` in render: after `rollback()` / `accept()` the list observer is rebuilt, the new plugin is
  returned and `DbEntityList` rebinds the grid (`componentDidUpdate`).
- Reference: `RoleMatrix` + `RoleEditor` (observer plugin); in memory: `DepartmentRoleList`, `PersonalRoleList`, `EffectiveAccessList`, `RefEntityInfoList`.

## 7. Editable tables use the VGrid editor; inputs only in `editor.renderCustom` (dev 2026-12-11)

**Rule:** a table whose cells are edited turns the VGrid **editor** on and draws every input (select, checkbox, text,
BBRef…) in the field's `editor.renderCustom` — never in `customRender`.
VN: Bảng có ô nhập phải bật tính năng editor của VGrid; mọi input chỉ vẽ trong `editor.renderCustom`, không vẽ trong `customRender`.

| Step | How |
|---|---|
| Grid editor on | `record.editor = { supportViewMode: ['table'], enable: true }` in the `DbEntityList` config (child lists: §6 `createListPlugin`) |
| Input of a cell | `editor: { enable: true, renderCustom: (ctx, onInputChange) => <BBSelectField …/> }` (BB* inputs, §8); row = `ctx.displayRecord.record` |
| Display text | `fieldDataGetter` / `format` — shown when the editor is off (read-only) or not mounted (`editorMount: 'active'`) |
| Read-only screen | no `record.editor`, `editor.enable = false` → labels, no disabled inputs |
| Row-dependent lock | `editor.isEditable(field, dRecord)` with `editorMount: 'active'`; with the default `'always'` mount, `disabled` inside `renderCustom` |
| `customRender` | only non-input content: badges, links, row action buttons ("Gỡ") |

Reference: `RoleMatrix` (`@of1-tms/ui/app/access`), `FleetEditableList` (`selectColumn`, `refColumn`).

- **Hidden toolbar ⇒ set `editor.enable` on each field (dev 2026-12-17).** `TableDataCell` reads only `field.editor.enable`;
  `record.editor.enable` is copied onto the fields **only by the toolbar's edit toggle** (`wbootstrap/grid/view/Plugin.tsx` render).
  With `toolbar.hide` that never runs → the cells stay read-only. So with a hidden toolbar either give each field
  `editor: { enable: true, … }` or copy `record.editor.enable` onto the fields in `createVGridConfig()`
  (of1-tms `logisticsv2/tms/bill/ValueBarList.ts` `barListConfig`).
  VN: Ẩn toolbar thì phải tự bật `editor.enable` cho từng field — chỉ nút bật / tắt sửa trên toolbar mới chép `record.editor.enable`
  xuống field; toolbar ẩn → ô chỉ hiện giá trị (lỗi list Goods Items, 2026-12-17).

## 8. Inputs come from the BB* library — no native `<select>` / checkbox (dev 2026-12-11)

**Rule:** screens build inputs with `@of1-tms/ui/wbootstrap/input` — `BBSelectField`, `BBCheckboxField`, `BBStringField`,
`BBTextField`, `BBNumberField`, `BBDateTimeField`, and `BBRef*` for references (§3) — never a hand-written `<select>` /
`<input type="checkbox">`. Same look, focus / tab order, `inputObserver` and validation everywhere.
VN: Input dùng thư viện BB* (BBSelectField, BBCheckboxField…), không viết `<select>` / checkbox native.

| Case | How |
|---|---|
| Field of an editor bean | `<BBSelectField bean={bean} field="x" options={…} optionLabels={…} inputObserver={observer} />` |
| Value kept in React state / a row (no mutable bean) | one-field bean per render: `bean={{ roleId: form.roleId ?? '' }} field="roleId"`, read the value in `onInputChange={(_b, _f, _o, v) => …}` |
| "None" option | `options={['', ...ids]} optionLabels={['— Chọn … —', ...labels]}`; map `''` → `null` in `onInputChange` (BBSelectField picks `options[0]` when the value is null) |
| Option not allowed | leave it out of `options` (BBSelectField has no per-option `disabled`) |
| Checkbox | `<BBCheckboxField bean={{ print: !!form.print }} field="print" value={true} label="In" onInputChange={(_b, _f, _o, checked) => …} />` |
| Invalid state | `className="is-invalid"` + the `invalid-feedback` text below |

- Guard: `tms/src/__tests__/noNativeInputs.test.ts` fails on a native `<select>` / checkbox in tms or `ui/src/app` screens.
- Exempt: the BB* / W* library itself (`wbootstrap`), VGrid internals, `BBRef*` internals, `demo/`. Live search boxes and
  date inputs still native are tracked as a follow-up (BBStringField commits on blur, not per keystroke).
- Reference: `RoleMatrix`, `CompanyUserPage`, `OverridePage`.

## 9. One tab style — `DefaultTabPane` (dev 2026-12-11)

Every tabbed screen / editor uses `DefaultTabPane` (`@of1-tms/ui/components/TabPane`): the orange-underline tabs of the
Địa lý screen. No hand-made Bootstrap `nav-tabs` / `nav-pills` / `nav-link`.

| Case | Use |
|---|---|
| Tabs only switch the body (Địa lý, Xe) | uncontrolled: `config.tabs` (+ `storageKey` to remember the tab) |
| The tab also drives state / filters (Role tiers, Phòng ban editor tabs) | controlled: `config.selected` + `config.onSelect(name)` |
| Controls next to the tabs (working company, filter select) | `config.renderActions` (right side of the tab bar) |

- Page: `<DefaultTabPane config={…} style={{ height: '100%' }} />` — the body fills the page, lists in it are `flex-grow`.
- Editor in a popup without height: the body keeps its content height (flex basis auto). A popup **with tabs** sets a fixed
  `height` so switching tabs does not resize it (§11).
- Guard test: `tms/src/__tests__/oneTabStyle.test.ts` (scans tms and ui/app screens).
- Reference: `GeoPage`, `VehiclePage`, `RolePage` (controlled + actions), `DepartmentEditor` (controlled).

## 10. Access on the client: through the page context, app ids in one place (dev 2026-12-15, rbac-fe-review F4)

**Rule:** the client keeps **one** copy of the access — `AccessStore` (loaded by `getSession`, reloaded during the session:
PERMISSION_DENIED, admin save, tab back after 5 min). Screens read it through the page context and name apps only with `APPS`.
VN: Quyền chỉ có **1 bản** ở `AccessStore`; màn hình đọc qua page context; id app chỉ viết bằng hằng số `APPS`.

| Case | Use |
|---|---|
| Page / panel / function component | `pageContext.can(op)` (page app), `pageContext.can(op, APPS.X)` (a section of another app), `pageContext.access()`, `pageContext.isViewOnly()` |
| `DbEntityList` / `EntityEditor` subclass | `this.can(op)` / `this.can(op, APPS.X)` |
| Popup that is another app's screen | `createPopupPage(id, title, render, { app: APPS.X })` (nested popups inherit it) |
| Screen registration | `app: APPS.X` — ids only in `webui/tms/src/apps.ts` (= backend catalog) |

- Never copy the access into a page context / component state; never write `'core.xxx'` / `'fleet.xxx'` / `'demo.xxx'`, `AccessStore.can(` or
  `AccessStore.isViewOnly(` in a screen.
  VN: Không chép quyền vào page context / state; không viết chuỗi id app hay gọi thẳng `AccessStore.can` trong màn hình.
- Client checks only hide; the backend checks every RPC (`@RpcMethod(app, op)`, backend rule §3).
- Guard: `tms/src/__tests__/appIds.test.ts`. Reference: `CompanyUserPanel` (cross-app overrides), `GPSConfigList` (popup `app`).

## 11. Popup spacing (dev 2026-12-15)

**Rule:** a popup body uses the default padding `8px 20px 12px` (`DEFAULT_POPUP_BODY_PADDING`, `popupFrameStyle`): content and tabs sit
right under the title. A popup with tabs has a fixed `height` so switching tabs does not resize it.
VN: Thân popup đệm mặc định `8px 20px 12px` (nội dung / tab sát tiêu đề); popup có tab đặt `height` cố định để chuyển tab không đổi chiều cao.

- Pass `bodyPadding` only for a different need (vehicle map: `4`). No extra `p-2` around popup content.
- Tabbed popup: `{ height: '75vh' }`; lists in the tabs fill the rest (`flex-vbox flex-grow-1` + `minHeight`).
- Guard: `ui/src/app/__tests__/PopupFrame.test.ts`. Reference: `DepartmentList.openEditor`.

## 12. Typography in one place (dev 2026-12-15)

**Rule:** every text size comes from the `:root` tokens of `webui/host/src/stylesheet.scss`; components and stylesheets never set a
px / pt font size.
VN: Mọi cỡ chữ lấy từ biến `:root` trong `host/src/stylesheet.scss`; component / SCSS không đặt cỡ chữ px / pt.

| Token | Value (at 9pt) | Use |
|---|---|---|
| `--of1-font-family` / `--of1-font-size` | Verdana, Geneva, sans-serif · `9pt` (12px) | base, as the old of1-tms (of1-webui `src/sample/stylesheet.scss`) — **change this line to resize the app** |
| `--of1-fs-xs` · `sm` · `md` · `lg` · `xl` · `2xl` | ≈10 · 11 · 12 · 13.5 · 18 · 32px | badges · hints · text · small titles · page titles · big icons |
| `--grid-font-size` / `--grid-group-font-size` | `1em` (12px; old of1-webui 0.85em) | VGrid cells, column and group headers |
| `--grid-toolbar-font-size` | `--of1-fs-md` | VGrid toolbar: tool / action buttons, filter–search, search box, column finder |

- Component: `fontSize: 'var(--of1-fs-md)'` or `em`; SCSS: `var(--of1-fs-*)` / `em` / `rem`. Forbidden: `fontSize: 12`, `'13px'`, `font-size: 12px`.
- Guard: `tms/src/__tests__/baseTypography.test.ts` (tokens present, no px / pt font size, one toolbar size).

## 13. Backend error text is built on the client (dev 2026-12-15)

**Rule:** the backend sends `errorCode` (stable English type), an English developer message and `errorParams`; the user text is the
Vietnamese template of that code in `webui/tms/src/errorMessages.ts` (registered in `Init.tsx` via `registerErrorMessages`).
VN: Backend gửi mã lỗi tiếng Anh + câu cho dev + `params`; câu tiếng Việt cho người dùng lấy từ bảng `errorMessages.ts` theo mã.

- `withNotify` / `backendFailMessage` look the code up; an unknown code shows the backend message (English) — the guard keeps that rare.
- Template `(params, response) => string`; generic codes (`NOT_FOUND`, `INVALID_PARAM`…) add the English detail in brackets.
- New backend code ⇒ add a line (guard `tms/src/__tests__/errorMessages.test.ts` scans `module/*/src/main/java`).

## 14. A new top-level app needs a home tile (dev 2026-12-16)

**Rule:** registering a top-level app (`AppRegistry.register({ groupId, app: { id } })` in `webui/tms/src/Init.tsx` or a
`*Menu.ts` entry) is done only when the same `id` is in `ALL_APPS` of `webui/host/src/home/apps.ts` (name, react-feather
icon, color). The "Ứng dụng" home grid and the pinned sidebar list read **only** that list (`AppGrid.tsx`, `Sidebar.tsx`):
an app missing there is registered and permitted but never shown.
VN: App cấp cao mới (đăng ký trong `Init.tsx` / `*Menu.ts`) phải có ô cùng `id` trong `ALL_APPS` của `host/src/home/apps.ts`.
Màn "Ứng dụng" và thanh ghim chỉ đọc danh sách đó — thiếu ô thì app có quyền vẫn không hiện (lỗi "Danh mục", 2026-12-16).

- Same change, same commit: `Init.tsx` / `*Menu.ts` + `host/src/home/apps.ts`. Child pages need no tile.
- Exempt: `me` (Cá nhân, opened from the avatar menu).
- Check on screen with an account that has the app (PLATFORM_ADMIN has every app); a company role needs the app ticked on Role.
- Guard: `tms/src/__tests__/appRegistry.test.ts` → "every registered top-level app has a home tile".

## 15. Editor forms: one `Row` per line, 12 columns (dev 2026-12-17)

- Lay out editor fields like the legacy `bs.Row` / `bs.Col`: **one `<Row>` per visual line**, its `<Col>`s add up to
  **12** with `lg={n}` and `span={min(12, 2n)}` (4 fields per line on wide screens, 2 on narrow ones).
  Never put every field in one `<Row>` and let the spans wrap: lines then end at random places.
- Usual widths: party / BBRef with a long name `6`, short text / select / date / BBRef `3`, numbers `2`–`3`,
  text areas `6` (two per line) or `12`. A slot with no field on some branch (e.g. ETA / Cut-off on a domestic bill)
  keeps an empty `<Col>` so the line still lines up.
- Group long forms with a small title `<h6 className="fw-bold mb-1 mt-2">` between rows.
- Test: the editor test walks the rendered `Row`s and checks every line sums to 12 (see `billEditor.test.tsx`).

## 16. Dates: masked input on business screens, calendar only for filters (dev 2026-12-17)

- Editors and editable grids enter dates with **`BBDateInputMask`** (`format="DD/MM/YYYY"`, `timeFormat` when the hour
  matters — ETA / cut-off, delivery / pickup plan, trip start / end): the user types digits into `__/__/____ __:__`, missing
  parts come from today (`15` ⇒ the 15th of this month). Same as the legacy TMS (`UITMSBillEditor`, `TMSBillRecordConfigV2`).
- `BBDateTimeField` (react-datetime calendar) only in **filters / reports**; allowed files are listed in the guard
  `tms/src/__tests__/dateInputs.test.ts`.
- The v2 `BBDateInputMask` writes `null` when cleared, commits nothing on a blur without an edit (no false dirty grid rows),
  takes `focus` (grid cells) and follows a bean value changed from outside (fill-down, reload).
- Date-time entry flow (legacy): type the day → **Tab** fills month / year and moves the caret to the time part of the
  same input (the grid stays on the cell) → type the hour → **Tab** fills the minutes (`08` ⇒ `08:00`) and moves to the next
  cell. Shift+Tab and an empty date leave as usual.
- Date cells of grids are right-aligned when not editing (`computeCssClasses: () => 'text-end'`).
- Value format is unchanged: compact `dd/MM/yyyy@HH:mm:ss+0700` (backend `CompactDateJacksonModule`).

## 17. Long values and child lists: the cell value bar (dev 2026-12-17 → 12-18)

**Rule:** a value too long for its cell, or a child list of the row (goods items, trucks, stops…), is shown / edited in the VGrid
**cell value bar** — the row right above the totals that appears only while a data cell is focused — not in a cramped cell editor
or a popup per row.
VN: Giá trị dài, hoặc list con của dòng, xem / sửa trong **thanh giá trị ô** (dòng ngay trên Total, chỉ hiện khi focus 1 ô dữ liệu),
không nhồi vào editor của ô hay mở popup cho từng dòng.

| Case | How |
|---|---|
| Turn it on for a grid | `record.cellValueBar: true` (opt-in). Plain columns show label + full value (read-only, selectable) |
| A column with its own content | `field.cellValueBar = { rows, render(ctx, dRecord, api), icon? }` — `rows` 1..5 (default 5) data rows high; the data area shrinks by that height, pinned totals move down |
| Telling those cells apart | automatic end icon (`ChevronsDown`); `icon` changes it, `icon: false` hides it |
| The cell itself | **no cell editor** for a column edited in the bar (its old input / popup button goes away); keep the display (`fieldDataGetter` / `customRender`) |
| Child list in the bar | the popup's list subclass with toolbar + footer hidden (and `editor.enable` copied, §7), own **Add / Delete / Save** column on the left (one button size); Delete works on checked rows (add a selector column, one confirm) |
| Unsaved child-list changes | register a guard: `api.setLeaveGuard({ isDirty, confirmLeave(proceed) })` on mount, call the returned release on unmount. Moving the focus to another cell is held → dialog **Save / Discard / Stay**; a click outside the grid keeps the bar; page close / reload prompts. Show "Unsaved" + Cancel on the bar. Do **not** freeze the main list (dev 2026-12-18, option 2) |
| Dirty test | compare the list's records with a snapshot taken after load / save, UI-state keys (`_…`) ignored except a deleted mark |
| Read / write | the bar edits only where the column's input cell would: `cellValueBar.isEditable(ctx, dRecord)` (write cap, readOnly list, row state), the column not locked on the row (`record[LOCK_FIELDS]`) and the grid in edit mode — VGrid passes `editable` to `render`. Not editable → the child list read-only (read-only page context: no inputs, row buttons, Add / Delete / Save) (dev 2026-12-18) |

- The bar content renders once per record + column (the grid's re-renders do not touch it): refresh it yourself after load / save;
  a list that binds its model in the constructor is keyed per loaded plugin.
- Known gap: switching screen **inside** the app still destroys the bar without asking (an in-memory draft would cover it — not done).
- VGrid source of truth is of1-tms `webui/ui/src/vgrid/grid/` (ported to `wbootstrap/grid/`): `view/CellValueBar.ts`,
  `view/CellValueBarView.tsx`, `IVGrid.tsx` (`FieldCellValueBar`, `ValueBarApi`, `ValueBarLeaveGuard`).
- Reference (of1-tms, no tmsv2 grid uses it yet): `logisticsv2/tms/bill/ValueBarComponent.tsx` + `TMSBillGoodsItemsBar`,
  `TMSBillTruckBar`, `TMSBillStopLocationBar`. Design: `designs/of1-tms/vgrid-cell-value-bar.md`.

## 18. Cell start / end elements (dev 2026-12-17)

**Rule:** icons / buttons inside a data cell go in `field.renderCellStart` / `field.renderCellEnd`, not inside the editor or
`customRender`. An inline end takes **its own slot** at the cell end (the content is clipped before it), so it never sits on top of
a `BBRef*` dropdown icon; `cellEndOnHover: true` shows it only on row hover, floating over the cell end.
VN: Icon / nút trong ô đặt ở `renderCellStart` / `renderCellEnd`; phần cuối ô inline chiếm chỗ riêng (không đè icon BBRef);
`cellEndOnHover` chỉ hiện khi rê chuột lên dòng.

- Give a small end button a background (`var(--grid-cell-bg, var(--slate-1))` + 1px `--slate-6` border) so it reads on any row colour.
- Reference (of1-tms): `TMSBillRecordConfigV2` sender / receiver address (`partnerAddressAction`).

## 19. Grid lines: solid colour levels, user setting (dev 2026-12-17)

**Rule:** cell lines are drawn by VGrid in **solid colours**; the user picks Light / Normal / Strong in the Cols panel ("Cell borders",
default **Light**, stored per browser). Screens never restyle grid lines, and never use `opacity` / `rgba` / `color-mix` lines or
sub-pixel widths on cells.
VN: Đường kẻ ô do VGrid vẽ bằng **màu đặc**; người dùng chọn Light / Normal / Strong trong Cols (mặc định Light). Màn hình không tự đổi
đường kẻ, không dùng độ mờ / `rgba` / độ dày lẻ.

- Why: the opacity slider made scrolling lag; hiding lines lost the column boundaries; 0.2 / 0.5 / 1 px look the same (the browser
  snaps them to one device pixel).
- Source: `wbootstrap/grid/view/CellBorderLevel.ts` (key `of1-v-grid-cell-border-level`). Design: `designs/of1-tms/vgrid-row-border-opacity.md`.

