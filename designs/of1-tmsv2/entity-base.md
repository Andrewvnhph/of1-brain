# entity-base — 3 mức entity: PersistableEntity / CompanyEntity / OwnEntity

> Brainstorm: `brainstorms/of1-tmsv2/sql-query-params.md` (TODO dev 2026-12-10). Branch `ai/entity-base` (từ `ai/sql-query-params`).
> Dữ liệu hiện tại là dữ liệu thử → được drop và tạo lại (dev 2026-12-10).

## 1. Quy tắc / Rule

| Mức / Level | Base class | Dùng cho / For | Cột / Columns |
|---|---|---|---|
| 1 | `PersistableEntity` | dữ liệu toàn hệ thống (danh mục chung, công ty, tài khoản) | `id BIGINT IDENTITY`, `version`, `storage_state`, `created_by`, `created_by_account_id BIGINT`, `created_time`, `modified_by`, `modified_time` |
| 2 | `CompanyEntity extends PersistableEntity` | dữ liệu thuộc 1 công ty / chi nhánh (đội xe, đối tác…) | + `company_id BIGINT NOT NULL` → `core_company(id)`, tự điền từ `ClientContext.companyId` |
| 3 | `OwnEntity extends CompanyEntity` | dữ liệu theo cá nhân / phòng ban | + `department_id` — **chưa làm** (TODO RBAC) |

EN: level 1 = system-wide, level 2 = company-scoped (auto-filled `company_id`), level 3 = owner/department (later, with RBAC).

## 2. Kiểm tra hiện trạng / Audit (trước khi sửa)

| Entity | Trước | Sau |
|---|---|---|
| Country, Province, Ward, Location, Unit, UnitGroup, UIGridFavorite | `PersistableEntity` | giữ (UIGridFavorite → `OwnEntity` khi có) |
| `CoreCompany` | không base, `id VARCHAR(36)` UUID, `created_at` | **`PersistableEntity`**, `id BIGINT` |
| `CoreAccount` | không base, `id VARCHAR(36)` UUID, `created_at/updated_at` | **`PersistableEntity`**, `id BIGINT` |
| `CoreUnitAlias` | không base, chỉ `id` | **`PersistableEntity`** (thêm cột audit) |
| `Vehicle`, `Transporter`, `GPSConfig` | `PersistableEntity`, không có `company_id` | **`CompanyEntity`**; unique theo công ty |
| `CoreAccountCompany`, `security_account_role` | bảng nối, khoá ghép `VARCHAR(36)` | giữ bảng nối, cột id → `BIGINT` (RBAC v4.1 sẽ đổi thành `core_company_user`) |
| `security_module/permission/role` | danh mục seed, khoá chuỗi | giữ (RBAC thiết kế lại) |

## 3. Quyết định / Decisions

- **D1 — id Long cho Company/Account.** `PersistableEntity` giữ `Long id IDENTITY`; Company/Account đổi sang `BIGINT`.
  Mọi tham chiếu đổi theo: `parent_id`, `root_id`, `parent_path` (`/1/5/`), `core_account_company.*`, `security_account_role.*`,
  `created_by_account_id` (mọi bảng), `CompanyEntity.companyId`, `ClientContext.accountId/companyId`, header `X-Company-Id` (parse Long).
- **D2 — Migration = 1 changeset mới drop + tạo lại** (`20261210100000-entity-base.sql`), không sửa changeset cũ
  (không lệch checksum ở máy dev khác). Bảng fleet bị `TRUNCATE` trước khi thêm `company_id NOT NULL` (dữ liệu thử).
- **D3 — Company tạo mới:** id IDENTITY chỉ có sau INSERT → `create()` lưu với `root_id`/`parent_path` tạm, flush lấy id, rồi gán
  `root_id`/`parent_path` thật (cùng transaction).
- **D4 — `CoreCompany.status` (ACTIVE/INACTIVE nghiệp vụ) giữ song song `storage_state` (ACTIVE/ARCHIVED lưu trữ).**
- **D5 — Fleet theo công ty:** search lọc `company_id = :companyId` (từ `ClientContext`); unique `(company_id, license_plate)`,
  `(company_id, identification_no)`, `(company_id, phone_number)`. Phân quyền theo scope (get/update ngoài công ty) để RBAC.
- **D6 — Account do Keycloak cấp:** `AccountResolver` tạo account bằng IDENTITY (bỏ UUID tự sinh); khoá tra cứu vẫn là `keycloak_sub`.
- **D7 — Công ty làm việc mặc định (assumption):** frontend chưa gửi `X-Company-Id` → `CompanyResolver` lấy link ACTIVE cũ nhất trong
  `core_account_company`; không có link → `companyId = null` → API dữ liệu theo công ty trả `COMPANY_REQUIRED`.
  Header không phải số → 403. Khi có bộ chọn công ty trên UI (RBAC) thì gửi header.
  EN: no header ⇒ oldest active membership; no membership ⇒ company-scoped RPCs fail with `COMPANY_REQUIRED`.
  → Tạm thời: change `rbac` thay bằng dòng `is_default` của `core_company_user` + chặn company INACTIVE (openspec rbac, 2026-12-10).
- **D8 — `version = 0L` mặc định:** Spring Data coi entity có version khác null là "đã tồn tại" → `save()` gọi `merge()` và trả **bản sao**.
  Luôn dùng giá trị trả về của `save`/`saveAndFlush` để lấy id. EN: always use the instance returned by `save`.
- **D9 — Fleet đọc/sửa/xoá theo công ty:** `load`, `saveAll`, `deleteAll`, `addVehicles`, `findVehicleLocations` chỉ thấy bản ghi của công ty hiện tại
  (`findByIdAndCompanyId`, `findByIdInAndCompanyId`); bản ghi công ty khác ⇒ `NOT_FOUND` / bỏ qua.

## 4. File / Module

- `module/core/.../db/changelog/changes/20261210100000-entity-base.sql` (mới)
- entity: `PersistableEntity` (`createdByAccountId: Long`), `CompanyEntity` (`companyId: Long`), `CoreCompany`, `CoreAccount`,
  `CoreAccountCompany(Id)`, `CoreUnitAlias`, `Vehicle`, `Transporter`, `GPSConfig`
- repo: `CoreCompanyRepository`, `CoreAccountRepository` (`<…, Long>`), `CoreAccountCompanyRepository`, `PermissionRepository`
- security: `ClientContext`, `ClientContextFilter`, `AccountResolver`, `CompanyResolver`, `PermissionLoader`, `AuditEntityListener`, `CacheConfig`
- service: `CoreCompanyService` (id Long, D3), `CoreAccountService`, `UIGridFavoriteService`, fleet services + Groovy SQL (D5)
- webui: `companyForm` (`id/parentId: number`), account types, tests

## 5. Kế hoạch / Task plan (TDD)

1. Test đỏ: `CoreCompanyServiceIT` (id Long, path `/id/`), `AccountResolverTest`, `ClientContextFilterTest`, fleet IT (company_id tự điền + lọc).
2. Changeset mới; drop schema local, chạy lại Liquibase qua test.
3. Đổi entity / repo / security / service → xanh.
4. Fleet → `CompanyEntity` + SQL lọc company.
5. Frontend kiểu id number; vitest + tsc + build.
6. Nhập lại dữ liệu BEETRAN.
