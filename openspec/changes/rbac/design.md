## Context

Mô hình đầy đủ + lịch sử quyết định / full model and decision history: `designs/of1-tmsv2/rbac.md` §21–§22 (v4.1). Sơ đồ / diagram: `designs/of1-tmsv2/rbac-class-diagram.html`.
Target: `/c/OF1/of1-tms-platform/of1-tms/` — `module/core` + `webui/tms`.

Hiện trạng (đã đọc code 2026-12-09) / Current code:
- `20261119093432-core-tables.yaml`: `core_account`, `core_company`, `core_account_company (account_id, company_id, status, joined_at)` PK `(account_id, company_id)` — chưa có phòng ban.
- `20261119093433-security-tables.yaml`: `security_module`, `security_permission` (seed `vehicle:*`, `planning:*`, `driver:*`), `security_role`, `security_role_permission`, `security_account_role`. Không code nào gán / kiểm tra.
- `PermissionLoader.load(accountId, companyId)` `@Cacheable("permissions")`; `ClientContext.hasPermission` không ai gọi.
- `@RpcMethod(label, description, access: AccessLevel)` — `RpcDispatcher` chỉ kiểm `AccessLevel`.
- `CompanyResolver`: internal → `X-Company-Id` + membership `ACTIVE`; **chưa** chặn company INACTIVE (dev chốt 2026-12-09 nhưng `company-hierarchy` chưa làm) → làm trong change này.
- **`entity-base` (2026-12-10, `designs/of1-tmsv2/entity-base.md`)**: `core_company` / `core_account` extends `PersistableEntity`, id **`BIGINT` IDENTITY**; `core_account_company` + `security_account_role` dùng id `BIGINT`; `ClientContext.accountId/companyId`, `CompanyEntity.companyId`, `created_by_account_id` là `Long`; `X-Company-Id` parse Long (sai → 403); không có header → link ACTIVE cũ nhất (D7, tạm). Fleet đã là `CompanyEntity`. Chưa có dữ liệu thật → được drop + tạo lại bảng (dev 2026-12-10).

## Goals / Non-Goals

**Goals:** cây phòng ban + user công ty; danh mục app từ code; role 3 tầng; quyền theo app (lưu đủ scope, cờ, nhóm cột); role phòng ban + role bổ sung có hạn + override; quyền hiệu lực tính lúc chạy + cache; chặn RPC theo app + thao tác; UI quản trị.

**Non-Goals:** lọc bản ghi theo scope + `OwnedEntity.department_id` (`rbac-data-scope`); áp nhóm cột cho grid / form / export (`rbac-field`); uỷ quyền, xin / duyệt quyền, rà soát định kỳ, SoD (phase 2); role mặc định cho EXTERNAL (đề xuất ⚑ Q26); đăng nhập tài xế / cổng đối tác; nhiều phòng ban / 1 công ty; đưa quyền vào JWT.

## Decisions

