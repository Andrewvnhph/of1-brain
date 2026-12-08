## Why

VGrid mount editor (input / BBRef / date…) cho **mọi** ô có `field.editor`. TMSBillListV2 có 40 cột editor → ~1.200 component input trên màn hình, react-window mount lại khi cuộn → bảng lag (`designs/of1-tms/tms-bill-list-v2.md` §35, phương án A).
EN: VGrid mounts an editor in every editable cell; with 40 editor columns that is ~1,200 inputs remounted on scroll, which makes the table lag.

## What Changes

- `RecordConfig.editorMount?: 'always' | 'active'` (mặc định `'always'` = hành vi cũ). `'active'`: chỉ ô đang chọn mount editor, ô khác hiện chữ (Excel-like).
- `FieldConfig.editor.renderDisplay?` — nội dung hiển thị khi editor chưa mount (mặc định: `customRender` / ô read-only).
- `VGridCell.setEditorActive?(active)`; `NavigationModel._onFocusCell` bật ô mới / tắt ô cũ qua `ActiveCellTracker` (1 / `VGridContext`).
- Rời ô: blur input trước khi unmount để BB* commit giá trị.
- TMSBillListV2 bật `editorMount: 'active'`; rà 37 cột `renderCustom` để text hiển thị đúng.
- Port sang tmsv2 `wbootstrap/grid`.

## Capabilities

### New Capabilities
- `vgrid-active-cell-editor`: chế độ mount editor theo ô đang chọn cho VGrid v2.

### Modified Capabilities
(none)

## Impact

- of1-tms `webui/ui/src/vgrid/grid/` (`IVGrid.tsx`, `view/TableDataCell.tsx`, `view/ListViewModel.tsx`, mới `view/ActiveEditor.ts`), `webui/tms/src/app/logisticsv2/tms/bill/` (`TMSBillListV2.tsx`, `TMSBillRecordConfigV2.tsx`).
- tmsv2 `webui/ui/src/wbootstrap/grid/` (port, mặc định `always` → không đổi hành vi).
- Không đổi BE / DB. Grid khác không bật `active` → không ảnh hưởng.
