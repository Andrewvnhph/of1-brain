## 1. of1-tms (`ai/vgrid-row-border-opacity`)
- [x] 1.1 RED `__tests__/RowBorderOpacity.test.ts` (8 test) + thêm vào `test:v2`
- [x] 1.2 GREEN `view/RowBorderOpacity.ts`, `stylesheet.scss` (`@property`), `VGrid.tsx` (apply + event), `Plugin.tsx` (slider), shim `WSlider`
- [x] 1.3 Cập nhật test hồi quy `CellEdges.test.tsx` (viền cột vẫn đặc)
- [x] 1.4 `pnpm test:v2` 199/199 · tsc 81 = baseline · `dev-build` ✓ · review
- [x] 1.5 Commit + push `539aef9f06`
- [ ] 1.6 Dev thử tay: kéo slider, light / dark, reload, nhiều grid cùng lúc, cuộn bảng lớn không lag

## 2. tmsv2 (`ai/vgrid-row-border-opacity`)
- [x] 2.1 Port (prefix `of1-v-grid`, `--of1-grid-row-line`, `WSlider` từ `../../input`), vitest 532/532, tsc 28 = baseline, host build ✓
- [x] 2.2 Commit + push `1f1470f`

## 2b. Cập nhật 2026-12-17
- [x] Mặc định 50 % (`3476427694`, tmsv2 `60efac5`)
- [x] Phương án (a): "Cell borders" áp viền cột thân bảng, header giữ đặc; `CellBorderOpacity` (`f430eec122`, tmsv2 `1a3c03c`)
- [x] Cuộn lag → chỉ hiện | ẩn (checkbox `CellBorders`, bỏ slider / alpha) — `a5f58bdd84`, tmsv2 `7d45945`; benchmark headless ghi ở design §7
- [x] Ẩn làm mất ranh giới cột → độ dày Thin / Normal / Thick (`CellBorderWidth`) — `df372e268e`, tmsv2 `8b26095`
- [x] 0.2 / 0.5 / 1px không phân biệt được (đo Chrome) → mức màu đặc Light / Normal / Strong (`CellBorderLevel`) — `cf8a9daae9`, tmsv2 `78530dc`
- [x] Mặc định Light — `2f745fecff`, tmsv2 `9ec6074`

## 3. Docs
- [x] 3.1 Design, brainstorm `[x]` + Summary, `of1-tms/overview.md`, `of1-tmsv2/overview.md`
