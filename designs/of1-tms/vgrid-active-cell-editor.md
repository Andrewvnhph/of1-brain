# VGrid — chỉ mount editor cho ô đang chọn / mount the editor only on the active cell

- TODO: `brainstorms/of1-tms/mchien.md` — `[bill,+ui] VGrid: chỉ mount editor cho ô đang chọn…`
- Slug: `vgrid-active-cell-editor` · OpenSpec: `openspec/changes/vgrid-active-cell-editor/`
- Repo: of1-tms `webui/ui/src/vgrid/grid/` (lõi / core) + `webui/tms/src/app/logisticsv2/tms/bill/` (áp dụng / adoption); port tmsv2 `webui/ui/src/wbootstrap/grid/`.
- Trạng thái: **design + spec xong, chưa code** (dev yêu cầu chỉ viết pipeline). EN: design + spec only, no code yet.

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
renderDisplay?: (ctx: VGridContext, dRecord: DisplayRecord) => any;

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
