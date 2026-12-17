## Why

Mô hình phân quyền đúng ý dev (công ty định nghĩa role; phòng ban / tổ chọn **nhiều** role công ty hoặc role riêng; user nhận role của phòng), nhưng UI tách rời: role phòng ban tạo ở màn Role, gán ở màn Phòng ban; màn Role có tab admin công ty không cần; quyền gộp của phòng không cho biết role nào cấp; role cá nhân / ngoại lệ ngang hàng luồng chính. Dev 2026-12-14: "phân quyền đang khó sử dụng" — chọn nhiều role / phòng (scale). Xem `designs/of1-tmsv2/rbac-admin-ux.md`.
EN: the model is right but the admin UI splits one job across screens; regroup it around "company defines roles, departments pick many".

## What Changes

- Màn Role: tab Công ty mặc định; tab Hệ thống chỉ platform admin; **bỏ tab Phòng ban**.
- Phòng ban › tab Role: **+ Chọn role công ty** (popup chọn nhiều), **+ Role riêng của phòng** (tạo + tự gán), **Tuỳ chỉnh** (clone role công ty thành role của phòng, thay chỗ gốc), **Sửa** role riêng, Gỡ.
- Phòng ban › tab Quyền: kèm **role nguồn** từng app (RPC mới `DepartmentService.departmentAccessDetail`).
- User công ty: role cá nhân + quyền ngoại lệ vào khối **Nâng cao** (user nội bộ, thu gọn mặc định); cấp ngoại lệ ngay từ panel user.
- Không đổi DB.

## Capabilities

### New Capabilities
- `rbac-admin-ux`: bố cục màn quản trị phân quyền theo mô hình nhiều role / phòng ban.

### Modified Capabilities
(none — `rbac` chưa archive; requirement "Administration UI" của `rbac` được chi tiết hoá ở đây)

## Impact

- Repo `/c/OF1/of1-tms-platform/of1-tms/`, nhánh `ai/rbac-admin-ux` (từ `ai/rbac-builtin-admin`).
- BE `module/core`: `DepartmentService.departmentAccessDetail`, helper trong `SecurityRoleService`.
- FE `webui/tms/src/settings/security/*`: `RolePage`, `DepartmentPage`, `CompanyUserPage`, `OverridePage`, `securityApi`.
- Docs `docs/rbac-guide.md`.
