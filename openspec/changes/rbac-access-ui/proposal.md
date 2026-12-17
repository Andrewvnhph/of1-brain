## Why

Trên `ai/rbac`, app / RPC không gắn `app` thì ai cũng dùng được (mở mặc định), user không có quyền sửa vẫn thấy nút Sửa / Xoá và chỉ bị báo `PERMISSION_DENIED` sau khi bấm, và chưa có cách cho mọi người xem các app dùng chung (test, demo, tài liệu, tra mã hàng). Dev chốt hướng xử lý ngày 2026-12-11 (`designs/of1-tmsv2/rbac-access-ui.md` §7–§8).
EN: untagged apps / RPCs are open by default, users see edit buttons they cannot use, and shared read-only apps have no model; the dev settled the approach on 2026-12-11.

## What Changes

- Khai báo app ở backend có thuộc tính `visibility`: `PUBLIC` (mọi người thấy + xem trong công ty đang làm việc, **chỉ đọc**) / `ASSIGNED` (mặc định, phải được gán). User chưa phân phòng ban vẫn thấy app `PUBLIC`.
- **BREAKING**: mọi app / trang con trong registry FE và mọi `@RpcMethod` phải khai báo `app` có trong catalog (trừ trang khung và danh sách RPC hệ thống) — đóng mặc định. Có công tắc bật kiểm tra để triển khai không khoá người dùng.
- Badge "Chỉ xem" ở tile Home, Sidebar, tiêu đề trang khi có xem nhưng không sửa / xoá.
- Lớp 1 quyền sửa / xoá trên UI: helper `rowAccess(row, app)` (cờ dòng `canEdit` / `canDelete` nếu có, không thì quyền theo app); form / danh sách base class tự áp — nút Tạo, form chỉ đọc, ẩn Lưu / Xoá. App của trang lấy từ page context.
- Lớp 2 (cờ theo dòng do BE tính, mức dữ liệu theo base class entity, `OwnedEntity.department_id`, xoá nhiều báo dòng bị từ chối) **không** nằm trong change này → change `rbac-data-scope`.

## Capabilities

### New Capabilities
- `rbac-access-ui`: hiển thị app theo quyền (catalog đóng mặc định, `PUBLIC` chỉ đọc), badge chỉ xem, quyền sửa / xoá trên form và danh sách theo app với điểm nối cho cờ theo dòng.

### Modified Capabilities
(none — `rbac` chưa archive; requirement "RPC enforcement" ("Methods without `app` SHALL behave as before") được thay bằng requirement ở đây; cập nhật spec `rbac` ở task cuối)

## Impact

- Repo `/c/OF1/of1-tms-platform/of1-tms/`, nhánh `ai/rbac` (phụ thuộc change `rbac-builtin-admin` — platform admin đi qua cùng engine).
- BE `module/core`: `AppDefinition`, `CoreApps`, `AppCatalogSync` (+ cột `security_app.visibility`), `AccessLoader`, `RpcDispatcher`, `SecurityRoleService` (chặn cấp ghi cho app `PUBLIC`), cấu hình công tắc.
- FE `webui/ui`: `app/access/*` (`rowAccess.ts` mới, `isViewOnly`, `ViewOnlyBadge`), `app/PageContext.ts`, `entity/EntityEditor.tsx`, `entity/DbEntityList.tsx`; `webui/host`: `AppGrid.tsx`, `Sidebar.tsx`, `AppPage.tsx`; `webui/tms`: gắn `app` cho mọi app hiện có + `RoleMatrix` khoá app `PUBLIC`.
- Mọi module có `@RpcMethod` (core, tms, fleet…) phải gắn `app`.
