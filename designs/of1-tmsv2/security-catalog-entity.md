# security-catalog-entity — bảng danh mục / gán quyền theo `PersistableEntity`

> Brainstorm: `brainstorms/of1-tmsv2/rbac.md` (TODO dev 2026-12-14). Nhánh `ai/security-catalog-entity` (từ `ai/rbac-access-hardening`).
> Quy tắc dev (2026-12-10): `PersistableEntity` cho toàn hệ thống · `CompanyEntity` cho dữ liệu theo công ty · `OwnEntity` (TODO) theo cá nhân.

## 1. Rà soát / Audit (schema `tms`, DB local 2026-12-14)

| Bảng | Hiện trạng | Đánh giá | Hướng |
|---|---|---|---|
| `security_app` | PK `id VARCHAR` (= mã `core.role`), không version / audit | **sai quy tắc** | `PersistableEntity` + `code` unique |
| `security_field_group` | PK ghép `(app_id, code)`, không audit | **sai** | `PersistableEntity`, unique `(app_id, code)` |
| `security_role_app` | PK ghép `(role_id, app_id)`, có thuộc tính (scope, cờ) | **sai** — là bản ghi quyền, không phải bảng nối thuần | `PersistableEntity`, unique `(role_id, app_id)` |
| `security_role_field_group` | PK ghép `(role_id, app_id, field_group_code)`, có `level` | **sai** | `PersistableEntity`, `field_group_id` FK, unique `(role_id, field_group_id)` |
| `core_department_role` | PK ghép `(department_id, role_id)` | **sai** — gán quyền cần audit (ai gán, khi nào) | `PersistableEntity`, unique `(department_id, role_id)` |
| `security_account_app_override.app_id` | `VARCHAR` tham chiếu `security_app.id` | theo bảng app | `BIGINT` FK |
| `core_partner_code_seq` | PK `company_id`, bộ đếm | bảng đếm số thứ tự — ngoại lệ hợp lý; **thuộc nhánh `ai/partner` (phiên khác)** | chỉ báo dev, không sửa ở đây |
| `ui_grid_favorite` | `PersistableEntity`, chưa có `company_id` / owner | thuộc TODO `OwnEntity` | không sửa ở đây |
| Còn lại (`core_*`, `security_role`, `security_account_role`, `tms_fleet_*`, partner…) | `id BIGINT` + version + audit (+ `company_id` khi theo công ty) | đúng | — |

EN: five RBAC tables break the rule (string / composite keys, no audit); the partner sequence table is a legitimate exception owned by another branch; `ui_grid_favorite` belongs to the OwnEntity TODO.

## 2. Nghiên cứu / Research

| Hệ thống | Cách làm | Ghi chú |
|---|---|---|
| **Odoo** `ir.model` / `ir.model.access` | `ir.model`: id số + tên model unique; `ir.model.access`: bản ghi đầy đủ (id, `model_id` → `ir.model`, `group_id` → `res.groups`, `perm_read/write/create/unlink`) | quyền trên 1 model × 1 nhóm là **một bản ghi có id**, không phải bảng nối thuần |
| **Azure RBAC** role assignment | tài nguyên có id; `principalId`, `roleDefinitionId`, scope; `createdOn` / `createdBy` do server ghi | **gán quyền có audit** ai / khi nào |
| **Keycloak** client | `id` UUID + `clientId` unique (mã người đọc) | id thay thế + mã tự nhiên unique |

Nguồn / Sources:
- Odoo security (ACL `ir.model.access`): https://www.odoo.com/documentation/16.0/developer/reference/backend/security.html · field definitions: https://odoo-development.readthedocs.io/en/latest/odoo/models/ir.model.access.html (third-party)
- Azure role assignments REST (createdOn / createdBy server-populated): https://learn.microsoft.com/rest/api/authorization/role-assignments/create · https://learn.microsoft.com/en-us/javascript/api/@azure/arm-authorization/roleassignment
- Keycloak client `id` + `clientId`: `unverified` (theo hiểu biết, chưa trích doc trong phiên này)

**Chọn / Chosen:** id thay thế `BIGINT` + mã tự nhiên unique (như Odoo / Keycloak); bản ghi quyền và gán quyền là entity có audit (như Odoo ACL, Azure assignment). Khoá ngoại theo `id` số; **API giữ mã chuỗi** (`appId = "core.role"`) nên frontend và `@RpcMethod(app = "core.role")` không đổi.
**Loại / Rejected:** giữ khoá chuỗi làm ngoại lệ (lệch quy tắc, không audit); FK theo `code` (bảng tham chiếu phải lặp chuỗi, đổi mã khó).

## 3. Mô hình / Model

```
security_app               PersistableEntity · code UNIQUE, module, label, sort_order, visibility, deprecated
security_field_group       PersistableEntity · app_id → security_app, code, label, columns JSONB, deprecated · UNIQUE (app_id, code)
security_role_app          PersistableEntity · role_id → security_role (cascade), app_id → security_app, scopes / cờ · UNIQUE (role_id, app_id)
security_role_field_group  PersistableEntity · role_id → security_role (cascade), field_group_id → security_field_group, level · UNIQUE (role_id, field_group_id)
core_department_role       PersistableEntity · department_id → core_department (cascade), role_id → security_role · UNIQUE (department_id, role_id)
security_account_app_override.app_id  BIGINT → security_app
```
Migration (`20261214100000-security-catalog-entity.sql`): chép dữ liệu cũ ra bảng tạm, drop, tạo lại, nạp lại (map mã → id) — **giữ** role / quyền dev đã tạo khi test.

## 4. Quyết định / Decisions
- **E1** JPA entity cho 5 bảng (`SecurityApp`, `SecurityFieldGroup`, `SecurityRoleApp`, `SecurityRoleFieldGroup`, `CoreDepartmentRole`) — Hibernate `validate` kiểm mapping; ghi qua repository ở chỗ có người thao tác (gán role phòng ban, lưu quyền role) để `AuditEntityListener` ghi người sửa.
- **E2** Đọc tập hợp (loader, search, sync hàng loạt) vẫn bằng SQL, join theo id số, trả mã chuỗi ra ngoài.
- **E3** Sync khởi động: upsert theo `code`; ghi `created_by / modified_by = 'system'`.
- **E4** `core_partner_code_seq`, `ui_grid_favorite`: ngoài phạm vi (báo dev).

## 5. Work breakdown (quy tắc task lớn)
Chạm DB + backend (≥ 2 tầng) ⇒ áp quy tắc. Các phần cùng sửa `AppCatalogSync` / `AccessLoader` / service ⇒ **1 đợt, 1 WP**:

| WP | Nội dung | File sở hữu | Phụ thuộc |
|---|---|---|---|
| WP0 | migration + entity + repository + sync + loader + service + SQL + fixture test | `module/core/**/security/**`, `entity/CoreDepartmentRole`, changeset mới, `RbacFixture`, test liên quan | — |
| Review | agent độc lập review + chạy test | — | WP0 |

Số agent: 1 (WP0, chính phiên này, worktree `<scratchpad>/wt/security-catalog-entity`) + 1 review. Rủi ro: DB local dùng chung giữa các nhánh (migration chạy là đổi schema cho mọi nhánh cũ hơn); nhánh `ai/partner` (phiên khác) cũng có changeset.
