## Why

Giá trị nhiều cột (địa chỉ…) dài hơn ô / input. EN: long values don't fit the cell.

## What Changes

- `RecordConfig.cellValueBar` (opt-in): ô dữ liệu đang focus → 1 dòng trên Total hiện nhãn cột + giá trị đầy đủ (read-only, chọn / copy được); không focus → ẩn.
- TMSBillListV2 bật. Port tmsv2 (`wbootstrap/grid`, chưa bật).

## Capabilities

### New Capabilities
- `vgrid-cell-value-bar`

## Impact

of1-tms `webui/ui/src/vgrid/grid/` (`IVGrid.tsx`, `view/ListViewModel.tsx`, `view/TableView.tsx`, `stylesheet.scss`, mới `view/CellValueBar.ts`, `view/CellValueBarView.tsx`), `webui/tms/src/app/logisticsv2/tms/bill/TMSBillListV2.tsx`; tmsv2 tương ứng.
