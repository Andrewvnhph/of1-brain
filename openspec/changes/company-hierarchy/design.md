## Context

Research + so sánh vendor: `designs/of1-tms/research-company-hierarchy.md`.
Target: `/c/OF1/forgejo/of1-tms-platform/of1-tms/` (of1-tmsv2), `module/core`.

Hiện trạng (đã đọc code):
- `tms.core_company` (`20261119093432-core-tables.yaml` + `20261119135340-core-company-keycloak-org.yaml`): `id VARCHAR(36)` PK (UUID), `code` unique, `name`, `status` (`ACTIVE` default), `created_at`, `keycloak_org_id` unique.
- `entity/CoreCompany` (`@Data`, không extends `PersistableEntity`), `CoreCompanyRepository.findByKeycloakOrgId`.
- `CompanyResolver`: partner → company theo `keycloak_org_id`; internal → header `X-Company-Id` + check `core_account_company`.
- `CompanyEntity.company_id` là String, gán bởi `AuditEntityListener` từ `ClientContext`.
- Pattern service: `CoreUnitService` / `CoreLocationService` — `@Service("Core…Service")`, `@RpcMethod(access = INTERNAL)`, `@Transactional`, `RpcException(code, msg)`, Groovy SQL qua `SqlQueryManager`.

## Goals / Non-Goals

**Goals:** mã phân cấp `parentCode-localCode`; UI Cài đặt › Công ty; cây `ORGANIZATION → COMPANY → BRANCH` trên chính `core_company`; ma trận cha–con; `root_id` / `parent_path` / `full_name` tự tính; move subtree; MST VN + MST chi nhánh; RPC đọc/ghi cho internal admin; migrate không breaking.

**Non-Goals:** quyền xem dữ liệu theo cây (user ở Company thấy data Branch) — `CompanyResolver` vẫn resolve đúng 1 node; mapping Keycloak org của partner theo loại node (dev 2026-12-07: chưa cần); đồng bộ cây sang Keycloak; sửa `of1-platform` `Company` (read-only, đã có `parent_id`/`parent_path_id`).

## Decisions

1. **Target tmsv2 `core_company`, không phải `of1-platform`.** Platform read-only với AI và đã có cây; tmsv2 là repo writable đang tự quản lý company (partner-master, unit-catalog cùng target).
   EN: platform is read-only and already has a tree; tmsv2 owns its company table.
2. **1 bảng + `type` (VARCHAR + CHECK), không tách 3 bảng.** Giữ mọi node là `company_id` hợp lệ → data TMS gắn ở cấp chi nhánh mà không đổi schema nghiệp vụ. Tách bảng kiểu SAP bị loại (phải refactor `company_id` toàn hệ thống).
3. **`COMPANY` được phép không có cha.** Cần cho backfill dữ liệu cũ và cho khách hàng 1 pháp nhân đơn lẻ; `ORGANIZATION` chỉ dùng khi thật sự có tập đoàn.
   EN: standalone companies are allowed so existing rows stay valid.
