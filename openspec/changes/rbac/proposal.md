## Why

of1-tmsv2 đã có bảng `security_permission` / `security_role` / `security_account_role` nhưng: catalog permission seed tay (lệch với code), role không phân biệt "hệ thống" và "riêng công ty", gán role không biết cây company (`company-hierarchy`), và **chưa RPC nào check permission**. Research (`designs/of1-tmsv2/rbac.md` §2 — GitHub, Auth0/Keycloak Organizations, AWS, Azure, GCP, Salesforce, Dataverse, Odoo, NetSuite) cho thấy mô hình chuẩn: 1 identity + membership theo company, catalog quyền do sản phẩm khai báo, role hệ thống read-only + role công ty clone từ đó, gán theo scope có kế thừa xuống cây.
EN: tables exist but the catalog is hand-seeded, roles are not split system vs company, assignments ignore the company tree, and nothing enforces permissions. We adopt the industry-standard model.

## What Changes

- **Permission catalog từ code**: enum `PermissionDefinition` theo module; `PermissionCatalogSync` upsert lúc khởi động, quyền bị bỏ → `deprecated`, `@RpcMethod.permission` không có trong catalog → fail khởi động. Cờ `assignable` (quyền chỉ platform) + `audience`.
- **Role hệ thống** (`company_id IS NULL`) là dữ liệu do platform admin nhập trên UI (không seed); admin công ty chỉ xem + nhân bản. Cờ `grant_all_assignable` = mọi quyền assignable (tự nhận quyền mới).
- **Role tuỳ biến theo company** (`company_id` = node): tạo trống hoặc **clone** role hệ thống (`source_role_id`), sau đó độc lập; xem diff với role gốc và áp dụng tay. Dùng được tại node đó và cây con.
- **Gán role** `account × role × company` thêm `include_children` → quyền kế thừa xuống company con / chi nhánh; membership kế thừa tương ứng trong `CompanyResolver`.
- **Chống leo thang quyền**, chặn gỡ admin cuối cùng, partner chỉ nhận role `PARTNER`.
- **Quyền màn hình**: `AppConfig`/`AppChild` khai báo `permission?` (kind `SCREEN`) → ẩn khỏi sidebar / AppTile, mở URL trực tiếp → "Không có quyền"; không khai báo = ai cũng thấy. Catalog có `kind` (`SCREEN`/`ACTION`/`FIELD`) + `screen_id`.
- **Thực thi**: `@RpcMethod(permission = "...")` được `RpcDispatcher` kiểm tra → `PERMISSION_DENIED`; platform admin (`tms-platform-admin`) bỏ qua.
- RPC `SecurityRoleService`, `SecurityMemberService`; UI **Cài đặt › Vai trò** và **Cài đặt › Thành viên**.
- Cache `permissions` evict khi đổi role / assignment / catalog.

## Capabilities

### New Capabilities
- `rbac`: permission catalog, role hệ thống + role công ty, gán role theo cây company, thực thi permission ở RPC.

### Modified Capabilities
(none — `company-hierarchy` chưa archive; change này chỉ đọc `parent_path`)

## Impact

- Repo: `/c/OF1/forgejo/of1-tms-platform/of1-tms/`, `module/core` + `webui/tms`.
- DB: thêm cột vào `security_permission`, `security_role`, `security_account_role`; không có dữ liệu role cũ cần migrate.
- **Hành vi mới**: RPC gắn `permission` sẽ trả `PERMISSION_DENIED` cho user chưa được gán role → cần bootstrap admin công ty (platform admin nhập role hệ thống rồi gán admin đầu tiên).
- Phụ thuộc `company-hierarchy` (`parent_path`) → nhánh tách từ `ai/company-hierarchy` hoặc sau khi merge.
- Ngoài phạm vi: phân quyền theo cột (change `rbac-field`), data scope (công ty mẹ xem data con), role có hạn, phê duyệt gán quyền, audit log chi tiết, ReBAC, seed role hệ thống, `of1-platform` (read-only).
