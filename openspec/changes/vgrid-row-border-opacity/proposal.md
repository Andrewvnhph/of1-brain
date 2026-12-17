## Why

Dev muốn chỉnh độ đậm / nhạt **viền dòng** của VGrid ngay trong modal Cols. Bản slider cũ (`601e7847e5`, viền dòng + cột,
color-mix chưa đăng ký) đã rollback vì nghi gây lag; lag thật do editor mount ở mọi ô và đã sửa riêng.
EN: the dev wants to tune the VGrid row-line opacity from the Cols modal; the earlier rows+columns slider was rolled back on a lag suspicion.

## What Changes

- Modal Columns Control: "Cell borders" Thin 0.5px / Normal 1px / Thick 2px cho viền dòng + viền cột thân bảng (header giữ 1px), lưu localStorage cho mọi grid, mặc định 1px. (Đã thử slider độ mờ — cuộn lag; rồi hiện | ẩn — mất ranh giới cột; design §7–§8.)
- `--grid-row-border-alpha` set trên root grid; màu viền dòng = `@property` `<color>` (mix 1 lần trên root). Viền cột không đổi.
- Port tmsv2 `wbootstrap/grid` (prefix `of1-v-grid`, `--of1-grid-row-line`).

## Capabilities

### New Capabilities
- `vgrid-row-border-opacity`: độ mờ viền dòng VGrid chỉnh từ modal Cols.

## Impact

- of1-tms `webui/ui/src/vgrid/grid/` (`VGrid.tsx`, `view/Plugin.tsx`, `stylesheet.scss`, mới `view/RowBorderOpacity.ts`), `vgrid/lib/input.ts` (shim `WSlider`).
- tmsv2 `webui/ui/src/wbootstrap/grid/` tương ứng.
