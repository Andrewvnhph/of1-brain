## Why

Service lấy danh tính / công ty ngầm qua `ClientContext.current()` và `guard.workingCompanyId()`, nên chữ ký hàm không cho biết hàm phụ thuộc công ty; còn ~40 câu SELECT viết inline trong security. Dev 2026-12-14: hàm service luôn nhận `ClientContext`, `ICompany` (nếu thuộc công ty) rồi mới tới params; SQL select dùng GroovySql; phòng ban của user (1 user 1 phòng / công ty) suy ra, không truyền. Xem `designs/of1-tmsv2/service-context-params.md`.
EN: make identity and company explicit in service signatures, injected by the dispatcher; move selects to Groovy SQL.

## What Changes

- `ICompany` (id, parentId, code, label, parentPath, departmentId, departmentPath) nạp mỗi request (không cache), gắn vào `ClientContext`.
- `RpcDispatcher` inject tham số kiểu `ClientContext` / `ICompany` (không từ JSON); thiếu công ty ⇒ `COMPANY_REQUIRED` (platform admin chưa chọn công ty ⇒ `null`).
- Kiểm tra khởi động: `@RpcMethod` có tham số đầu `ClientContext`, `ICompany` (nếu có) thứ hai.
- **BREAKING (nội bộ backend)**: mọi `@RpcMethod` core + tms đổi chữ ký `(ClientContext client, [ICompany company,] ...)`; FE không đổi.
- SELECT inline trong security → `sql/security/**.groovy` qua `SqlQueryManager`.
- Rule `designs/of1-tmsv2/rules/backend.md`.

## Capabilities

### New Capabilities
- `service-context-params`: ngữ cảnh người gọi tường minh trong chữ ký service + SQL select qua GroovySql.

### Modified Capabilities
(none)

## Impact

- Repo `/c/OF1/of1-tms-platform/of1-tms/`, nhánh `ai/service-context-params` (từ `ai/rbac-builtin-admin`).
- `module/core` (security, rpc, mọi service), `module/tms` (fleet, demo), test IT tương ứng. FE không đổi.
