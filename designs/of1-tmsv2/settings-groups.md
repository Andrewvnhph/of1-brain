# settings-groups — Cài đặt + Quản trị (group riêng)

> TODO `brainstorms/of1-tmsv2/rbac.md` (dev 2026-12-14): "phân bổ lại app setting".
> v1 (`de2cd6e`): 3 ô nhóm có tab trong Cài đặt → dev hỏi "đưa ra thành 1 group riêng đồng cấp setting ổn hơn ko" → **v2**
> (`8217790`, thay v1). Repo of1-tms, nhánh `ai/rbac-builtin-admin`. Chỉ frontend.

## 1. Hiện trạng trước / Before
Cài đặt có 8 ô ngang hàng trộn danh mục, tổ chức, phân quyền. "Quyền thực tế" là quyền của chính user nhưng nằm chung.

## 2. Nghiên cứu / Research
| Hệ thống | Cách làm | Nguồn |
|---|---|---|
| Odoo | Users & Companies nằm **trong** Settings | [Odoo — Users](https://www.odoo.com/documentation/latest/applications/general/users.html) |
| Dynamics 365 / Power Platform | Users, Business units, Security roles ở **Power Platform admin center** — khu quản trị riêng, ngoài cài đặt app | [Users settings](https://learn.microsoft.com/power-platform/admin/users-settings), [Business units](https://learn.microsoft.com/power-platform/admin/create-edit-business-units), [Assign security roles](https://learn.microsoft.com/power-platform/admin/assign-security-roles) |

Chọn kiểu Dynamics: đối tượng khác nhau (nghiệp vụ duy trì danh mục vs admin quản tổ chức / quyền), phân quyền nhiều tầng.
"Phù hợp hơn với hệ nhiều tầng" là suy luận — `unverified`.

| Phương án | Ưu | Nhược | Kết luận |
|---|---|---|---|
| v1: 3 ô nhóm + tab trong Cài đặt | 1 app | thêm tầng tab (Địa lý tab-trong-tab), user thường vẫn thấy ô Phân quyền vì Quyền thực tế, cần `AppChild.apps` | loại |
| **v2: group Quản trị đồng cấp** | 1 ô = 1 màn, đúng 1 app RBAC, user thường không thấy khu quản trị | thêm 1 ô ở màn chính | **chọn** |

## 3. Thiết kế / Design
| Ô màn chính | Con (app RBAC) |
|---|---|
| **Cài đặt** (`/settings`) | Địa lý (`core.location`) · Đơn vị tính (`core.unit`) |
| **Quản trị** (`/admin`, mới, ngay sau Cài đặt) | Công ty & Phòng ban (`core.company`) · User công ty (`core.member`) · Tài khoản (`core.account`) · Role (`core.role`) · Quyền ngoại lệ (`core.override`) |
| avatar › **Quyền của tôi** | `/me/my-access` — app `me` đăng ký nhưng **không** có trong `ALL_APPS` (không là ô màn chính), mọi user mở được |

- Ẩn theo quyền dùng cơ chế sẵn có (`visibleChildren`, `isAppVisible`): Quản trị ẩn khi không xem được con nào.
- Bỏ `AppChild.apps` / `SettingGroupPage` của v1.
- Đường dẫn cũ `/settings/roles|company|accounts|company-users|overrides|my-access` không còn (chưa phát hành).

## 4. Phòng ban trong form công ty (dev 2026-12-14) — chỉ xem
Dev hỏi "dồn Công ty và Phòng ban về 1, tạo phòng ban trong form editor của công ty?" → **không** tạo / sửa trong form:
phòng ban là cây ≤ 3 cấp có trưởng phòng, role, thành viên; người sửa khác (admin công ty vs admin tập đoàn); màn Phòng ban
làm việc trên công ty đang chọn (`ICompany`). Hệ thống tương tự quản lý riêng:
[Odoo hr.department](https://www.odoo.com/documentation/master/developer/reference/standard_modules/hr/hr_organization.html)
(department thuộc 1 company, có parent → cây, nằm ở app Employees),
[Dynamics 365 business units](https://learn.microsoft.com/power-platform/admin/create-edit-business-units) (danh sách riêng, có parent).

Thay vào đó (`36b0801`): form công ty có khối **"Phòng ban (N)" chỉ xem** (`DepartmentService.search` với `companyId` của
công ty đang mở — cùng quyền `core.company` VIEW + kiểm phạm vi), thụt theo cấp, kèm trưởng phòng / số người / số role.
Nút **Quản lý phòng ban** chỉ hiện khi công ty đang mở = công ty đang chọn ở TopBar: đóng popup editor, chuyển sang tab
Phòng ban (sự kiện `companyPageNav`; tab của `CompanyPage` chuyển sang controlled, vẫn nhớ trong localStorage).
