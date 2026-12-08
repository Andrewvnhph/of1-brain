## Context

Research + mô hình đầy đủ / full research and model: `designs/of1-tmsv2/rbac.md`.
Target: `/c/OF1/forgejo/of1-tms-platform/of1-tms/`, `module/core` + `webui/tms`.

Hiện trạng (đã đọc code): `20261119093433-security-tables.yaml` tạo `security_module`, `security_permission` (seed `vehicle:*`, `planning:*`, `driver:*`), `security_role` (không seed), `security_role_permission`, `security_account_role` (PK `account_id, role_id, company_id`). `PermissionLoader.load(accountId, companyId)` (`@Cacheable("permissions")`, 5') join 3 bảng. `ClientContext.hasPermission` tồn tại nhưng không được gọi; `RpcDispatcher` chỉ kiểm `AccessLevel.INTERNAL`. `CompanyResolver` internal → `X-Company-Id` + membership `core_account_company` `ACTIVE`.

## Goals / Non-Goals

**Goals:** catalog quyền khai báo trong code và tự đồng bộ; role hệ thống + role riêng company (clone); gán role theo node company có kế thừa xuống cây; chống leo thang; enforcement ở RPC; UI quản lý role + thành viên.

**Non-Goals:** phân quyền theo cột (change riêng `rbac-field`); data scope theo bản ghi (phase 2, khớp `DataScope` of1-platform); role hết hạn; workflow phê duyệt; audit log chi tiết; ReBAC/Zanzibar; seed role hệ thống; đưa permission vào JWT.

## Decisions

1. **Giữ action-permission `<resource>:<action>`**, không chuyển sang `Capability` level của of1-platform. Lý do: schema tmsv2 đã dùng action, mịn hơn (vd `planning:approve` không nằm trên thang Read/Write). EN: keep fine-grained actions already in tmsv2.
2. **Code là nguồn sự thật cho catalog permission; DB là nguồn cho mọi role (hệ thống + custom) và assignment.** Role hệ thống do platform admin nhập trên UI (dev 2026-12-07 "tự input"), không seed. Sync catalog chạy ở `ApplicationReadyEvent`, sau Liquibase. Permission bị bỏ khỏi code → `deprecated=true` (giữ FK, loại khỏi tính quyền) thay vì xoá.
3. **Fail-fast**: bean nào có `@RpcMethod(permission = X)` mà X không có trong catalog → app không khởi động. Đây là phần "detect" của TODO.
4. **Clone-and-diverge** cho role custom (dev xác nhận 2026-12-07; Salesforce/NetSuite/AWS): đơn giản, dự đoán được; thay đổi role hệ thống không âm thầm mở rộng quyền ở công ty. `diffWithSource` trả `{added, removed}` so với role gốc hiện tại để admin áp dụng tay. Live-inherit bị loại vì khó giải thích "tại sao user tự nhiên có quyền mới".
5. **`grant_all_assignable`** (chỉ role hệ thống, platform admin bật) — tính động trong query, role kiểu "Quản trị công ty" tự nhận quyền mới mà không phải sửa tay.
6. **Scope kế thừa kiểu Azure RBAC**: assignment ở node X với `include_children` hiệu lực cho mọi node có `parent_path LIKE X.parent_path || '%'`. Query 1 lần:
   ```sql
   SELECT DISTINCT p.id FROM security_permission p
   JOIN security_role r ON r.status='ACTIVE'
   JOIN security_account_role ar ON ar.role_id = r.id
   JOIN core_company target ON target.id = :companyId
   JOIN core_company scope  ON scope.id = ar.company_id
   LEFT JOIN security_role_permission rp ON rp.role_id = r.id AND rp.permission_id = p.id
   WHERE ar.account_id = :accountId AND p.deprecated = false
     AND (ar.company_id = :companyId OR (ar.include_children AND target.parent_path LIKE scope.parent_path || '%'))
     AND (rp.permission_id IS NOT NULL OR (r.grant_all_assignable AND p.assignable))
   ```
7. **Role custom gắn với node**, dùng được ở node đó và cây con (giống `assignableScopes`). Gán ngoài phạm vi → `ROLE_SCOPE_INVALID`.
8. **Chống leo thang**: `saveRole` / `assignRole` yêu cầu `permissions(role) ⊆ effective(actor, currentCompany)` trừ platform admin. Gỡ assignment làm company mất người cuối cùng có `security.member:manage` → `MEMBER_LAST_ADMIN`.
9. **Cache**: `@CacheEvict(value="permissions", allEntries=true)` trên mọi thao tác ghi role/assignment/sync. Dữ liệu nhỏ; evict theo key không đúng khi có kế thừa cây.
10. **Enforcement ở dispatcher**, không dùng Spring `@PreAuthorize` — đồng nhất với `AccessLevel` hiện có và RPC chỉ đi qua `RpcDispatcher`.
12. **Nhiều role → merge lấy quyền cao nhất (dev 2026-12-08)**: chỉ grant, không deny → effective = union (`SELECT DISTINCT` ở decision 6), role trùng nguồn tính 1 lần, role rộng không bị role hẹp làm giảm. Không dùng deny vì kết quả phụ thuộc thứ tự, khó giải thích cho admin công ty. Phase 2 `data_scope`: cùng permission → lấy scope lớn nhất `OWN < COMPANY < SUBTREE`. `getEffectivePermissions` trả nguồn của từng quyền cho màn Thành viên.
    EN: grant-only, union merge, highest wins; per-permission max data scope in phase 2; an explain RPC lists each permission's source roles.
13. **3 loại phân quyền (dev 2026-12-08)**: (1) màn hình + chức năng — **change này**; (2) theo cột — change riêng `rbac-field` sau khi dev phân tích; (3) giả định theo dòng (data scope) — phase 2. Catalog có `kind` (`SCREEN`/`ACTION`/`FIELD`) + `screen_id` để nhóm ma trận. Màn hình khai báo `permission?` trên `AppConfig`/`AppChild`; không khai báo = ai cũng thấy.
    EN: screen + function permissions are in this change; column permissions get their own change; row scope is phase 2.
11. **Error codes**: `PERMISSION_DENIED`, `ROLE_CODE_DUPLICATED`, `ROLE_SYSTEM_READONLY`, `ROLE_PERMISSION_NOT_ASSIGNABLE`, `ROLE_AUDIENCE_MISMATCH`, `ROLE_SCOPE_INVALID`, `ROLE_ESCALATION_DENIED`, `ROLE_IN_USE`, `MEMBER_NOT_FOUND`, `MEMBER_LAST_ADMIN`, `NOT_FOUND`.

## Data model

`security_permission` + `kind VARCHAR(20) NOT NULL DEFAULT 'ACTION'` CHECK in (`SCREEN`,`ACTION`,`FIELD`), `screen_id VARCHAR(100)`, `label VARCHAR(255)`, `assignable BOOLEAN NOT NULL DEFAULT true`, `audience VARCHAR(20) NOT NULL DEFAULT 'INTERNAL'` CHECK in (`INTERNAL`,`PARTNER`,`ANY`), `deprecated BOOLEAN NOT NULL DEFAULT false`, `sort_order INT`.

`security_role` + `code VARCHAR(50) NOT NULL`, `company_id VARCHAR(36) NULL` FK `core_company`, `source_role_id VARCHAR(50) NULL` FK `security_role`, `audience VARCHAR(20) NOT NULL DEFAULT 'INTERNAL'` CHECK in (`INTERNAL`,`PARTNER`), `grant_all_assignable BOOLEAN NOT NULL DEFAULT false`, `status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'`, `created_at`, `updated_at`; unique index `(COALESCE(company_id, ''), code)`; CHECK `grant_all_assignable = false OR company_id IS NULL`.

`security_account_role` + `include_children BOOLEAN NOT NULL DEFAULT false`, `granted_by VARCHAR(36)`, `granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`; idx `company_id`.

Backfill: role hiện có (nếu có) → `code = id`, các cột khác theo default.

## Risks / Trade-offs

- [Bật enforcement làm user hiện tại mất quyền] → RPC hiện có chưa gắn `permission`; chỉ RPC mới/được chọn gắn dần; bootstrap bằng platform admin.
- [Clone không nhận quyền mới] → diff + nút áp dụng; role quản trị dùng `grant_all_assignable`.
- [Không seed role → hệ thống mới chưa ai có quyền] → platform admin bypass, tự nhập role hệ thống + gán admin đầu tiên.
- [Evict toàn bộ cache] → số account nhỏ, TTL 5'; chấp nhận.
- [Phụ thuộc `company-hierarchy`] → làm trên nhánh tách từ `ai/company-hierarchy`.

## Assumptions

- A1 "rule được detect" = permission khai báo trong code, sync + kiểm tra lúc khởi động.
- A2 ✓ dev xác nhận: role custom = clone-and-diverge.
- A3 `include_children` default `false`.
- A4 ✓ dev 2026-12-07: role hệ thống do platform admin nhập trên UI, không seed.
- A5 Data scope → phase 2.
- A6 Platform admin = Keycloak realm role `tms-platform-admin`.

## Open Questions

(none)