1. **Quyền theo app, không theo action** (§17, dev 2026-12-08): 1 dòng / (role, app). Action nghiệp vụ nằm trong `is_write` (Q29). Xoá tách riêng với `delete_scope` (Q30 = D2, giống Dynamics / Odoo). EN: one row per role and app; business actions are writes; delete has its own scope.
2. **Danh mục app trong code là nguồn sự thật** — `AppDefinition` bean (id, module, label, nhóm cột + cột); `AppCatalogSync` chạy `ApplicationReadyEvent` sau Liquibase; bỏ khỏi code → `deprecated` (giữ FK). Fail-fast khi `@RpcMethod.app` không có trong catalog. `partnerColumns` / `assigneeColumn` có trong `AppDefinition` nhưng chỉ dùng ở `rbac-data-scope`.
3. **Bỏ Group, phòng ban dạng cây giữ role** (V1–V4): thành viên kế thừa role của **node mình đứng** (live, không copy); không kế thừa xuống tổ con. Giống SAP gán role gián tiếp qua org unit, Oracle role provisioning, Workday.
4. **Role 3 tầng** (V7): SYSTEM khoá (template), CUSTOM công ty (dùng chung cây), CUSTOM phòng. Sao chép khi cần, giữ `source_role_id`, `compareWithSource` tính diff theo app. Không live-inherit từ SYSTEM.
5. **Bỏ `user_type`** (Q11): chỉ `category` INTERNAL / EXTERNAL trên account và role; tài xế / đối tác suy ra từ `tms_driver` / `core_partner`.
6. **Thang scope theo category** (V8, Q31): INTERNAL `OWN(1) < DEPARTMENT(2) < BRANCH(3) < COMPANY(4) < ORGANIZATION(5)`; EXTERNAL `OWN(1) < PARTNER(2)`. `DEPARTMENT` = node + cây con. Change này **lưu + kiểm thứ tự**; lọc bản ghi ở `rbac-data-scope`.
7. **Role bổ sung có hạn** (4.2 = O2): `security_account_role` + `reason`, `expires_at`; đường duy nhất cho EXTERNAL (Q26 ⚑ review lại). Override giữ cho ngoại lệ 1 app (V10).
8. **Tính lúc chạy + cache** (Q37 = A): không bảng quyền theo account. Cache Spring `access` key `accountId:companyId`, TTL 5'.
9. **Merge = MAX từng thuộc tính**, chỉ grant. Thứ tự vẫn đúng sau merge vì mỗi nguồn tự thoả `delete ≤ write ≤ view`.
10. **Chặn ở dispatcher**: thêm `app()` + `op()` vào `@RpcMethod` (không trùng `access()` hiện có). Platform admin (`tms-platform-admin`) bỏ qua.
11. **Chống leo thang** (R4): so từng thuộc tính của từng app với quyền hiệu lực của actor tại company hiện tại. **Last admin**: app `core.member` (write) phải còn ≥ 1 account tại company.
12. **Cache eviction** (R7): `allEntries = true` trên mọi ghi (dữ liệu nhỏ, cây kế thừa làm evict theo key khó đúng); job hằng ngày dọn dòng hết hạn rồi evict.

### Loader (cache miss)

```sql
WITH me AS (
  SELECT cu.department_id FROM core_company_user cu
  WHERE cu.account_id = :accountId AND cu.company_id = :companyId AND cu.status = 'ACTIVE'
),
roles AS (
  SELECT dr.role_id FROM core_department_role dr
  JOIN core_department d ON d.id = dr.department_id AND d.status = 'ACTIVE'
  WHERE dr.department_id = (SELECT department_id FROM me)
  UNION
  SELECT ar.role_id FROM security_account_role ar
  JOIN core_company target ON target.id = :companyId
  JOIN core_company scope  ON scope.id  = ar.company_id
  WHERE ar.account_id = :accountId
    AND (ar.expires_at IS NULL OR ar.expires_at > NOW())
    AND (ar.company_id = :companyId
         OR (ar.include_children AND target.parent_path LIKE scope.parent_path || '%'))
)
SELECT ra.app_id,
       MAX(scope_rank(ra.view_scope))                                  AS view_rank,
       BOOL_OR(ra.is_write)                                            AS is_write,
       MAX(CASE WHEN ra.is_write  THEN scope_rank(ra.write_scope)  END) AS write_rank,
       BOOL_OR(ra.is_delete)                                           AS is_delete,
       MAX(CASE WHEN ra.is_delete THEN scope_rank(ra.delete_scope) END) AS delete_rank,
       BOOL_OR(ra.is_print) AS is_print, BOOL_OR(ra.is_export) AS is_export
FROM roles x
JOIN security_role r     ON r.id = x.role_id AND r.status = 'ACTIVE'
JOIN security_role_app ra ON ra.role_id = r.id
JOIN security_app a      ON a.id = ra.app_id AND NOT a.deprecated
GROUP BY ra.app_id
```
+ truy vấn tương tự cho `security_role_field_group` (MAX level), + override `ACTIVE` còn hạn tại `:companyId`, merge MAX trong Java (`AccessMerger`, thuần, test đơn vị). INTERNAL không có `department_id` ⇒ chỉ trả `UNPLACED` (bỏ cả role bổ sung — Q26). `scope_rank` đặt trong Java enum `DataScope`, SQL dùng `CASE`.
Kết quả: `EffectiveAccess(status, Map<appId, AppAccess(view, write?, delete?, print, export, Map<fieldGroup, Level>)>)`.

