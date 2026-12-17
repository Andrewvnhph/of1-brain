## Why
Admin cần thấy và thêm thành viên ngay ở form Phòng ban thay vì đối chiếu với màn User công ty (dev 2026-12-15). Chi tiết: `designs/of1-tmsv2/department-members.md`.

## What Changes
- Tab "Thành viên (N)" trong form Phòng ban đã lưu: user ACTIVE của phòng.
- "+ User công ty" (chuyển user nội bộ của công ty vào phòng) và "+ Tài khoản mới" (thêm tài khoản vào công ty, đặt luôn phòng này) — cần `core.member` WRITE.
- `memberOptions` trả thêm `id`, `departmentCode`.

## Capabilities
### New Capabilities
- `department-members`: thành viên phòng ban trên form phòng ban.
### Modified Capabilities
(none)

## Impact
core (MemberOptionsSql), webui tms (DepartmentPage, CompanyUserPage AddCompanyUser).