4. **Materialized path `/A/B/C/` (có `/` hai đầu) + `root_id` denormalized.** `LIKE '/A/B/%'` lấy cây con không bị nhầm prefix id; `root_id` index cho filter theo tổ chức. Không dùng recursive CTE cho đọc (giữ cho validate cycle là đủ). Cột `parent_path TEXT`.
5. **Không thêm `@ManyToOne parent` / `@OneToMany children` trên entity.** Chỉ `parentId` String (giống quyết định partner-master); service tự load cha và cập nhật con cháu bằng query `findByParentPathStartingWith`. Tránh lazy-load cây.
6. **Validate ở service, kèm DB guard tối thiểu:** CHECK `type IN (...)`, CHECK `type <> 'ORGANIZATION' OR parent_id IS NULL`, CHECK `type <> 'BRANCH' OR parent_id IS NOT NULL`, FK `parent_id → core_company(id)` (no cascade), partial unique `tax_code WHERE tax_code IS NOT NULL`. Ràng buộc theo type của cha (cần join) chỉ ở service.
7. **Move + rename trong 1 transaction, khoá cây con** (ma trận 3 tầng làm vòng lặp không thể xảy ra — không cần check cycle riêng) bằng `SELECT … FOR UPDATE` trên các row `parent_path LIKE '<old>%'` trước khi rewrite path; tránh 2 move song song làm hỏng path.
8. **MST chi nhánh** chỉ kiểm khi cha có MST (cho phép nhập dữ liệu dần). Không bắt buộc branch phải có MST.
10. **Mã phân cấp (dev 2026-12-07): `code` = `<code cha>-<local_code>`, unique toàn hệ thống.** Lưu cả `local_code` (user nhập) và `code` (tính sẵn, denormalized) để search/hiển thị không cần ghép chuỗi. `local_code` cấm `-` để `-` luôn là dấu phân tầng. Đổi cha / đổi `local_code` → rewrite `code` cả cây con cùng lúc với `parent_path` (chung bước khoá #7); va chạm → rollback toàn bộ. Hệ quả: `code` **không ổn định** → FK/tham chiếu luôn dùng `id`. Dữ liệu cũ: `local_code = code`, chỉ validate format khi tạo mới / đổi `local_code`.
    EN: the full code is derived and may change on move/rename, so references must use `id`.
12. **Địa chỉ + liên hệ ngay trên `core_company` (dev 2026-12-07)**, cùng tên cột với header `core_partner` (`address`, `country_id`/`province_id`/`ward_id`, `phone`, `email`, `website`). Không dùng `core_location` vì đây là địa chỉ pháp lý 1-1 của node, không phải điểm lấy/trả hàng. Chỉ 1 email chung; danh sách người liên hệ (nếu cần) để change sau.
    EN: one registered address + general contact per node, same column names as `core_partner`; no contact list in this change.
11. **UI tmsv2 theo pattern `settings/unit`, editor theo loại (dev 2026-12-07):** `CompanyPage` (cây tất cả node, `DbEntityList` + `TreeDisplayModelPlugin.getParentId` như `demo/ShipmentTreeList`; toolbar chỉ + Tổ chức / + Công ty) → click row mở `CompanyEditor` popup, chọn body theo `type`:
    - `OrganizationEditor`: form chung + `CompanyChildTree` (công ty con + chi nhánh, nguồn `search({rootId})`); + Công ty → `CompanyEditor` (parent cố định); + Chi nhánh **enable khi row đang chọn là COMPANY có `id`** → `BranchEditor` (parent = row đó).
    - `CompanyEditor`: form chung + `BranchList` (`search({parentId, type: BRANCH})`); chỉ + Chi nhánh.
    - `BranchEditor`: chỉ form chung.
    - Node chưa có `id` → khoá phần con + nút tạo, hint "Lưu … trước". Editor con lưu xong → callback reload list của editor cha.
    Logic enable/disable gom vào hàm thuần `companyEditorRules.ts` để test vitest không cần render. Không `BBRefCompany` mới, không Move dialog.
9. **Error codes** theo convention `RpcException`: `COMPANY_TYPE_INVALID`, `COMPANY_TYPE_IMMUTABLE`, `COMPANY_CODE_INVALID`, `COMPANY_CODE_DUPLICATED`, `COMPANY_PARENT_INVALID`, `COMPANY_PARENT_INACTIVE`, `COMPANY_HAS_ACTIVE_CHILDREN`, `COMPANY_TAX_CODE_INVALID`, `COMPANY_TAX_CODE_DUPLICATED`, `COMPANY_EMAIL_INVALID`, `COMPANY_GEO_INVALID`, `NOT_FOUND`.

## Data model — `tms.core_company` (đầy đủ sau change / full table after change)

| Column | Type | Null | Default | Constraint / Index | Trạng thái | Note |
|---|---|---|---|---|---|---|
| `id` | VARCHAR(36) | NOT NULL | — | PK | có sẵn | UUID |
| `code` | VARCHAR(50) → **VARCHAR(255)** | NOT NULL | — | UNIQUE | **sửa** | tính `<code cha>-<local_code>`; root = `local_code` |
| `local_code` | VARCHAR(50) | NOT NULL | — | — | **mới** | user nhập (mới ≤ 20 ký tự, `[A-Z0-9_]`); backfill = `code` cũ |
| `name` | VARCHAR(255) | NOT NULL | — | — | có sẵn | |
| `full_name` | VARCHAR(1024) | NULL | — | — | **mới** | `BEE / Bee HPH / CN Hà Nội` |
| `type` | VARCHAR(20) | NOT NULL | `'COMPANY'` | CHECK in (`ORGANIZATION`,`COMPANY`,`BRANCH`) | **mới** | |
| `parent_id` | VARCHAR(36) | NULL | — | FK → `core_company(id)` (no cascade), idx | **mới** | CHECK: ORGANIZATION ⇒ NULL, BRANCH ⇒ NOT NULL |
| `root_id` | VARCHAR(36) | NOT NULL | — | idx | **mới** | = `id` khi không có cha |
| `parent_path` | TEXT | NOT NULL | — | idx `text_pattern_ops` | **mới** | `/A/B/C/` (gồm chính nó) |
| `tax_code` | VARCHAR(20) | NULL | — | UNIQUE WHERE `tax_code IS NOT NULL` | **mới** | `0101234567` / `0101234567-001` |
| `address` | VARCHAR(500) | NULL | — | — | **mới** | địa chỉ đăng ký kinh doanh (text) |
| `country_id` | BIGINT | NULL | — | FK → `core_country(id)` | **mới** | |
| `province_id` | BIGINT | NULL | — | FK → `core_province(id)`, idx | **mới** | lọc theo tỉnh |
| `ward_id` | BIGINT | NULL | — | FK → `core_ward(id)` | **mới** | |
| `phone` | VARCHAR(50) | NULL | — | — | **mới** | |
| `email` | VARCHAR(255) | NULL | — | — | **mới** | 1 email chung; trim + lower-case |
| `website` | VARCHAR(255) | NULL | — | — | **mới** | |
| `keycloak_org_id` | VARCHAR(36) | NULL | — | UNIQUE, idx | có sẵn | partner org mapping, không đổi |
| `status` | VARCHAR(20) | NOT NULL | `'ACTIVE'` | — | có sẵn | `ACTIVE` / `INACTIVE` |
| `created_at` | TIMESTAMPTZ | NOT NULL | `NOW()` | — | có sẵn | |

Ví dụ dữ liệu / Sample rows:

| id | code | local_code | type | parent_id | root_id | parent_path | tax_code |
|---|---|---|---|---|---|---|---|
| `A` | `BEE` | `BEE` | ORGANIZATION | — | `A` | `/A/` | — |
| `B` | `BEE-HPH` | `HPH` | COMPANY | `A` | `A` | `/A/B/` | `0201234567` |
| `C` | `BEE-HPH-HN` | `HN` | BRANCH | `B` | `A` | `/A/B/C/` | `0201234567-001` |

Changeset: widen `code` → add nullable → backfill (`local_code = code`, `type = 'COMPANY'`, `root_id = id`, `parent_path = '/'||id||'/'`, `full_name = name`) → set NOT NULL → constraints/indexes.

## Risks / Trade-offs

- [`code` đổi khi move / đổi `local_code` → báo cáo/export cũ đã ghi code cũ sẽ lệch] → chấp nhận; tham chiếu bằng `id`.
- [Cây sâu làm `code` dài] → VARCHAR(255) + `local_code` ≤ 20 ký tự.
- [Không có tree visibility → user công ty mẹ phải được gán từng chi nhánh trong `core_account_company`] → chấp nhận, ghi Open question cho change sau.
- [`full_name` denormalized có thể lệch nếu sửa tay DB] → chỉ service ghi; có thể thêm job recompute sau.
- [Move cây lớn khoá nhiều row] → số node/tổ chức nhỏ (chục–trăm), chấp nhận.

## Assumptions

- A1 (Q1): target = of1-tmsv2 `core_company`.
- A2 (Q2): quyền xem dữ liệu theo cây **ngoài phạm vi**.
- ~~A3: `COMPANY` lồng `COMPANY`~~ → dev 2026-12-07 (editor Công ty chỉ tạo Chi nhánh): **tối đa 3 tầng**, `COMPANY` chỉ dưới `ORGANIZATION` hoặc độc lập.
- A6: `independent_accounting` **bỏ** (dev 2026-12-07 đồng ý) — thêm lại khi làm hóa đơn/công nợ theo pháp nhân.
- A7: `type` cố định sau khi tạo (`COMPANY_TYPE_IMMUTABLE`) — mỗi loại có editor riêng.
- A8: UI **không có Move** (Chi nhánh chỉ sửa thông tin); RPC `move` vẫn giữ ở BE cho admin/sau này.
- ~~A4: không UI~~ → dev 2026-12-07: **có UI** trong change này.
- A5: `local_code` chỉ `[A-Z0-9_]`, tối đa 20 ký tự, tự upper-case.

## Open Questions

(none — dev trả lời 2026-12-07: có UI; code dạng `parentCode-code`; Keycloak partner mapping chưa cần.)
