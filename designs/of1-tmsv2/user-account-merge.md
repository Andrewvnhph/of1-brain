# Gộp Tài khoản & User công ty (dev 2026-12-16)

## Hiện trạng
- **Quản trị › Tài khoản** (`core.account`, `AccountPage` / `AccountList`): danh sách tài khoản toàn hệ thống (Tên đăng nhập, Họ tên,
  Email, Ngày tạo) + "Tạo tài khoản" (Keycloak). Không gắn công ty.
- **Quản trị › User công ty** (`core.member`, `CompanyUserPage`): thành viên của công ty đang làm việc (phòng ban, trạng thái, role cá
  nhân có hạn, quyền thực tế). Thêm user = chọn tài khoản có sẵn.
- Admin phải qua 2 màn để có 1 người dùng làm việc được: tạo tài khoản → sang User công ty thêm vào công ty / phòng ban.

## Nghiên cứu
| Hệ thống | Cách làm | Nguồn |
|---|---|---|
| Odoo | 1 màn **Settings › Users**; công ty là thuộc tính của user (Allowed Companies, Default Company) | [Odoo companies](https://www.odoo.com/documentation/18.0/applications/general/companies.html), [forum](https://www.odoo.com/hi_IN/forum/help-1/what-is-the-practical-effect-of-adding-a-company-in-the-field-allowed-companies-in-a-users-settings-57878) |
| Business Central | 1 màn **Users** / User Card; quyền theo công ty qua permission set / security group có cột Company | [ui-define-granular-permissions](https://learn.microsoft.com/dynamics365/business-central/ui-define-granular-permissions), [ui-security-groups](https://learn.microsoft.com/en-us/dynamics365/business-central/ui-security-groups) |
| Dataverse / D365 | 1 danh sách user của môi trường; business unit là trường của user | (đã dẫn ở rbac.md) |
→ Đều **một màn người dùng**, công ty / phòng ban là thuộc tính hoặc phần gán của người dùng.

## Đề xuất
- **Một màn "Người dùng"** (Quản trị), thay 2 mục cũ. Danh sách = người dùng của **công ty đang làm việc** (như User công ty hiện tại)
  + cột tài khoản (Tên đăng nhập, Email, Ngày tạo).
- **"Thêm người dùng"** 1 luồng: nhập tên đăng nhập / email → nếu tài khoản đã có thì chọn, chưa có thì **tạo tài khoản** (Keycloak) ngay
  trong popup → chọn phòng ban → lưu ⇒ tài khoản + thành viên công ty + phòng ban.
- **PLATFORM_ADMIN**: thêm bộ lọc "Tất cả tài khoản" (gồm tài khoản chưa thuộc công ty nào) để xử lý tài khoản mồ côi.
- Quyền: xem / thêm thành viên = `core.member`; **tạo tài khoản mới** cần thêm `core.account` Sửa (định danh dùng chung mọi công ty).
  Giữ 2 app trong catalog (role không phải cấu hình lại), chỉ gộp màn hình.
- Bỏ mục menu "Tài khoản"; route cũ chuyển hướng sang "Người dùng".

## Cần dev chốt
1. Tên màn: "Người dùng" hay giữ "User công ty"?
2. Giữ 2 quyền app (`core.account` cho tạo tài khoản, `core.member` cho thành viên) hay gộp thành 1 app?
3. Admin công ty có được **tạo tài khoản mới** không, hay chỉ PLATFORM_ADMIN?

## Quyết định (dev 2026-12-16)
1. Tên màn **"Người dùng"** (Quản trị), thay "User công ty" + "Tài khoản".
2. **Giữ 2 app**: `core.member` (thành viên công ty: thêm tài khoản có sẵn, phòng ban, role cá nhân, trạng thái) và `core.account`
   (định danh dùng chung: tạo tài khoản mới, sửa họ tên / email). Chỉ gộp màn hình.
3. Admin công ty **tạo được tài khoản nếu role có `core.account` Sửa**; admin công ty chỉ sửa họ tên / email của tài khoản **thuộc công ty
   mình** (thành viên ACTIVE / bất kỳ trạng thái của công ty đang làm việc); PLATFORM_ADMIN sửa mọi tài khoản + bộ lọc "Tất cả tài khoản".

## Quyết định cuối (dev 2026-12-16): KHÔNG gộp — chỉ đổi tên
"User công ty" → **"Người dùng"** (menu Quản trị, tiêu đề list, nút "+ Người dùng" ở Phòng ban, nhãn app `core.member`, câu báo lỗi,
hướng dẫn). Màn "Tài khoản" giữ nguyên. Commit `ai/rbac-field-entity` (xem Summary). Các mục "Đề xuất" phía trên không làm.
