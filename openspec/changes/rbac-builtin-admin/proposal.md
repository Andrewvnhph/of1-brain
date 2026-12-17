## Why

Tài khoản `tms-platform-admin` hiện **bỏ qua** lớp phân quyền bằng cờ `platformAdmin` rải ở nhiều chỗ (`RpcDispatcher`, `RbacGuard`, `AccessStore.ts`…), còn `AccessLoader` trả `UNPLACED` + không app nào. Mỗi điểm kiểm tra mới phải nhớ nhánh admin; khi làm che cột (`FieldLevel` không có dòng = `HIDDEN`) admin sẽ bị che hết; màn "Quyền thực tế" của admin rỗng. Dev (2026-12-11) muốn **mọi tài khoản phân quyền theo cùng một cách**.
EN: the platform admin bypasses RBAC through a flag scattered over many places; the dev wants one uniform access model for every account.

Nghiên cứu (AWS `AdministratorAccess`, Django superuser `get_all_permissions`, Keycloak `realm-management`, Salesforce standard profile): admin = một bộ quyền thật, có sẵn, khoá, đi qua cùng engine — xem `designs/of1-tmsv2/rbac-builtin-admin.md` §2.

## What Changes

- Role SYSTEM có sẵn `PLATFORM_ADMIN` (`security_role.is_builtin`), đồng bộ từ catalog lúc khởi động: mọi app chưa deprecated ở scope `ORGANIZATION` cho view / write / delete + print + export, mọi field group `WRITE`.
- `AccessLoader` gắn role này **ảo** cho `tms-platform-admin` (không ghi DB, không cần membership / phòng ban), merge như user thường; nguồn mới `BUILTIN` trong `explainAccess`.
- **BREAKING (nội bộ nhánh `ai/rbac`)**: bỏ bypass ở `RpcDispatcher`, `RbacGuard.checkNoEscalation`, `AccessStore.can` / `isUnplaced`; thay scenario "Platform admin bypass" của change `rbac`.
- Role builtin không sửa / xoá / đổi trạng thái / copy / gán (`ROLE_BUILTIN_READONLY`); hiện chỉ đọc ở tab Hệ thống.
- Giữ cờ `platformAdmin` cho việc ngoài quyền app: ngoài cây company, vào company không membership, sửa role SYSTEM thường, nhãn TopBar.

## Capabilities

### New Capabilities
- `rbac-builtin-admin`: role builtin `PLATFORM_ADMIN` đồng bộ từ catalog và gắn ảo cho platform admin; bỏ bypass.

### Modified Capabilities
(none — change `rbac` chưa archive; scenario "Platform admin bypass" trong `openspec/changes/rbac/specs/rbac/spec.md` được thay bằng requirement ở đây, cập nhật spec `rbac` ở task cuối)

## Impact

- Repo `/c/OF1/of1-tms-platform/of1-tms/`, nhánh `ai/rbac` (chưa merge).
- BE `module/core`: changeset mới `security_role.is_builtin`; `SecurityRole`, `AppCatalogSync`, `AccessLoader` (chữ ký + cache key thêm `platformAdmin`), `AccessSource.Type.BUILTIN`, `RpcDispatcher`, `RbacGuard`, `SecurityRoleService`, `AccessService`.
- FE: `webui/ui/src/app/access/AccessStore.ts`, `webui/tms/src/settings/security/EffectiveAccessPanel.tsx`, `RoleEditor.tsx`.
- Không đổi Keycloak; không đổi API RPC công khai (chỉ thêm mã lỗi `ROLE_BUILTIN_READONLY`).
