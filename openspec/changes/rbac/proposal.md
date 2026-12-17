## Why

of1-tmsv2 cần phân quyền nhiều công ty theo cây `core_company`. Hiện trạng: `security_permission` seed tay (không ai dùng), `security_role` / `security_account_role` không biết phòng ban hay cây công ty, `core_account_company` không có phòng ban, **chưa RPC nào bị chặn theo quyền**. Dev đã chốt **model v4.1** (`designs/of1-tmsv2/rbac.md` §21–§22, sơ đồ `designs/of1-tmsv2/rbac-class-diagram.html`): phòng ban dạng cây giữ danh sách role, role 3 tầng, quyền theo từng app, role bổ sung có hạn, override, tính lúc chạy + cache.
EN: tmsv2 needs multi-company RBAC on the company tree. Today the permission tables are unused and nothing is enforced. The dev settled model v4.1: a department tree carrying role lists, three-tier roles, per-app access, time-limited personal roles, overrides, computed at runtime and cached.

Đây là **change 1/3**: `rbac` (ai vào app nào, làm thao tác gì) → `rbac-data-scope` (lọc bản ghi theo scope) → `rbac-field` (nhóm cột). Dev chốt chia 2026-12-09.
EN: change 1 of 3; row scope and column groups follow in their own changes.

## What Changes

- **Cây phòng ban** `core_department` (≤ 3 cấp, thuộc 1 node COMPANY / BRANCH, 1 `manager_account_id` / node — chỉ hiển thị) + `core_department_role` (thành viên **kế thừa trực tiếp**, không kế thừa xuống tổ con).
- **User theo công ty**: thay `core_account_company` bằng **`core_company_user`** (drop + tạo lại, `PersistableEntity`, id `BIGINT`), thêm `department_id`, `is_default`; công ty làm việc mặc định = dòng `is_default`; chặn company INACTIVE. 1 account ≤ 1 phòng ban / 1 node công ty. INTERNAL chưa có phòng ban ⇒ không app nào ("chưa phân vị trí").
- **Danh mục app từ code**: `AppDefinition` (app, module, nhóm cột) → `AppCatalogSync` lúc khởi động → `security_app`, `security_field_group`; bỏ khỏi code ⇒ `deprecated`; RPC trỏ app không có ⇒ không khởi động.
- **Role 3 tầng**: SYSTEM (khoá, chỉ làm template, không gán) → CUSTOM công ty (dùng chung cây công ty) → CUSTOM phòng (chỉ phòng đó); sao chép (`source_role_id`) + so sánh với bản gốc; `category` INTERNAL / EXTERNAL.
- **Quyền theo app** `security_role_app`: `view_scope`, `is_write` (gồm action nghiệp vụ), `write_scope`, `is_delete`, `delete_scope`, `is_print`, `is_export`; `delete_scope ≤ write_scope ≤ view_scope`. Nhóm cột `security_role_field_group.level` HIDDEN < MASKED < READ < WRITE (**lưu + cấu hình**; áp dụng ở `rbac-field`).
- **Role bổ sung** `security_account_role` + `reason`, `expires_at` (O2; `include_children` bỏ 2026-12-15 — chỉ hiệu lực ở công ty được gán) — đường duy nhất cho account EXTERNAL.
- **Override** `security_account_app_override` — chỉ cộng thêm, bắt buộc lý do, có hạn.
- **Quyền hiệu lực tại chi nhánh Y** = MAX từng thuộc tính (role của phòng ∪ role bổ sung ∪ override còn hạn), tính lúc chạy, cache `(account, branch)`.
- **Thực thi**: `@RpcMethod(app = "...", op = VIEW | WRITE | DELETE | PRINT | EXPORT)` kiểm tra trong `RpcDispatcher` → `PERMISSION_DENIED`; platform admin bỏ qua. Sidebar / AppTile ẩn app không có quyền xem.
- Chống leo thang, không gỡ admin cuối, job hằng ngày dọn role / override hết hạn.
- UI **Quản trị**: Công ty & Phòng ban, User công ty, Role, Quyền ngoại lệ; avatar › **Quyền của tôi** (quyền thực tế của chính mình) — settings-groups 2026-12-14.
- **BREAKING**: bỏ `security_module`, `security_permission`, `security_role_permission` (seed tay, không có code dùng); thay bảng `core_account_company` (drop + tạo lại — chưa có dữ liệu thật, dev 2026-12-10); `security_role` / `security_account_role` tạo lại với id `BIGINT`.

## Capabilities

### New Capabilities
- `rbac`: cây phòng ban + user công ty, danh mục app, role 3 tầng, quyền theo app, role bổ sung, override, tính quyền hiệu lực, chặn ở RPC, UI quản trị.

### Modified Capabilities
(none — `company-hierarchy` chưa archive; change này chỉ đọc `parent_path`, `type`, `status`)

## Impact

- Repo: `/c/OF1/of1-tms-platform/of1-tms/` (`module/core`, `webui/tms`). Code sản phẩm → cần dev duyệt trước khi code (RED).
- DB: 1 changeset Liquibase (bảng mới, đổi tên, bỏ catalog cũ). `CompanyResolver`, `PermissionLoader`, `ClientContext`, entity `CoreAccountCompany*` đổi theo.
- Hành vi mới: RPC gắn `app` sẽ chặn user chưa có quyền → bootstrap bằng platform admin (`tms-platform-admin`).
- Phụ thuộc `company-hierarchy` (`parent_path`, type) + `entity-base` (id `BIGINT`, `PersistableEntity` / `CompanyEntity`, `ClientContext` Long) → nhánh `ai/rbac` tách từ `ai/entity-base`. Chặn company INACTIVE trong resolver làm luôn ở change này.
- Ngoài phạm vi: lọc bản ghi theo scope (`rbac-data-scope`), áp nhóm cột (`rbac-field`), uỷ quyền / xin-duyệt quyền / rà soát định kỳ / SoD (phase 2), Q15 Q16 Q17 Q19 Q21 Q22, đăng nhập tài xế / cổng đối tác (Q12 Q14 Q7), role mặc định cho account EXTERNAL (đề xuất, ⚑ Q26), nhiều phòng ban / 1 công ty.
