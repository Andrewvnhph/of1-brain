## Context

Chi tiết đầy đủ / full design: `designs/of1-tms/vgrid-active-cell-editor.md`.

- `TableDataCell.render()` luôn gọi `renderCellEditor()` khi `editMode && field.editor && !locked`.
- `NavigationModel` (ListViewModel) điều hướng thuần DOM; click không re-render ô; `_onFocusCell` focus `input` trong ô ngay lập tức.
- `VGridContext.cells` map khoá `${field}-${type}-${row}` → tra instance ô.

## Goals / Non-Goals

**Goals:** chỉ ô active mount editor (opt-in `editorMount: 'active'`); không mất dữ liệu khi rời ô; Tab / Shift+mũi tên / click / fill-down / lock / row redraw giữ nguyên.

**Non-Goals:** type-to-edit, F2 / Enter / Escape, double-click để sửa; tự cuộn tới ô đích.

## Decisions

1. **Opt-in theo bảng** (`RecordConfig.editorMount`) thay vì đổi mặc định — list cũ và tmsv2 không bị ảnh hưởng. Alternative: bật mặc định → rủi ro text hiển thị sai ở mọi grid.
2. **Tracker ngoài React** (`ActiveCellTracker`, WeakMap theo context, như `_fillHandleMap`) + `setState` trên đúng 2 ô (cũ / mới) qua `context.cells`. Alternative: lưu active trong VGridContext + re-render cả grid → mất lợi ích hiệu năng.
3. **Blur trước unmount** trong `setEditorActive(false)` — BB* commit ở `onBlur`.
4. **Focus sau mount** trong `componentDidUpdate` (false → true).
5. **Boolean luôn mount** checkbox (rẻ, cần thấy trạng thái).
6. Thứ tự hiển thị khi chưa mount: `editor.renderDisplay` → `onClick` → `customRender` → read-only.

## Risks / Trade-offs

- Cột chỉ lưu id / code → ô hiển thị ra id → rà 37 cột TMSBillListV2, bổ sung `format` / `customRender` / `renderDisplay`.
- Popup BBRef đang mở bị đóng khi click ô khác (như click ra ngoài).
- Nhấp nháy 1 frame text → input khi chọn ô.
