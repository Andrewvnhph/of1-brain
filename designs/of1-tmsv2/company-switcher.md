# company-switcher — chuyển công ty trên thanh điều hướng + session context

> Brainstorm: `brainstorms/of1-tmsv2/rbac.md` (TODO dev 2026-12-10). Nhánh `ai/rbac` (phụ thuộc RBAC change 1).

## 1. Yêu cầu / Requirement
- Nút dropdown trên thanh điều hướng (TopBar) để chuyển giữa các công ty / chi nhánh user được vào.
- Một context lưu thông tin account + công ty để các màn kiểm soát theo user.
EN: a navigation dropdown to switch the working company, and a session context (account + company) for the UI.

## 2. Nghiên cứu / Research

| Hệ thống | Cách làm | Ghi chú |
|---|---|---|
| **Odoo 17/18** | Company switcher trên navbar; session có `allowed_ids` (công ty được vào) và `active_ids` (đang chọn); chọn lưu ở cookie / URL `cids`, gửi kèm mọi request → context `allowed_company_ids` | cho chọn nhiều công ty cùng lúc. Cookie `cids` = quan sát của người dùng forum (`unverified` trong doc chính thức) |
| **Dynamics 365 Business Central** | "Company switcher" pane mở từ app bar (Ctrl+O); **My Settings → Company** = công ty mặc định mở lần đăng nhập sau; company badge để nhận biết | 1 công ty đang làm việc |
| **Azure portal** | Settings → Directories → **Switch**; **Startup directory** = mặc định hoặc "Last visited" | đổi directory = tải lại phiên |

Nguồn / Sources:
- Odoo: https://www.odoo.com/documentation/18.0/developer/howtos/company.html · https://mergebot.odoo.com/odoo/odoo/pull/190218 · https://www.odoo.com/forum/help-1/can-i-set-the-company-with-a-url-278756
- Business Central: https://learn.microsoft.com/dynamics365/business-central/ui-organization-switch · https://learn.microsoft.com/dynamics365/business-central/ui-change-basic-settings
- Azure: https://learn.microsoft.com/en-us/azure/azure-portal/set-preferences

**Chọn / Chosen:** 1 công ty làm việc tại một thời điểm (như Business Central, Azure; khớp `ClientContext.companyId` + scope RBAC tính theo 1 chi nhánh). Không làm multi-select kiểu Odoo (phức tạp hoá scope, chưa có nhu cầu).
Mặc định = `core_company_user.is_default` (như BC My Settings); lựa chọn gần nhất nhớ ở trình duyệt (như Azure "Last visited").

## 3. Quyết định / Decisions
- **S1 Backend `AccessService.getSession()`** (mọi user): `account {id, username, fullName, email, category}`, `companyId`, `company {id, code, name, type}`, `companies[]` = membership ACTIVE có công ty ACTIVE (`isDefault`), `status`, `platformAdmin`, `apps`. Platform admin: mọi công ty ACTIVE.
- **S2 `AccessService.setMyDefaultCompany(companyId)`**: tự đặt mặc định cho mình (phải là membership ACTIVE) — không cần `core.member`.
- **S3 Header**: FE gửi `X-Company-Id` = công ty đang chọn trên **mọi** request (`RestClient` nhận thêm `getHeaders`). Không chọn → không gửi → backend lấy mặc định.
- **S4 Lưu lựa chọn**: `localStorage["of1-tms.company.<loginId>"]`. Lựa chọn không còn hợp lệ (403) → xoá, gọi lại không header (về mặc định).
- **S5 Platform admin**: header được chấp nhận với mọi công ty ACTIVE dù không có membership (`CompanyResolver`).
- **S6 Chuyển công ty** = nạp lại session + quyền, mount lại nội dung (tải lại dữ liệu theo công ty mới) và **giữ app đang mở**; chỉ về menu khi app đó không được phép ở công ty mới (dev 2026-12-10).
- **S8 Cây cha / con (dev 2026-12-10)**: danh sách theo `parent_path`; thụt lề theo số tổ tiên **có trong danh sách** (user chỉ ở chi nhánh ⇒ chi nhánh là gốc). Giống cây công ty của Business Central / Odoo (công ty cha – con) trong switcher. `CompanyRef` thêm `parentId`, `parentPath`.
- **S9 Mặc định khi không có `is_default` (dev 2026-12-10)**: công ty **đầu tiên theo thứ tự cây** (`parent_path`), không còn theo membership cũ nhất. Công ty được chọn tự động cũng được nhớ ⇒ reload giữ nguyên. Lưu **sessionStorage** (theo tab): reload giữ, tab mới / đăng nhập lại dùng mặc định (để ★ có tác dụng); logout xoá. Thứ tự cây = so số theo từng đoạn `parent_path` (không phụ thuộc collation).
- **S9b Platform admin không có membership**: công ty ACTIVE đầu tiên theo cây (dev 2026-12-10).
- **S10 Cache session**: session cuối lưu sessionStorage theo login (chỉ dùng khi khớp công ty đang chọn, bỏ khi tải thất bại) ⇒ reload hiện ngay switcher + công ty, sau đó `getSession` làm mới. (Giống Azure "last visited" directory.)
- **S11 Một bộ chọn công ty (dev 2026-12-10, A)**: các màn phân quyền không có ô chọn công ty riêng; quản trị công ty làm việc (TopBar), nhãn chỉ đọc, tải lại khi đổi công ty.
- **S7 Context**: `SessionStore` (ngoài React, cho `RestClient`) + `SessionContext` / `useSession()` (React). `AccessStore` được set từ session.

## 4. File
- BE: `security/admin/AccessService` (+ `UserSession`), `CompanyResolver` (+ platformAdmin), `ClientContextFilter`.
- FE `ui`: `app/session/` (`SessionStore`, `SessionContext`, `CompanySwitcher`), `app/backend/RestClient` + `BackendConfig` (`getHeaders`).
- FE `host`: `AppShell` (nạp session, header, remount), `TopBar` (switcher + account trong avatar menu).

## 5. Task (TDD)
1. RED `AccessServiceIT` getSession / setMyDefaultCompany; `CompanyResolverTest` platform admin.
2. RED vitest `SessionStore`, `RestClient` header, `CompanySwitcher`.
3. GREEN BE → FE; tsc; host build; review.