### Error codes
`PERMISSION_DENIED`, `COMPANY_INACTIVE`, `DEPARTMENT_DEPTH_EXCEEDED`, `DEPARTMENT_PARENT_INVALID`, `DEPARTMENT_CODE_DUPLICATED`, `DEPARTMENT_IN_USE`, `MEMBER_NOT_FOUND`, `MEMBER_LAST_ADMIN`, `ROLE_CODE_DUPLICATED`, `ROLE_SYSTEM_READONLY`, `ROLE_SYSTEM_NOT_ASSIGNABLE`, `ROLE_SCOPE_INVALID`, `ROLE_CATEGORY_MISMATCH`, `ROLE_SCOPE_ORDER_INVALID`, `ROLE_SCOPE_CATEGORY_INVALID`, `ROLE_FIELD_LEVEL_INVALID`, `ROLE_ESCALATION_DENIED`, `ROLE_IN_USE`, `ACCOUNT_ROLE_REASON_REQUIRED`, `OVERRIDE_REASON_REQUIRED`, `NOT_FOUND`.

## Data model

Quy ước / Convention (entity-base): bảng có id riêng → `PersistableEntity` (`id BIGINT IDENTITY`, `version`, `storage_state`, `created_by`, `created_by_account_id BIGINT`, `created_time`, `modified_*`) hoặc `CompanyEntity` (+ `company_id BIGINT NOT NULL`; service gán `company_id` của node được chọn, không lấy từ request). Ngoại lệ: bảng nối khoá ghép (`core_department_role`, `security_role_app`, `security_role_field_group`) và danh mục do code sinh (`security_app`, `security_field_group` — khoá chuỗi tự nhiên). Mọi `*_id` trỏ account / company / department / role là `BIGINT`.

```
core_department        CompanyEntity · company_id FK core_company, parent_department_id FK self NULL, parent_path,
                       code, name, manager_account_id BIGINT FK core_account NULL, status
                       UNIQUE (company_id, code); depth ≤ 3 + cha cùng company_id (service)
core_department_role   department_id FK, role_id FK          PK (department_id, role_id)
core_company_user      PersistableEntity · DROP core_account_company + tạo mới: account_id, company_id, status,
                       department_id FK NULL, is_default BOOLEAN DEFAULT false
                       UNIQUE (account_id, company_id); ≤ 1 is_default / account (partial unique); department cùng company_id (service)
security_app           id VARCHAR(100) PK, module, label, deprecated, sort_order
security_field_group   app_id FK, code, label, columns JSONB, deprecated     PK (app_id, code)
security_role          PersistableEntity (DROP + tạo lại, id BIGINT): code, name, description, role_type SYSTEM|CUSTOM,
                         company_id NULL, department_id NULL, source_role_id NULL, category INTERNAL|EXTERNAL, status
                       CHECK (role_type='SYSTEM') = (company_id IS NULL AND department_id IS NULL)
                       CHECK department_id IS NULL OR company_id IS NOT NULL
                       UNIQUE (COALESCE(company_id,0), COALESCE(department_id,0), code)
security_role_app      role_id, app_id, view_scope, is_write, write_scope, is_delete, delete_scope,
                       is_print, is_export                     PK (role_id, app_id)
                       CHECK is_write = (write_scope IS NOT NULL); CHECK is_delete = (delete_scope IS NOT NULL)
                       CHECK NOT is_delete OR is_write; thứ tự rank kiểm ở service (enum Java)
security_role_field_group  role_id, app_id, field_group_code, level HIDDEN|MASKED|READ|WRITE
                       PK (role_id, app_id, field_group_code)
security_account_role  PersistableEntity (DROP + tạo lại): account_id, company_id, role_id, include_children,
                       reason NULL, expires_at NULL   (assigned_by / assigned_at = created_by / created_time)
                       UNIQUE (account_id, company_id, role_id); FK (account_id, company_id) → core_company_user (account_id, company_id);
                       CHECK expires_at IS NULL OR reason IS NOT NULL
security_account_app_override  CompanyEntity · account_id, app_id, view_scope NULL, is_write, write_scope NULL,
                       is_delete, delete_scope NULL, is_print, is_export, field_groups JSONB,
                       reason NOT NULL, expires_at NULL, status ACTIVE|REVOKED
                       UNIQUE (company_id, account_id, app_id) WHERE status = 'ACTIVE'
DROP security_role_permission, security_permission, security_module
```
Migration (dev 2026-12-10: chưa có dữ liệu thật): 1 changeset **drop + tạo lại** `core_account_company` → `core_company_user`, `security_role`, `security_account_role`; không sửa changeset cũ. User INTERNAL hiện có thành "chưa phân vị trí" (platform admin bypass để bootstrap).

