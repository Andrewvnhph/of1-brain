## Why

Review độc lập của `rbac-access-ui` tìm ra các chỗ truy cập theo id không kiểm tra đối tượng đích (IDOR — OWASP A01): favorite lưới của người khác sửa / xoá được; công ty của tenant khác đọc / sửa / chuyển / khoá được khi có `core.company`; picker "Thêm user công ty" liệt kê tài khoản mọi tenant và bắt cấp thêm `core.account`. `AccessLoader` truy vấn membership lặp 3 lần mỗi lần cache miss. Dev duyệt sửa 2026-12-12.
EN: object-level checks are missing on favorites and companies, the account picker leaks every tenant's accounts, and AccessLoader repeats queries.

Nghiên cứu: OWASP IDOR cheat sheet, Odoo multi-company record rules, Salesforce lookup filters — `designs/of1-tmsv2/rbac-access-hardening.md` §2.

## What Changes

- Grid favorites: lưu (có id) / xoá / đánh dấu dùng chỉ trên favorite của chính người gọi; không phải của mình ⇒ `NOT_FOUND`.
- Công ty: xem / tìm / cây / lưu / chuyển / đổi trạng thái chỉ trong công ty đang làm việc và công ty con (platform admin không giới hạn); tạo gốc mới hoặc tách thành gốc chỉ platform admin.
- RPC mới `CompanyUserService.accountOptions` (`core.member` WRITE) cho picker "Thêm user công ty": bắt buộc từ khoá ≥ 2 ký tự, tối đa 50 dòng, bỏ thành viên hiện tại; FE dùng RPC này.
- `AccessLoader`: membership + category tính một lần mỗi lần cache miss (không đổi hành vi).
- Không code: picker tài xế giữ `searchTransporters` (role mẫu cấp `fleet.transporter` VIEW); remount khi đổi công ty đã có (`AppShell` `key={sessionKey}`); master data theo RBAC như app khác.

## Capabilities

### New Capabilities
- `rbac-access-hardening`: kiểm tra quyền trên đối tượng cho favorites và công ty; picker tài khoản theo app của màn chủ.

### Modified Capabilities
- (none)

## Impact

- Backend `module/core`: `UIGridFavoriteService` / repository, `CoreCompanyService` (+ SQL tìm công ty), `RbacGuard`, `CompanyUserService`, `AccessLoader`.
- Frontend `webui/tms`: `CompanyUserPage.tsx` (`AccountPickPlugin`).
- Không migration. Nhánh `ai/rbac-access-hardening` (từ `ai/rbac-access-ui`).
