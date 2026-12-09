# TMSBillListV2 — gộp cột Verify vào "Thiếu Thông Tin" / Merge the Verify columns into "Missing info"

> TODO: `brainstorms/of1-tms/mchien.md` — `[bill,+ui] UITMSBillListV2 gộp cột`
> Code: of1-tms `ai/vgrid-active-cell-editor` `356f0b5cb6` (cần `renderCellEnd` / `customTooltip` của nhánh này, chưa có trên `develop`)

## Bài toán / Problem
Nhóm **Check Thanh Toán** và **Check Thông Tin Xe** mỗi nhóm có 2 cột liền nhau nói cùng một chuyện: `Verify …` (icon ✓/✗, 60px, tooltip = log) và `Thiếu Thông Tin` (text log). Tốn chỗ, lặp thông tin.
EN: each group had a Verify icon column next to a "Missing info" log column — the same information twice.

## Giải pháp / Approach
- Bỏ `_verifyPaymentInfo`, `_verifyVehicleTrip` (config + `fieldGroups`).
- `paymentInfoLog` / `vehicleTripLog`:
  - `renderCellEnd: (_ctx, d) => renderVerifyStatus(d.record['verify…'])` — ✓ `text-success` / ✗ `text-danger` / không có gì khi chưa kiểm tra (`null` / `undefined`). Luôn hiện (không `cellEndOnHover`) vì là trạng thái, không phải hành động.
  - `customTooltip: verifyLogTooltip(logField, verifyField)` — log nhiều dòng (`pre-line`); không có log → "Đủ thông tin" / "Thiếu thông tin" / "Chưa kiểm tra" (customTooltip luôn bọc ô nên không để popup rỗng).
  - `hint` = hint cũ của cột Verify; width 150 (trước 60 + 120 / 60 + 135).
- EN: Verify columns removed; their ✓/✗ sits at the end of the log cell; hover shows the log or the verify state.

## Giả định / Assumptions
- Chỉ TMSBillListV2 (`logisticsv2`); list cũ `logistics/tms/bill`, housebill, `UIVehicleTripGoodsTrackingList` giữ nguyên.
- **Mất filter theo trạng thái Verify** (cột cũ filter options true / false / N/A). Cột log vẫn filter như trước (không bật). Nếu dev cần filter trạng thái → thêm sau (vd option filter trên cột log theo cờ verify).
- Không port tmsv2 (config cột TMS, không phải lõi VGrid).
- OpenSpec: không tạo change riêng — đổi UI config nhỏ, ghi đủ ở design này.

## Test
`__tests__/TMSBillListV2EditorMount.test.ts` (+1: cột Verify mất, field groups, helper, renderCellEnd / customTooltip) red→green; `__tests__/TMSBillRecordConfigV2.test.ts` parity test loại 2 cột Verify. of1-tms test:v2 175/175, tsc 81 = baseline, dev-build ✓.