Công ty làm việc / working company (`CompanyResolver`, thay D7 của entity-base): header `X-Company-Id` → phải là `core_company_user` ACTIVE **và** company `ACTIVE`; không có header → dòng `is_default` (ACTIVE) → nếu không có thì dòng ACTIVE cũ nhất → không có thì `null`. Company INACTIVE (kể cả dòng mặc định) → 403 `COMPANY_INACTIVE`.

## Risks / Trade-offs

- [Scope chưa lọc bản ghi đến khi xong `rbac-data-scope`] → user thấy cả chi nhánh (`company_id` có sẵn); nếu cần, release cùng change 2.
- [Mọi INTERNAL hiện có thành "chưa phân vị trí" sau migrate] → platform admin tạo phòng ban + gán trước khi bật; RPC hiện có chưa gắn `app` nên vẫn chạy.
- [Evict toàn bộ cache] → ít account, TTL 5'; chấp nhận.
- [Thay `core_account_company` ảnh hưởng code đọc bảng cũ (`CompanyResolver`, `AccountResolver`, `PermissionRepository`)] → grep + sửa trong cùng nhánh; test `CompanyResolverTest`, `AccountResolverTest`.
- [Nhánh] → `ai/rbac` tách từ `ai/entity-base` (đã có `company-hierarchy`, page-context, sql-query-params, id BIGINT); chuỗi nhánh chưa push → merge theo thứ tự.

## Assumptions

- A1 Platform admin = Keycloak realm role `tms-platform-admin`.
- A2 App quản trị phân quyền: `core.department`, `core.member`, `core.role`, `core.override` (khai báo trong `CoreApps`).
- A3 INTERNAL "chưa phân vị trí" bỏ qua cả role bổ sung (Q26: phải có phòng ban mới có quyền).
- A4 ⚑ Q26 — EXTERNAL không phòng ban, role qua `security_account_role`; review lại khi làm cổng đối tác.
- A5 ~~`include_children` mặc định `false`~~ — **bỏ 2026-12-15** (rbac-company-local-access: role cá nhân chỉ hiệu lực ở công ty được gán); override `expires_at` mặc định +30 ngày trên UI.
- A6 (2026-12-10) Base class mức 3 tên **`OwnEntity`** (theo cách dev gọi 2026-12-10; design cũ gọi `OwnedEntity`) = `CompanyEntity` + `department_id` — thuộc change `rbac-data-scope`, không làm ở đây.
- A7 (2026-12-10) `security_role` là `PersistableEntity` dù có `company_id` NULL được (role SYSTEM) — không dùng `CompanyEntity` vì cột này NOT NULL.

## Open Questions

(none blocking — Q26 flagged for later review)
