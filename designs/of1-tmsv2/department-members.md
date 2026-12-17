# department-members — tab Thành viên trong form Phòng ban

> TODO `brainstorms/of1-tmsv2/rbac.md` (dev 2026-12-15): "Form Phòng ban cần list User thuộc phòng ban đó, cho phép thêm
> User/Account tại vị trí phòng ban". Repo of1-tms, nhánh `ai/rbac-builtin-admin` (sửa nối tiếp).

## 1. Hiện trạng
Thành viên chỉ đổi phòng ở Quản trị › User công ty (từng user). Form Phòng ban có tab Thông tin / Role / Quyền nhưng
không thấy ai đang thuộc phòng — admin phải đối chiếu hai màn.

## 2. Nghiên cứu / Research
| Hệ thống | Cách làm | Nguồn |
|---|---|---|
| Odoo | Phòng ban (`hr.department`) có danh sách nhân viên của phòng ngay trên phòng ban (nút Employees) | [Odoo hr organization](https://www.odoo.com/documentation/master/developer/reference/standard_modules/hr/hr_organization.html) |
| Dynamics 365 | Business unit có danh sách Users; đổi BU của user từ user hoặc BU | [Business units](https://learn.microsoft.com/power-platform/admin/create-edit-business-units) |
"Thêm user từ màn BU" của Dynamics — `unverified` chi tiết giao diện.

## 3. Thiết kế
- Tab **Thành viên (N)** (phòng đã lưu): danh sách user ACTIVE của **đúng nút phòng này** (không gồm nhóm con) — Tên đăng
  nhập, Họ tên, Loại. Nguồn `DepartmentService.memberOptions` (đã có, `core.company` VIEW), lọc `departmentId = id`.
- Nút (cần `core.member` WRITE — kiểm chéo app `can('WRITE', APPS.MEMBER)`; backend `CompanyUserService` đã kiểm):
  - **+ User công ty**: popup chọn nhiều user nội bộ của công ty chưa ở phòng này (cột "Phòng hiện tại") →
    `CompanyUserService.setDepartment` từng user (chuyển phòng; luật last-admin vẫn áp, lỗi báo theo từng user).
  - **+ Tài khoản mới**: chọn tài khoản chưa thuộc công ty (`AddCompanyUser`, `accountOptions`) →
    `CompanyUserService.add(accountId, companyId, departmentId = phòng này)`.
- Backend: `MemberOptionsSql` trả thêm `id` (company user) và `departmentCode` (LEFT JOIN `core_department`).
- Không làm: gỡ user khỏi phòng (vẫn ở User công ty), thành viên của nhóm con.

## 4. Kết quả — `add1d7b`
IT `DepartmentServiceIT.memberOptions_carryCompanyUserIdAndDepartmentCode` + 5 test FE (RED trước). Core ITs liên quan xanh; tms 262; tsc 30 (mốc). Chưa bấm thử UI.

## 5. Gộp Thông tin (dev 2026-12-15)
Tab Thông tin bỏ; Mã · Tên · Trưởng phòng thành hàng đầu form luôn hiện; tab Thành viên (mặc định) · Role · Quyền. Lý do: tab chỉ 3 ô, luôn thấy đang sửa phòng nào, lưu từ tab nào cũng được — giống form Odoo (trường chính + notebook, [docs](https://www.odoo.com/documentation/latest/developer/reference/user_interface/view_architectures.html)).
