# Design — RBAC đa công ty cho of1-tmsv2 / Multi-company RBAC for of1-tmsv2

> Brainstorm: `brainstorms/of1-tmsv2/rbac.md` · Liên quan / Related: `brainstorms/of1-tmsv2/company.md`, `openspec/changes/company-hierarchy/`
> Target: `/c/OF1/forgejo/of1-tms-platform/of1-tms/` (`module/core` + `webui/tms`)
> Ngày / Date: 2026-12-07

## 1. Hiện trạng / Current state (đã đọc code / read from code)

| Thành phần | Có gì | Thiếu gì |
|---|---|---|
| `core_account` | 1 account / 1 `keycloak_sub` (identity toàn cục) | — |
| `core_account_company` | membership `account × company`, `status` | chưa biết company cha/con |
| `security_module` / `security_permission` | catalog seed bằng Liquibase (`vehicle:view`, `planning:approve`, …) | không gắn với code → dễ lệch; không có cờ "company được dùng" |
| `security_role` | `id`, `name`, `description` | không phân biệt role hệ thống / role riêng công ty; chưa có seed |
| `security_role_permission` | role × permission | — |
| `security_account_role` | account × role × company (PK 3 cột) | không kế thừa xuống cây company |
| `PermissionLoader` | load `Set<String>` theo (account, company), cache 5' | không evict khi đổi role |
| `RpcDispatcher` | chỉ check `AccessLevel.INTERNAL` | **chưa check permission** — `ClientContext.hasPermission` chưa ai gọi |

Tham chiếu of1-platform (read-only): `AppFeature` (module + name + `requiredCapability`), `Capability` (None/Read/Write/Moderator/Admin), `DataScope` (Owner/Group/Company/All), `UserAppFeatureTemplate` (company × roleType × feature → capability + dataScope).
EN: tmsv2 already has the right tables (identity, membership, permission, role, account-role-company) but roles are not split into system vs company, the catalog is hand-seeded, assignments ignore the company tree, and no RPC actually checks a permission.

## 2. Nghiên cứu / Research — các hệ thống trên thế giới / how other systems do it

| Hệ thống | Account ↔ nhiều company | Định nghĩa quyền | Role có sẵn vs role tuỳ biến | Phạm vi gán / kế thừa |
|---|---|---|---|---|
| **GitHub** | 1 user, membership theo org | permission cố định theo sản phẩm | role chuẩn (Read…Admin) + custom repo role = *base role + thêm quyền* | org → repo |
| **Auth0 / Keycloak 26 Organizations / WorkOS / Zitadel** | user toàn cục, membership theo org | role/permission định nghĩa 1 lần ở tenant | role chung, **gán theo từng membership** | role chỉ hiệu lực trong org đó |
| **AWS IAM** | 1 identity, assume role sang account khác | catalog action toàn cục `service:Action` | AWS-managed (read-only) vs customer-managed (copy rồi sửa) | permission boundary chống leo thang quyền |
| **Azure RBAC** | 1 principal, gán trên nhiều scope | catalog action do sản phẩm khai báo | built-in (read-only) + custom role có `assignableScopes` | **assignment = principal × role × scope, kế thừa xuống** (mgmt group → subscription → RG) |
| **Google Cloud IAM** | 1 principal, binding ở org/folder/project | catalog `service.resource.verb`; 1 số quyền *không dùng được trong custom role* | predefined + custom role tạo ở org hoặc project | kế thừa theo cây resource |
| **Salesforce** | 1 user / org (multi-org = nhiều user) | object/field permission | standard profile **không sửa được → clone**; permission set cộng thêm | role hierarchy cho *visibility* dữ liệu |
| **MS Dynamics 365 / Dataverse** | user thuộc 1 Business Unit, role theo BU | privilege × **access level** (User / BU / Parent:Child BU / Org) | role hệ thống copy được | role tự có ở BU con |
| **Odoo 17** | `company_ids` (được phép) + `company_id` (đang chọn) | groups toàn cục | không có role theo công ty (hạn chế) | record rule multi-company |
| **NetSuite** | user có nhiều role, role giới hạn subsidiary | permission × level (View/Create/Edit/Full) | standard role → "Customize" tạo bản copy | subsidiary restriction |
| **Zanzibar / OpenFGA (ReBAC)** | quan hệ đồ thị | tuple `object#relation@user` | — | mạnh nhưng quá nặng cho TMS hiện tại |

**Kết luận chung / Common patterns adopted:**
1. **1 identity toàn cục + membership theo company** (mọi hệ thống). Không tạo account riêng mỗi company.
   EN: one global identity, many company memberships.
2. **Catalog permission do sản phẩm (code) khai báo**, toàn cục, không cho công ty tự tạo permission (Azure, GCP, Dataverse).
   EN: the product owns the permission catalog; tenants never invent permissions.
3. **Role hệ thống read-only; muốn tuỳ biến thì nhân bản (clone)** thành role riêng của công ty (Salesforce, NetSuite, AWS, Azure, GCP).
   EN: built-in roles are read-only; customising means cloning into a company role.
4. **Gán role theo scope = node company, có thể kế thừa xuống cây con** (Azure, GCP, Dataverse) — khớp cây `ORGANIZATION → COMPANY → BRANCH`.
   EN: assignments are scoped to a company node and may inherit down the tree.
5. **Chống leo thang quyền**: admin công ty không gán được quyền mà chính họ không có (AWS boundary, GitHub).
   EN: anti-escalation — you can't grant what you don't hold.
6. **Phạm vi dữ liệu (data scope) là trục riêng**, không trộn vào tên permission (Dataverse access level, of1-platform `DataScope`) → để phase 2.
   EN: data scope is a separate axis; deferred to phase 2.

## 3. Mô hình đề xuất / Proposed model

```
Keycloak user ──1:1── core_account ──< core_account_company >── core_company (cây / tree)
                                │                                   │
                                └──< security_account_role >────────┘  (account × role × company, include_children)
                                              │
                                        security_role  (company_id NULL = SYSTEM, ≠ NULL = CUSTOM của node đó)
                                              │
                                   security_role_permission
                                              │
                                     security_permission  ← sync từ code lúc khởi động / synced from code at startup
```

### 3.0 Ba loại phân quyền / Three kinds of permission (dev 2026-12-08)

| # | Loại / Kind | Trả lời câu hỏi | `kind` trong catalog | Ví dụ id | Trạng thái |
|---|---|---|---|---|---|
| 1 | **Màn hình + chức năng** / screen + function | thấy màn nào, bấm được nút / gọi RPC nào | `SCREEN`, `ACTION` | `tms.vehicle:screen`, `vehicle:edit`, `planning:approve` | đang phân tích → change `rbac` |
| 2 | **Theo bảng — cột** / table columns | trong 1 bảng được **xem** cột nào | `FIELD` | `invoice.cost:view` | chưa phân tích → phân tích sơ bộ ở 3.7, change riêng `rbac-field` |
| 3 | ❓ (dev chưa nêu) — giả định: **theo dòng dữ liệu** / row data scope | được thấy bản ghi nào (của mình / công ty / cả cây) | `data_scope` trên role-permission | `planning:view @ COMPANY` | phase 2 (3.6) |

- Cả 3 loại **dùng chung** catalog, role, gán role, merge (union — 3.3b). Chỉ khác `kind` và chỗ thực thi.
  EN: all three share the catalog, roles, assignment and the union merge; they differ only in `kind` and where they are enforced.
- **Loại 1 — màn hình:** mỗi màn (`AppConfig` / `AppChild` trong `webui/ui/src/app/AppRegistry.ts`) khai báo `permission?: string` (kind `SCREEN`). Sidebar / AppTile / breadcrumb ẩn màn không có quyền; mở thẳng URL → trang "Không có quyền". Màn không khai báo → mọi user thấy (như hiện nay).
- **Loại 1 — chức năng:** `ACTION` = nút / RPC (`@RpcMethod(permission)`); FE ẩn/khoá nút, BE chặn `PERMISSION_DENIED`.
- Ma trận trong `RoleEditor` nhóm theo **Module → Màn hình → chức năng**: dòng màn hình có checkbox "Truy cập", các cột là chức năng của màn đó; bỏ tích "Truy cập" → bỏ hết chức năng của màn.
  EN: the role editor groups by module → screen → functions; unticking screen access clears its functions.

### 3.1 Permission catalog "detect" từ code / code-detected catalog
- Mỗi module khai báo permission bằng enum implement `PermissionDefinition` (`id`, `moduleId`, `label`, `assignable`, `audience`). Ví dụ `CorePermissions.SECURITY_ROLE_MANAGE("security.role:manage")`, `TmsVehiclePermissions.VEHICLE_EDIT("vehicle:edit")`.
- `@RpcMethod(permission = "vehicle:edit")` — RPC khai báo quyền cần có.
- `PermissionCatalogSync` (ApplicationReadyEvent): upsert `security_module` + `security_permission` từ mọi bean `PermissionDefinition`; id có trong DB nhưng không còn trong code → `deprecated = true` (không xoá, giữ link role); **fail khởi động** nếu có `@RpcMethod.permission` không nằm trong catalog.
- `assignable = false` → quyền chỉ dành cho platform (vd `platform.company:create`), không được đưa vào role tuỳ biến của công ty (giống GCP "not supported in custom roles").
EN: permissions are declared in code, synced to the DB at startup, unknown ids referenced by RPCs fail fast, removed ids are soft-deprecated, and `assignable=false` keeps platform-only permissions out of company roles.

Format id giữ nguyên hiện tại `<resource>:<action>`, resource được có dấu `.` (`security.role:manage`).

### 3.2 Role
| Loại | `company_id` | Ai tạo/sửa | Dùng ở đâu |
|---|---|---|---|
| **SYSTEM** | `NULL` | **platform admin nhập trên UI** (Vai trò › tab Hệ thống, dev 2026-12-07) — admin công ty chỉ xem + nhân bản | mọi company |
| **CUSTOM** | node company X | admin của X (quyền `security.role:manage`) | X và cây con của X |

- Role custom tạo bằng **nhân bản role hệ thống** (`source_role_id`) hoặc tạo trống. Sau khi clone, role custom **độc lập** (không tự nhận thay đổi của role gốc); editor hiển thị diff "role gốc có N quyền mới" + nút "Áp dụng". (dev xác nhận 2026-12-07)
  EN: custom roles are clone-and-diverge; the editor shows what the source role gained since and offers to apply it.
- Role custom tạo ở ORGANIZATION dùng được cho mọi công ty con / chi nhánh (giống Azure `assignableScopes`).
- `audience`: `INTERNAL` / `PARTNER` — account partner chỉ được gán role `PARTNER`.
- **Không seed role hệ thống** — dev tự nhập danh sách + quyền trên UI (dev 2026-12-07). Role hệ thống có thể bật `grant_all_assignable` (= mọi quyền `assignable`, tự nhận quyền mới khi catalog thêm) — dùng cho role kiểu "Quản trị công ty".
  EN: no seeded system roles; the dev enters them in the UI. A system role may set `grant_all_assignable` to always hold every assignable permission.
- Không xoá role đang được gán → `ROLE_IN_USE`; chuyển `INACTIVE` thì bỏ khỏi tính quyền.

### 3.3 Gán role / Assignment
- `security_account_role(account_id, role_id, company_id, include_children, granted_by, granted_at)`.
- `include_children = true` → role hiệu lực ở node đó **và mọi node con** (dựa `parent_path` của change `company-hierarchy`).
- Quyền hiệu lực tại company Y = hợp các permission của role được gán tại Y **∪** role gán tại tổ tiên của Y có `include_children` (role `ACTIVE`, permission không `deprecated`).
  EN: effective permissions at Y = roles assigned on Y ∪ inheriting roles assigned on Y's ancestors.
- Membership: chọn company Y (`X-Company-Id`) hợp lệ khi có membership `ACTIVE` ở Y **hoặc** có assignment `include_children` ở tổ tiên mà account có membership `ACTIVE`. `CompanyResolver` cập nhật tương ứng.
- Role custom chỉ gán được tại node của nó hoặc cây con (`ROLE_SCOPE_INVALID`).

### 3.3b Merge nhiều role — lấy quyền cao nhất / Merging many roles — highest wins (dev 2026-12-08)
1 account có thể có nhiều role tại cùng 1 company (PK `account_id, role_id, company_id`) và nhận thêm role kế thừa từ node cha. Quy tắc merge:
EN: an account may hold several roles at one company plus inherited ones. Merge rules:

| # | Quy tắc / Rule | Ví dụ / Example |
|---|---|---|
| M1 | **Chỉ có quyền "cho" (grant), không có quyền "cấm" (deny)** → merge = **hợp (union)**; 1 role cho là có. Không có role nào làm *giảm* quyền của role khác. | `VIEWER` {`vehicle:view`} + `DISPATCHER` {`vehicle:view`, `planning:create`} → {`vehicle:view`, `planning:create`} |
| M2 | Nguồn gộp = role gán trực tiếp tại Y ∪ role `include_children` ở tổ tiên của Y. Trùng role ở 2 nguồn → tính 1 lần. | `VIEWER` ở BEE (kế thừa) + `DISPATCHER` ở BEE-HPH-HN → gộp cả hai tại HN |
| M3 | Role `INACTIVE`, permission `deprecated`, assignment ngoài scope → không tham gia merge. | |
| M4 | `grant_all_assignable` = có mọi quyền assignable → luôn là "cao nhất". | |
| M5 | Phase 2 `data_scope`: cùng 1 permission từ nhiều role → lấy **scope lớn nhất** `OWN < COMPANY < SUBTREE` (khớp of1-platform `Capability.hasCapability` theo level). | role A `vehicle:view@OWN` + role B `vehicle:view@COMPANY` → `COMPANY` |
| M6 | Chống leo thang (3.4) và check RPC (3.5) đều dùng **tập đã merge**. | |

- Tính 1 lần trong `PermissionLoader` (SQL `SELECT DISTINCT`), cache theo (account, company); đơn giản, O(1) khi check `hasPermission`.
- Vì sao không có deny: deny làm kết quả phụ thuộc thứ tự/độ ưu tiên, khó giải thích cho admin công ty (AWS/Azure có deny nhưng là cho security team). Cần hạn chế → tạo role hẹp hơn, đừng gán role rộng.
  EN: no deny rules — they make the result order-dependent and hard to explain; restrict by assigning narrower roles.
- **Xem kết quả merge**: RPC `SecurityMemberService.getEffectivePermissions(accountId, companyId)` trả mỗi permission kèm danh sách nguồn `{roleId, roleName, assignedAtCompanyId, inherited}` → màn Thành viên có tab "Quyền thực tế" giải thích "quyền này đến từ role nào".
  EN: an RPC returns the merged set with the source roles of each permission, shown in the Members screen.

### 3.4 Ai quản lý / Who administers
- Admin công ty = người có `security.role:manage` (role) và `security.member:manage` (gán role) **tại company đang chọn**.
- **Chống leo thang**: chỉ được gán role / lưu role custom mà mọi permission ⊆ quyền hiệu lực của chính người thao tác tại company đó → `ROLE_ESCALATION_DENIED`.
- Không được gỡ assignment cuối cùng mang `security.member:manage` của 1 company → `MEMBER_LAST_ADMIN`.
- Platform admin: Keycloak realm role `tms-platform-admin` (có trong `coarseRoles`) → bỏ qua check permission; là người duy nhất tạo/sửa role hệ thống; dùng để bootstrap admin đầu tiên cho công ty mới.

### 3.5 Thực thi / Enforcement
- `RpcDispatcher`: sau check `AccessLevel`, nếu `permission()` không rỗng và `!ctx.hasPermission(...)` và không phải platform admin → `RpcException("PERMISSION_DENIED")`.
- RPC có `permission` mà request không có company (`companyId == null`) → `PERMISSION_DENIED` (quyền luôn theo company).
- FE: `CorePingService` / context trả `permissions` (đã có) → `AppContext.hasPermission()` ẩn/khoá nút; BE vẫn là nơi quyết định.
- Cache `permissions` (5'): **evict toàn bộ** khi lưu role / đổi assignment / sync catalog (dữ liệu nhỏ, đơn giản hơn evict theo key khi có kế thừa cây).

### 3.6 Phase 2 (ngoài phạm vi / out of scope)
- `data_scope` trên `security_role_permission`: `OWN` / `COMPANY` / `SUBTREE` (khớp `DataScope` of1-platform: Owner/Company/All) — công ty mẹ xem data chi nhánh. Merge theo M5 (lấy scope lớn nhất).
- Role theo thời hạn (expire), phê duyệt gán quyền, audit log chi tiết, ReBAC.

### 3.7 Loại 2 — phân quyền theo cột (phân tích sơ bộ) / column permissions (preliminary analysis)

> ⚠️ Đã được dev chốt lại ở §16 (nhóm cột theo app, tuỳ chọn trên role, độc lập). / Superseded by §16.

**Hệ thống khác làm thế nào / How others do it:**

| Hệ thống | Cách làm | Mặc định |
|---|---|---|
| Salesforce — Field-Level Security | mỗi field × profile/permission set: Read / Edit | field mới **ẩn** với mọi profile trừ khi tích |
| Dynamics 365 — Column security profile | chỉ cột **bật "secured"** mới cần quyền (Read / Update / Create) | cột thường: ai xem được bản ghi thì xem được cột |
| Odoo | `groups=` trên field | không khai báo = ai cũng thấy |
| PostgreSQL | `GRANT SELECT (col) ON table` | theo grant |
| SAP | authorization field / field-status group | theo object |

**Đề xuất / Proposal (kiểu Dynamics + nhóm cột):**
1. **Mặc định thấy hết; chỉ cột "nhạy cảm" mới cần quyền.** Tránh nổ số quyền (mỗi bảng 30–60 cột) và tránh việc thêm cột mới là phải đi tích quyền.
   EN: everything visible by default; only sensitive columns are protected.
2. **Gom cột thành "nhóm cột" (field group)**, 1 quyền / nhóm: `invoice.cost:view` bảo vệ {`cost_amount`, `margin`, `margin_pct`}; `driver.personal:view` bảo vệ {`id_number`, `phone`, `address`}. Khai báo trong code cạnh entity / Groovy SQL, sync vào catalog với `kind = FIELD`.
   EN: columns grouped into field groups, one permission per group, declared in code.
3. **Chỉ "xem" ở bước này** (đúng yêu cầu dev). Không có quyền xem → cũng không sửa được (save giữ nguyên giá trị cũ, bỏ qua giá trị client gửi).
4. **Thực thi ở BE, không chỉ ẩn ở FE:** search (Groovy SQL → rows), `getById`, export → cột bị cấm trả `null` + danh sách `_hiddenFields`; FE VGrid / form tự ẩn cột trong `_hiddenFields`. Ẩn ở FE thôi là lộ qua RPC / export.
   EN: masked on the backend (search, getById, export); the FE hides what the backend reports hidden.
5. Merge nhiều role: 1 role cho xem → thấy (union, M1).
6. Lọc / sắp xếp / group theo cột bị cấm cũng phải chặn (nếu không vẫn suy ra được giá trị).

Câu hỏi cho dev khi phân tích / Questions when analysing: danh sách bảng + cột nhạy cảm; có cần quyền **sửa** theo cột không; cột bị cấm hiện "***" hay ẩn hẳn cột.

## 4. Data model (thay đổi / changes)

**`tms.security_permission`** — thêm: `label VARCHAR(255)`, `assignable BOOLEAN NOT NULL DEFAULT true`, `audience VARCHAR(20) NOT NULL DEFAULT 'INTERNAL'` (`INTERNAL`/`PARTNER`/`ANY`), `deprecated BOOLEAN NOT NULL DEFAULT false`, `sort_order INT`, `kind VARCHAR(20) NOT NULL DEFAULT 'ACTION'` (`SCREEN`/`ACTION`/`FIELD` — `FIELD` dùng ở change `rbac-field`), `screen_id VARCHAR(100)` (ACTION thuộc màn nào, để nhóm ma trận).

**`tms.security_role`** — thêm:

| Column | Type | Null | Note |
|---|---|---|---|
| `id` | VARCHAR(50) | PK | có sẵn; UUID cho role mới (hệ thống + custom) |
| `code` | VARCHAR(50) | NOT NULL | mới; unique `(COALESCE(company_id,''), code)` |
| `company_id` | VARCHAR(36) | NULL | mới; FK `core_company`; NULL = SYSTEM |
| `source_role_id` | VARCHAR(50) | NULL | mới; FK `security_role`; role gốc khi clone |
| `audience` | VARCHAR(20) | NOT NULL | mới; `INTERNAL` / `PARTNER` |
| `grant_all_assignable` | BOOLEAN | NOT NULL default false | mới; chỉ SYSTEM |
| `status` | VARCHAR(20) | NOT NULL default `ACTIVE` | mới |
| `created_at` / `updated_at` | TIMESTAMPTZ | | mới |

**`tms.security_account_role`** — thêm: `include_children BOOLEAN NOT NULL DEFAULT false`, `granted_by VARCHAR(36)`, `granted_at TIMESTAMPTZ DEFAULT NOW()`; index `company_id`.

Backfill: `security_role` hiện chưa có seed → không có dữ liệu cần migrate; role nào tồn tại → `code = id`, `audience = 'INTERNAL'`, `company_id = NULL`.

## 5. Module / file boundary

BE `module/core/src/main/java/com/of1/tms/core/`:
- `security/permission/` — `PermissionDefinition`, `CorePermissions`, `PermissionCatalogSync`.
- `security/role/` — `SecurityRoleService` (`@Service("SecurityRoleService")`: `searchPermissions`, `searchRoles`, `getRole`, `saveRole`, `cloneRole`, `changeRoleStatus`, `diffWithSource`), `SecurityMemberService` (`searchMembers`, `assignRole`, `revokeRole`), `RoleRules` (thuần, test không cần DB).
- `security/service/PermissionLoader` — query mới có kế thừa cây; `CompanyResolver` — membership kế thừa.
- `rpc/annotation/RpcMethod.permission()`, `rpc/RpcDispatcher` check.
- Liquibase `<ts>-security-rbac.yaml`.

FE `webui/ui/src/app/AppRegistry.ts` (`permission?` trên `AppConfig` / `AppChild` + lọc theo quyền) + `webui/host` sidebar / AppTile / trang "Không có quyền".
FE `webui/tms/src/settings/security/`: `RolePage` (tab Hệ thống / Công ty), `RoleEditor` (ma trận Module → Màn hình → chức năng, checkbox; diff với role gốc), `MemberPage` (thành viên company đang chọn + role + "áp dụng cho đơn vị con"), `rbacRules.ts` (thuần, vitest).

## 6. Task plan (tóm tắt / summary)
1. DB changeset + entity.
2. RED/GREEN `RoleRules` (escalation, audience, scope, last admin, assignable).
3. RED/GREEN `PermissionCatalogSync` IT (upsert, deprecate, fail-fast unknown RPC permission).
4. RED/GREEN `PermissionLoader` IT (direct, inherited, inactive role, deprecated permission) + `CompanyResolver` inherited membership.
5. RED/GREEN `RpcDispatcher` permission check.
6. RED/GREEN `SecurityRoleService` / `SecurityMemberService` IT.
7. FE RED/GREEN `rbacRules` + pages.
8. Review.

Phụ thuộc / Dependency: bước 4 cần cột `parent_path` của `company-hierarchy` (BE đã xong trên `ai/company-hierarchy`) → làm trên nhánh tách từ `ai/company-hierarchy` hoặc sau khi nhánh đó merge.

## 7. Assumptions
- **A1** "rule được detect" = permission khai báo trong code + tự sync/kiểm tra lúc khởi động (không phải quét động lúc runtime).
  EN: "detected rules" = code-declared permissions synced and verified at startup.
- ~~A2~~ → **dev xác nhận 2026-12-07**: tuỳ biến role = **clone rồi độc lập**; có diff để áp dụng tay.
  EN: confirmed — clone-and-diverge with a manual "apply source changes" diff.
- **A3** `include_children` mặc định `false`; admin tích khi gán ở Tổ chức / Công ty.
- ~~A4: role hệ thống do code quản lý~~ → **dev 2026-12-07 "tự input"**: role hệ thống là dữ liệu, platform admin tạo/sửa trên UI (tab Hệ thống); admin công ty chỉ xem + nhân bản; không seed.
  EN: system roles are data entered by the platform admin in the UI; no seed.
- **A5** Data scope (mẹ xem data con) để phase 2.
- **A6** Platform admin = Keycloak realm role `tms-platform-admin`.
- **A7** Dev nói "3 loại" nhưng mới nêu 2 → giả định loại 3 = phân quyền theo dòng dữ liệu (data scope, 3.6). Chờ dev xác nhận.
  EN: dev listed 2 of 3 kinds; assumed the 3rd is row-level data scope, pending confirmation.
- **A8** Màn hình không khai báo `permission` → ai cũng thấy (không breaking).

## 8. Open questions (không chặn / non-blocking)
- ~~Danh sách role hệ thống ban đầu~~ → dev tự nhập trên UI.
- ~~Có cần cho 1 account nhiều role tại cùng 1 company?~~ → có, merge lấy quyền cao nhất (3.3b).
- Loại phân quyền thứ 3 là gì? (A7)
- Loại 2 (cột): danh sách bảng / cột nhạy cảm; có cần quyền sửa theo cột; hiển thị "***" hay ẩn cột.

## 9. Phân tích thuật ngữ của dev (2026-12-08) → mô hình v2 / Dev glossary analysis → model v2

### 9.1 Thuật ngữ dev đưa / Dev glossary (nguyên văn tóm tắt)

| Thuật ngữ | Định nghĩa | Ví dụ |
|---|---|---|
| Tenant | 1 doanh nghiệp khách hàng dùng TMS, **có database riêng** | BeeTrans, Marine |
| Đơn vị tổ chức | 1 nút trong sơ đồ tổ chức: Công ty, Chi nhánh, **Phòng ban** | |
| Chi nhánh làm việc | chi nhánh user đang thao tác trong phiên — **gốc tính scope** | |
| User | tài khoản đăng nhập, **thuộc 1 công ty**, làm việc ở **1..n chi nhánh** | |
| Loại user | Nội bộ, Lái xe, Nhà xe | |
| Nhóm (Group) | tập user được gán chung role | |
| Role | bộ quyền mẫu có tên, gán cho **user hoặc nhóm** | |
| System role | role do hệ thống khởi tạo, **không sửa / xoá** | Super Admin |
| Quyền trực tiếp | quyền gán thẳng cho user, không qua role | |
| Resource | đối tượng nghiệp vụ được phân quyền | Bill, Chuyến, Xe |
| Action | thao tác trên resource | view, create, update, delete, export, nghiệp vụ |
| Permission | mã quyền thực hiện 1 action | `tms.trip:combine` |
| Scope | phạm vi dữ liệu của action | Phòng ban, Chi nhánh |
| Field group | nhóm trường được phân quyền chung | revenue, pii |

→ 3 loại phân quyền của dev = **(1) Permission** (resource:action) · **(2) Field group** (cột) · **(3) Scope** (dòng dữ liệu). A7 (loại 3 = theo dòng) **khớp**.
EN: the dev's three kinds are permission (resource:action), field group (columns) and scope (rows) — matches assumption A7.

### 9.2 Đối chiếu với design hiện tại / Gap analysis

| # | Thuật ngữ | Design hiện tại | Đánh giá | Đề xuất v2 |
|---|---|---|---|---|
| G1 | Tenant = DB riêng | 1 DB, schema `tms`, cây `core_company` | ⚠️ **khác kiến trúc** | Mọi bảng RBAC nằm **trong DB của tenant** → mô hình không đổi, chỉ chạy trong từng DB. Routing datasource theo tenant + Keycloak theo tenant = **change hạ tầng riêng** (`tenant-db`). Catalog sync chạy cho từng DB tenant. Platform admin (nhà cung cấp) đứng ngoài mọi tenant. |
| G2 | Đơn vị tổ chức có **Phòng ban** | `ORGANIZATION / COMPANY / BRANCH` | ❌ thiếu | Thêm `type = DEPARTMENT` vào cây, cha = BRANCH hoặc COMPANY. Phòng ban **không** được chọn làm "chi nhánh làm việc", không phải `company_id` của dữ liệu. Trong 1 tenant DB, `ORGANIZATION` có thể bỏ (tenant = tổ chức) — Q2. |
| G3 | Chi nhánh làm việc = gốc scope | `X-Company-Id` = company đang chọn | ✅ khớp | Đổi tên khái niệm cho rõ: `ClientContext.workingBranchId` (= `companyId` hiện tại). |
| G4 | User thuộc 1 công ty, làm 1..n chi nhánh | account toàn cục, membership nhiều company bất kỳ | ⚠️ hẹp hơn | `core_account.company_id` (công ty chủ quản) + `core_account_company` = **chi nhánh làm việc** (chỉ BRANCH/COMPANY thuộc công ty đó) + `department_id` (phòng ban của user **tại chi nhánh đó**) + `is_default`. |
| G5 | Loại user: Nội bộ / Lái xe / Nhà xe | `audience` INTERNAL / PARTNER | ⚠️ thiếu 1 loại | `core_account.user_type` = `INTERNAL` / `DRIVER` / `CARRIER`. Role + permission có `user_types` cho phép (vd quyền app lái xe chỉ cho `DRIVER`). Thay `audience`. |
| G6 | Nhóm (Group) | không có | ❌ thiếu | `security_group` (thuộc 1 công ty) + `security_group_member`. Role gán cho nhóm như gán cho user. |
| G7 | Role gán cho user **hoặc nhóm** | chỉ account | ❌ thiếu | Tổng quát `security_account_role` → `security_role_assignment(subject_type USER/GROUP, subject_id, role_id, branch_id, include_children)`. |
| G8 | System role **không sửa / xoá** (Super Admin) | dev 07/12: role hệ thống do dev "tự input" trên UI, sửa được | ⚠️ **mâu thuẫn** | Tách 2 tầng: **SYSTEM** (code seed, bất biến — chỉ `SUPER_ADMIN`, `grant_all`) · **SHARED** (role mẫu dùng chung tenant, admin tenant tự nhập / sửa = ý "tự input") · **CUSTOM** (clone theo công ty). Q4. |
| G9 | Quyền trực tiếp | không có | ❌ thiếu | `security_direct_permission(account_id, permission_id, branch_id, scope, granted_by, reason)`. Cũng chịu chống leo thang; UI cảnh báo "nên dùng role". |
| G10 | Resource / Action / Permission `tms.trip:combine` | id `vehicle:edit` (không có module, `edit`) | ⚠️ đổi quy ước | Format **`<module>.<resource>:<action>`**; action chuẩn `view/create/update/delete/export` + action nghiệp vụ (`combine`, `approve`…). Đổi seed cũ `vehicle:edit` → `tms.vehicle:update`. |
| G11 | (không có "màn hình") | thêm `kind = SCREEN` (08/12) | ⚠️ thừa | **Bỏ `SCREEN`**: màn hình khai báo permission cần có, thường là `<resource>:view` (vd màn Chuyến cần `tms.trip:view`). Ma trận role nhóm theo Module → Resource → Action. Ít quyền hơn, đúng glossary. |
| G12 | Scope: Phòng ban, Chi nhánh | phase 2 `OWN/COMPANY/SUBTREE` | ⚠️ đưa vào lõi | Scope gắn trên **từng permission trong role** (`security_role_permission.scope`) và trên quyền trực tiếp. Giá trị đề xuất `OWN < DEPARTMENT < BRANCH < COMPANY` (Q3). Tính **từ chi nhánh làm việc**. |
| G13 | Field group: revenue, pii | §3.7 nhóm cột theo resource (`invoice.cost:view`) | ✅ gần khớp | Field group **dùng chung toàn hệ thống** (`revenue`, `pii`, …), mỗi resource map cột của nó vào group. Permission `<module>.<resource>#<group>:view`, vd `tms.bill#revenue:view` — Q6. |

### 9.3 Mô hình v2 / Model v2

```
TENANT DB (BeeTrans) ─────────────────────────────────────────────────────────────
core_company (cây):  COMPANY ─ BRANCH ─ DEPARTMENT
core_account (user_type, company_id)
   └─< core_account_company (branch_id, department_id, is_default)   = chi nhánh làm việc
security_group ─< security_group_member >─ core_account
security_role (role_type SYSTEM | SHARED | CUSTOM, user_types, grant_all)
   └─< security_role_permission (permission_id, scope)
security_role_assignment (subject USER|GROUP, role_id, branch_id, include_children)
security_direct_permission (account_id, permission_id, branch_id, scope)
security_permission (id `tms.trip:combine`, module, resource, action, kind ACTION|FIELD, field_group, user_types, assignable)
security_field_group (code `revenue`, `pii`) ─< security_field_group_column (resource, column)
```

**Tính quyền hiệu lực tại chi nhánh làm việc Y / Effective permissions at working branch Y:**
1. Nguồn = role gán cho user tại Y ∪ role gán cho **nhóm của user** tại Y ∪ role `include_children` ở node cha của Y ∪ **quyền trực tiếp** tại Y.
2. Gộp theo permission: có ở bất kỳ nguồn nào → có (M1, union). **Scope lấy lớn nhất** `OWN < DEPARTMENT < BRANCH < COMPANY` (M5, giờ là lõi).
3. Lọc theo `user_type` của user; bỏ role `INACTIVE`, permission `deprecated`.
4. Kết quả cache theo `(account, Y)`: `Map<permissionId, scope>` + `Set<fieldGroup>`.
EN: union of direct roles, group roles, inherited roles and direct permissions; widest scope wins per permission; cached per (account, working branch).

**Thực thi / Enforcement:**

| Loại | Ở đâu | Cách |
|---|---|---|
| Permission (action) | `RpcDispatcher` | `@RpcMethod(permission = "tms.trip:combine")` → `PERMISSION_DENIED` |
| Scope (dòng) | `SqlBuilder` / Groovy SQL search + `getById` + update/delete | thêm điều kiện theo scope: `OWN` → `created_by_account_id = me` (đã có cột trong `PersistableEntity`); `DEPARTMENT` → `department_id IN (phòng ban của user tại Y)`; `BRANCH` → `company_id = Y`; `COMPANY` → `company_id IN (cây con của công ty chứa Y)`. Bản ghi ngoài scope → `NOT_FOUND` (không lộ là có tồn tại). |
| Field group (cột) | kết quả search / getById / export | cột thuộc group không có quyền → `null` + `_hiddenFields`; chặn filter / sort / group theo cột đó; save bỏ qua giá trị gửi lên. |

Hệ quả cho bảng nghiệp vụ / Impact on business tables: scope `DEPARTMENT` cần cột **`department_id`** trên bản ghi (Bill, Chuyến…) — gán từ phòng ban của người tạo tại chi nhánh làm việc (`AuditEntityListener`), giống `company_id` hiện nay. Hiện `CompanyEntity` chỉ có `company_id`.
EN: department scope needs a `department_id` column on business records, filled automatically like `company_id`.

**Super Admin:** role `SYSTEM` seed bằng code, `grant_all = true`, scope `COMPANY`, không sửa / xoá được; gán cho quản trị của tenant. Khác **platform admin** (nhà cung cấp, Keycloak realm role, ngoài tenant).

### 9.4 Chia change / Change split
1. `company-hierarchy` (đang làm) — bổ sung `DEPARTMENT` (G2).
2. `rbac` (đang spec) — G3–G12: user_type, group, assignment USER/GROUP, role SYSTEM/SHARED/CUSTOM, quyền trực tiếp, naming `module.resource:action`, scope + enforcement trong `SqlBuilder`. **Openspec cần viết lại theo v2 sau khi dev trả lời 9.5.**
3. `rbac-field` — field group (G13).
4. `tenant-db` — DB riêng mỗi tenant (G1), hạ tầng.

### 9.5 Câu hỏi cho dev / Questions
- **Q1** Tenant DB riêng: đã chốt kiến trúc chưa? tmsv2 hiện 1 DB. Có làm trước RBAC không, hay RBAC làm trên 1 DB rồi tách sau (mô hình không đổi)?
- **Q2** Phòng ban là node trong cây `core_company` (type `DEPARTMENT`) — đồng ý? Trong 1 tenant còn cần cấp `ORGANIZATION` không?
- **Q3** Scope chỉ `DEPARTMENT` + `BRANCH`, hay thêm `OWN` (của mình) và `COMPANY` (mọi chi nhánh)?
- **Q4** System role: chỉ Super Admin bất biến + role mẫu SHARED admin tự nhập/sửa — đúng ý "tự input" hôm qua?
- **Q5** Nhóm thuộc công ty hay chi nhánh? Gán role cho nhóm có chọn chi nhánh không?
- **Q6** Field group dùng chung toàn hệ thống (`revenue` áp cho cả Bill + Chuyến) hay riêng từng resource?
- **Q7** Lái xe / Nhà xe đăng nhập app nào, có thuộc chi nhánh không, có dùng chung mô hình role không (hay quyền cố định theo loại user)?

### 9.6 Dev trả lời (2026-12-08) / Dev answers
- **Role chỉ 2 loại: `SYSTEM` + `CUSTOM`** (bỏ `SHARED`). `SYSTEM` = hệ thống khởi tạo, không sửa / xoá (vd Super Admin, seed bằng code). `CUSTOM` = admin tự tạo / sửa (phần "tự input" 07/12), có thể clone từ role khác. Thay quyết định A4 + G8.
  EN: two role types only — SYSTEM (seeded, immutable) and CUSTOM (admin-created, cloneable).
- **Tenant DB riêng: chưa cần tính** → RBAC làm trên 1 DB hiện tại; bỏ G1 khỏi phạm vi.
  EN: tenant databases out of scope for now.
- Mô hình tổ chức dev đề xuất: **Company → Department → Group, role gán cho Group** → phân tích ở §10.

## 10. Mô hình Company → Department → Group → Role / analysis

### 10.1 Có phải mô hình chung? / Is this a common model?
**Có — đây là mô hình đã được dùng rộng rãi**, gần nhất là **Microsoft Dynamics 365 / Dataverse: Business Unit → Team → Security Role**: Team thuộc 1 Business Unit, role gán cho Team, thành viên Team nhận quyền của Team.
EN: yes — it is a well-established pattern, closest to Dynamics 365 (Business Unit → Team → Security Role).

| Hệ thống | Cấu trúc | Role gán cho |
|---|---|---|
| Dynamics 365 / Dataverse | Business Unit (cây) → **Team** (thuộc 1 BU) | Team (+ user) |
| SAP HCM Org Management | Org Unit → **Position** → Person | Position (người giữ vị trí nhận role) |
| Keycloak | Group (cây, group con kế thừa role của group cha) | Group (+ user) |
| Active Directory (AGDLP) | OU (cấu trúc) **tách riêng** Security Group | Group — best practice "không gán quyền cho user" |
| Okta / Entra ID / Google Workspace | Org/Department là thuộc tính user; Group riêng | Group (+ user) |
| Odoo | HR Department **tách riêng** access Groups | Group |

**Nguyên tắc chung / Common principle:** *gán quyền cho nhóm, không gán cho từng người* (group-based access) — dễ quản trị, dễ audit, người mới vào chỉ cần thêm vào nhóm.
EN: assign permissions to groups, not individuals.

### 10.2 Điểm cần lưu ý / Caveats

| # | Vấn đề | Thực tế các hệ thống | Đề xuất cho tmsv2 |
|---|---|---|---|
| C1 | **Group có bắt buộc nằm trong 1 Department không?** | Dynamics: team thuộc BU **nhưng thành viên có thể từ BU khác**. AD/Odoo/Okta: group **tách khỏi** phòng ban vì 1 chức năng (vd "Điều phối") trải nhiều phòng ban, và tái cơ cấu phòng ban không được làm vỡ quyền. | Group **có** `department_id` (phòng ban quản lý nhóm), nhưng **thành viên được lấy từ phòng ban khác** cùng công ty. |
| C2 | **1 user ở nhiều group** | mọi hệ thống cho phép | Cho phép; quyền = hợp các group (M1), scope lấy lớn nhất (M5). |
| C3 | **Chỉ gán role cho group, hay cả user?** | Dynamics / Keycloak / Okta: cả hai, khuyến nghị group | Role **chỉ gán cho group** (đúng mô hình dev). Ngoại lệ cho 1 người → dùng **quyền trực tiếp** (glossary) hoặc tạo group 1 người. |
| C4 | **Chi nhánh nằm ở đâu?** | Dynamics: BU lồng nhau (công ty → chi nhánh → phòng) | "Company" trong mô hình = 1 node cây công ty (`COMPANY` hoặc `BRANCH` của `company-hierarchy`). Đầy đủ: **Company → Branch → Department → Group**. Department thuộc Company **hoặc** Branch. |
| C5 | **Scope `DEPARTMENT` tính theo phòng ban nào?** | Dynamics: theo BU của **user** | Theo phòng ban của **user** (tại chi nhánh làm việc), không theo phòng ban của group. |
| C6 | **Department là node cây công ty hay bảng riêng?** | Dynamics gộp (BU); SAP/Odoo tách | **Bảng riêng `core_department`** (`company_id`; **không có phòng con** — Q10 dev 2026-12-09). Cây công ty giữ nguyên = pháp nhân / chi nhánh (MST, mã), không lẫn đơn vị nội bộ; Department không bao giờ là `company_id` của dữ liệu. Thay đề xuất G2 (type `DEPARTMENT`). |

### 10.3 Mô hình v2.1 / Model v2.1

```
core_company (COMPANY → BRANCH)                        ← company-hierarchy
   └─< core_department (company_id)                     phòng ban / department (phẳng, Q10)
          └─< security_group (department_id, company_id) nhóm / group
                 ├─< security_group_member >─ core_account (user_type, home company)
                 └─< security_group_role >─ security_role (SYSTEM | CUSTOM)
                                                └─< security_role_permission (permission_id, scope)
core_account ─< core_account_company (branch, department_id)   chi nhánh làm việc + phòng ban của user
core_account ─< security_direct_permission                     ngoại lệ / exception
```

**Quyền của user tại chi nhánh làm việc Y** = hợp quyền của mọi role thuộc các group mà user là thành viên, với group thuộc Y (hoặc thuộc công ty cha của Y nếu bật `include_children`) ∪ quyền trực tiếp tại Y. Scope lấy lớn nhất.
EN: effective permissions at working branch Y = union of the roles of every group the user belongs to that applies to Y, plus direct permissions; widest scope wins.

Bảng `security_account_role` (account × role × company) → thay bằng `security_group_role` (group × role); phạm vi chi nhánh lấy từ `security_group.company_id`.

### 10.4 Câu hỏi còn lại / Remaining questions
- **Q8** Group có cho thành viên từ phòng ban khác không (C1)?
- **Q9** Có giữ **quyền trực tiếp** cho ngoại lệ không, hay bắt buộc mọi quyền đi qua group (C3)?
- ~~**Q10** Department thuộc Company hay Branch, hay cả hai (C4)? Có phòng ban con không?~~ → **chốt (dev 2026-12-09)**: chi nhánh và công ty đều là `core_company` → Department thuộc 1 node company (`company_id`, COMPANY hoặc BRANCH); **không có phòng ban con** — cấp dưới phòng ban là Group. EN: department belongs to one company node; no sub-departments, groups sit below.
- Còn mở từ §9.5: Q3 (giá trị scope), Q6 (field group chung hay theo resource), Q7 (lái xe / nhà xe).

## 11. Phân tích lại Account — loại account / Account types re-analysis (dev 2026-12-08)

Đề xuất của dev: account chia 2 loại `INTERNAL | EXTERNAL`, kiểu `EMPLOYEE | DRIVER | PARTNER`.
EN: dev proposal: two account categories INTERNAL | EXTERNAL with kinds EMPLOYEE | DRIVER | PARTNER.

### 11.1 Hiện trạng code / Current code
- Đã có ranh giới INTERNAL / EXTERNAL: Keycloak realm role `of1-partner` → `ClientContext.isPartner()`; `AccessLevel.INTERNAL` chặn partner ở `RpcDispatcher`; partner tự resolve company từ Keycloak organization (`CompanyResolver`), internal chọn bằng header `X-Company-Id`.
- `core_account` chưa có loại user; `email` NOT NULL.
- `partner-master`: đối tác = Party + Role (`is_customer` / `is_subcontractor` / `is_carrier`), đội xe `tms_fleet` INTERNAL / EXTERNAL; tài xế để module Fleet.

### 11.2 Các hệ thống khác / Other systems
| Hệ thống | Trục "trong / ngoài" | Trục "loại / chức năng" |
|---|---|---|
| Microsoft Entra | `userType` Member / Guest | `employeeType`, `jobTitle` (riêng) |
| Salesforce | internal license vs external (Customer / Partner Community) | external user **gắn với 1 Account (đối tác)** |
| Odoo | Internal / Portal / Public | quyền theo group |
| Dynamics 365 | user nội bộ vs contact Power Pages | web role |
| Workday / SAP | Employee vs Contingent worker | employee class / job |

Mẫu chung: **"trong / ngoài" là ranh giới bảo mật**, còn "loại / chức năng" là **trục riêng**; account ngoài luôn gắn với **1 đối tác**.
EN: inside/outside is a security boundary; kind/function is a separate axis; an external account always belongs to one partner.

### 11.3 Đánh giá / Assessment
| Điểm | Đánh giá |
|---|---|
| `INTERNAL / EXTERNAL` | ✅ Hợp lý, khớp code hiện tại (`isPartner`, `AccessLevel.INTERNAL`) và mọi hệ thống trên. |
| `DRIVER` cố định 1 phía | ⚠️ Tài xế **xe nhà** là nội bộ, tài xế **nhà xe thầu phụ** là bên ngoài (`tms_fleet` INTERNAL / EXTERNAL). → DRIVER phải đi được với cả 2. |
| `PARTNER` là 1 loại | ⚠️ Đối tác gồm khách hàng (xem đơn / tracking), nhà xe (nhận chuyến, khai xe), hãng tàu; 1 đối tác có thể giữ nhiều vai trò (Party + Role). → Không nên tách `CUSTOMER / SUBCONTRACTOR` ở account; quyền đến từ role RBAC + vai trò của đối tác. |
| Trộn 2 trục vào 1 cây | ⚠️ `INTERNAL ⊃ EMPLOYEE`, `EXTERNAL ⊃ DRIVER, PARTNER` sai cho tài xế xe nhà. |

### 11.4 Đề xuất / Proposal
```
core_account
  category    INTERNAL | EXTERNAL      -- ranh giới bảo mật; EXTERNAL ⇔ partner_id NOT NULL (CHECK)
  user_type   EMPLOYEE | DRIVER | PARTNER
  partner_id  FK core_partner NULL     -- đối tác sở hữu account ngoài
  company_id  FK core_company          -- công ty chủ quản (tenant side)
```
| category | user_type | Ví dụ | Đăng nhập / company | Phòng ban, Group | Scope dữ liệu |
|---|---|---|---|---|---|
| INTERNAL | EMPLOYEE | điều phối, kế toán | web, chọn chi nhánh làm việc | ✅ | OWN / DEPARTMENT / BRANCH / COMPANY |
| INTERNAL | DRIVER | tài xế xe nhà | app tài xế, chi nhánh của đội xe | ❌ (thuộc đội xe) | chuyến được giao |
| EXTERNAL | DRIVER | tài xế nhà xe thầu phụ | app tài xế, company tự resolve | ❌ | chuyến được giao |
| EXTERNAL | PARTNER | nhân viên khách hàng / nhà xe | portal, company tự resolve (Keycloak org) | ❌ | dữ liệu của đối tác mình (`PARTNER`) |
| ~~INTERNAL~~ | ~~PARTNER~~ | — | bị chặn bằng CHECK | | |

Hệ quả / Consequences:
- Role có `category` (INTERNAL / EXTERNAL) + `user_types` cho phép → admin không gán nhầm role nội bộ cho đối tác (thay `audience`, G5).
- Thêm scope `ASSIGNED` (chuyến được giao — tài xế) và `PARTNER` (dữ liệu có `partner_id` = đối tác của account) cho account ngoài.
- Phòng ban / Group / chi nhánh làm việc chỉ áp cho `INTERNAL + EMPLOYEE`.
- `ClientContext.isPartner()` → `isExternal()`; `AccessLevel.INTERNAL` giữ nguyên nghĩa.
- Tài xế thường đăng nhập bằng **số điện thoại**: `core_account.email` NOT NULL cần nới (Q12).

### 11.5 Câu hỏi / Questions
- **Q11** Đồng ý tách 2 trục `category` + `user_type` (DRIVER đi được cả INTERNAL và EXTERNAL)?
- **Q12** Tài xế đăng nhập bằng gì (SĐT + OTP / username / email)? Có dùng Keycloak không?
- **Q13** Nhân viên đối tác (PARTNER) có cần phân biệt khách hàng / nhà xe ở account, hay chỉ dựa vào role RBAC + vai trò của đối tác?

### 11.6 Cấu trúc tổng thể v3 / Overall structure v3 (draft, chờ Q11–Q13)

```
Keycloak user (sub, organization) ──1:1──┐
                                         ▼
core_account ── category INTERNAL|EXTERNAL · user_type EMPLOYEE|DRIVER|PARTNER
   │            company_id (công ty chủ quản) · partner_id (chỉ EXTERNAL)
   │
   ├─< core_account_company      (chỉ INTERNAL) chi nhánh làm việc + department_id + is_default
   │        └── core_department  (company_id, manager_account_id) — phẳng, không phòng con (Q10)
   │
   ├─< security_group_member >── security_group (category, company_id, department_id?, partner_id?)
   │                                  └─< security_group_role >── security_role (SYSTEM|CUSTOM, category, user_types)
   │                                                                  └─< security_role_permission (permission_id, scope)
   │                                                                             └── security_permission
   ├─< security_direct_permission (Q9)
   └── 1:1 tms_driver.account_id (module Fleet, chỉ DRIVER)

core_partner ─< core_account (EXTERNAL) · core_partner ─< security_group (group riêng 1 đối tác)
```

**Bảng / Tables**

| Bảng | Cột chính | Ràng buộc |
|---|---|---|
| `core_account` | `id`, `keycloak_sub`, `username`, `email` (NULL được — Q12), `phone`, `full_name`, `status`, **`category`**, **`user_type`**, **`company_id`**, **`partner_id`** | CHECK `category='EXTERNAL'` ⇔ `partner_id IS NOT NULL`; CHECK không có `INTERNAL+PARTNER`; unique `username`, unique `phone` (nếu dùng đăng nhập) |
| `core_account_company` | `account_id`, `company_id` (COMPANY/BRANCH), **`department_id`**, **`is_default`**, `status`, `joined_at` | chỉ account INTERNAL; company thuộc cây của `core_account.company_id`; department cùng `company_id`; tối đa 1 `is_default` / account |
| `core_department` | `id`, `company_id`, `code`, `name`, `manager_account_id`, `phone`, `email`, `description`, `status` | unique `(company_id, code)`; `company_id` là COMPANY hoặc BRANCH (không ORGANIZATION — assumption); không phòng con (Q10); trưởng phòng phải là thành viên |
| `security_group` | `id`, `company_id`, `code`, `name`, **`category`**, `department_id` NULL, `partner_id` NULL, `include_children`, `status` | INTERNAL: có thể gắn department; EXTERNAL: không department, có thể gắn 1 partner |
| `security_group_member` | `group_id`, `account_id`, `added_by`, `added_at` | `account.category = group.category`; group gắn partner → account cùng `partner_id` |
| `security_group_role` | `group_id`, `role_id` | `role.category = group.category` |
| `security_role` | `id`, `code`, `name`, `role_type` SYSTEM/CUSTOM, `company_id` NULL, **`category`**, **`user_types`**, `source_role_id`, `status` | SYSTEM không sửa / xoá |
| `security_role_permission` | `role_id`, `permission_id`, `scope` | scope hợp lệ theo category (dưới) |
| `security_permission` | `id` `module.resource:action`, `kind` ACTION/FIELD, `categories`, `assignable`, `deprecated` | sync từ code |

**Scope theo category / Scope by category**

| category | Giá trị scope (nhỏ → lớn) | Gốc tính |
|---|---|---|
| INTERNAL | `OWN < DEPARTMENT < BRANCH < COMPANY` | chi nhánh làm việc + phòng ban của user tại chi nhánh đó |
| EXTERNAL | `ASSIGNED < PARTNER` | `ASSIGNED` = bản ghi giao cho account (chuyến của tài xế); `PARTNER` = bản ghi có `partner_id` của account |

**Luồng đăng nhập + tính quyền / Login + permission flow**
1. JWT → `core_account` (theo `keycloak_sub`) → biết `category`, `user_type`.
2. Company: INTERNAL → header `X-Company-Id` phải nằm trong `core_account_company`; EXTERNAL → `core_account.company_id` (cố định, không chọn).
3. Quyền = hợp role của mọi group account thuộc (group áp tại company đó / company cha nếu `include_children`) ∪ quyền trực tiếp; lọc theo `category` + `user_type`; scope lấy lớn nhất.
4. Cache `(account, company)` → `Map<permission, scope>` + `Set<fieldGroup>`.

**Quyết định kèm theo / Accompanying decisions**
- Phòng ban của user nằm trên `core_account_company.department_id` (1 phòng / chi nhánh làm việc). **Bỏ** bảng `core_department_member` trong `research-department.md` §5; kiêm nhiệm thể hiện bằng Group (group nhận thành viên phòng khác — Q8).
- `isPartner()` → `isExternal()` = `category = EXTERNAL` (thay Keycloak role `of1-partner`, role này vẫn dùng để Keycloak chọn luồng đăng nhập).
- Tài xế: thông tin nghề (bằng lái, đội xe) nằm ở `tms_driver` của module Fleet; account chỉ để đăng nhập.

### 11.7 Các phần mềm / công ty vận tải làm thế nào / How transport software handles it (2026-12-08)

> Tổng hợp từ hiểu biết sẵn có về sản phẩm, chưa đối chiếu tài liệu từng hãng. / From product knowledge, not re-verified against vendor docs.

| Sản phẩm | Nhân viên nội bộ | Tài xế | Đối tác (khách hàng / nhà xe) | Giới hạn dữ liệu |
|---|---|---|---|---|
| **Oracle OTM** | user theo Domain + user role | Driver là **resource** (không phải user), dùng app mobile | Service Provider portal (nhà xe thấy shipment được tender cho mình), customer portal | Domain / VPD; nhà xe = shipment giao cho mình |
| **SAP TM** | SAP user + authorization theo org unit | app tài xế / Event Management, danh tính riêng | Business Partner role Carrier; nhà xe vào portal collaboration | org unit; carrier = freight order của mình |
| **Samsara / Motive** (fleet) | Dashboard user + role, giới hạn theo **tag** (nhóm xe / tài xế / chi nhánh) | **Driver là đối tượng riêng**, không phải dashboard user; admin tạo username + mật khẩu, không cần email; quyền cố định theo app | — | tag |
| **Trimble TMW / McLeod** | user dispatch theo company / division / terminal | driver ID trên thiết bị / app (PeopleNet, Omnitracs) | customer web portal gắn mã khách hàng | division / terminal |
| **Transporeon / project44 / FourKites** | user của shipper | tài xế nhận **link SMS** theo chuyến, **không cần tài khoản** | nhà xe là **công ty riêng trên mạng lưới**, **admin nhà xe tự quản user của mình** | chỉ chuyến được giao |
| **Uber Freight / Convoy** | — | nhà xe thêm tài xế vào tài khoản nhà xe | carrier account (công ty) + user | tải của carrier |
| **TMS Việt Nam** (Abivin, Smartlog…) | user web theo chi nhánh / kho | app tài xế, admin cấp tài khoản, đăng nhập SĐT / username | portal khách hàng xem đơn / tracking | chi nhánh; tài xế = chuyến được giao |

**Mẫu chung / Common patterns**
1. **3 nhóm người dùng, 3 kênh**: nhân viên → web; tài xế → app mobile; đối tác → portal.
2. **Tài xế là hồ sơ nghiệp vụ** (driver / resource), tài khoản app chỉ là cách đăng nhập. Quyền **cố định theo app**, không ai phân quyền chi tiết cho tài xế. Tài xế xe nhà hay nhà xe là thuộc tính của **hồ sơ tài xế / đội xe**, không phải của account.
3. **Đăng nhập tài xế không cần email**: username / SĐT + mật khẩu do admin cấp, hoặc OTP; tài xế vãng lai dùng **link theo chuyến** không cần tài khoản.
4. **Đối tác tự quản user của mình** (delegated admin): admin nhà xe thêm nhân viên / tài xế của họ; TMS chỉ quản đối tác ở cấp công ty.
5. **Dữ liệu nội bộ giới hạn theo chi nhánh / terminal / division / tag**; đối tác + tài xế chỉ thấy **việc được giao cho mình**.

**Điều chỉnh v3 / Adjustments to v3**
| # | Điều chỉnh | Lý do |
|---|---|---|
| A | Giữ `category` INTERNAL / EXTERNAL; với `DRIVER`, `category` **suy ra** từ đội xe của tài xế (`tms_fleet` INTERNAL / EXTERNAL) | tài xế xe nhà / nhà xe là thuộc tính hồ sơ (mẫu 2) — trả lời Q11 theo hướng "đồng ý" |
| B | `DRIVER` **không vào Group / role tuỳ biến**: dùng 1 role SYSTEM cố định `DRIVER_APP`, scope `ASSIGNED` | quyền cố định theo app (mẫu 2) |
| C | Tài xế đăng nhập username / SĐT, `email` NULL được | mẫu 3 — đề xuất cho Q12 |
| D | Thêm **admin đối tác** (role SYSTEM `PARTNER_ADMIN`): tạo / khoá account EXTERNAL cùng `partner_id` | mẫu 4 — Q14 |
| E | Phase sau: link theo chuyến cho tài xế vãng lai (token, không account) | mẫu 3 |

- **Q14** Có cho admin của đối tác (nhà xe / khách hàng) tự tạo account cho nhân viên và tài xế của họ không, hay chỉ admin TMS tạo?

## 12. Cây quản lý + lớp quản lý / giám đốc / admin / Management tree + manager, director, admin layers (dev đồng ý 2026-12-08)

**Nguyên tắc / Principle:** giám đốc, quản lý, admin **không có cơ chế riêng**. Họ vẫn là Group được gán Role. Khác nhau ở 2 điểm: (1) nhóm đặt ở **tầng nào** của cây, (2) role có **scope rộng** đến đâu.
EN: directors, managers and admins use the same Group → Role mechanism; they differ only by where their group sits in the tree and how wide their scope is.

### 12.1 Hai loại quyền — phân tách nhiệm vụ / Two kinds of authority — segregation of duties

| Loại / Kind | Ví dụ / Examples | Ai giữ / Holder |
|---|---|---|
| **Nghiệp vụ** — xem, duyệt dữ liệu / business | `tms.trip:view`, `tms.bill:approve`, field group `revenue` | giám đốc, trưởng phòng, nhân viên |
| **Quản trị** — user, nhóm, role / administration | `core.member:manage`, `core.group:manage`, `core.role:manage` | admin |

Giám đốc xem mọi số liệu nhưng không tự cấp quyền; admin cấp quyền nhưng không cần thấy doanh thu. Ai cần cả hai → vào cả 2 nhóm.
EN: a director sees all figures but cannot grant access; an admin grants access without seeing revenue; someone who needs both joins both groups.

### 12.2 Cây mẫu / Sample tree

```
Company  BEE Trans
├── Department  Ban giám đốc
│   └── Group  Giám đốc công ty      → DIRECTOR         (nghiệp vụ, scope COMPANY)
├── Department  Quản trị hệ thống
│   ├── Group  Super Admin           → SUPER_ADMIN      (SYSTEM, grant_all, COMPANY)
│   └── Group  Admin công ty         → COMPANY_ADMIN    (quản trị, scope COMPANY)
│
├── Branch  BEE-HPH
│   ├── Department  Ban giám đốc HPH
│   │   ├── Group  Giám đốc HPH      → BRANCH_DIRECTOR  (nghiệp vụ, scope BRANCH)
│   │   └── Group  Admin HPH         → BRANCH_ADMIN     (quản trị, scope BRANCH)
│   ├── Department  Điều phối        (manager_account_id = Trần B)
│   │   ├── Group  Trưởng phòng ĐP   → DISPATCH_LEAD    (duyệt, scope DEPARTMENT)
│   │   └── Group  Điều phối viên    → DISPATCHER       (scope OWN / DEPARTMENT)
│   └── Department  Kế toán
│       ├── Group  Kế toán trưởng    → CHIEF_ACCOUNTANT (scope BRANCH, + revenue, cost)
│       └── Group  Kế toán viên      → ACCOUNTANT       (scope DEPARTMENT)
└── Branch  BEE-HCM  (tương tự / same)

EXTERNAL (ngoài cây phòng ban / outside the department tree)
├── Partner  Nhà xe ABC  → Group "ABC admin" → PARTNER_ADMIN · Group "ABC điều độ" → CARRIER_USER (scope PARTNER)
└── Driver (mọi tài xế / all drivers) → DRIVER_APP (SYSTEM, scope ASSIGNED)
```

### 12.3 Từng lớp / Layers

| Lớp / Layer | Group ở / sits at | Role | Scope | Làm được / Can do |
|---|---|---|---|---|
| Super Admin | Company | `SUPER_ADMIN` (SYSTEM) | COMPANY | mọi thứ, gồm tạo chi nhánh, cấu hình; 1–2 người |
| Giám đốc công ty | Company | `DIRECTOR` | COMPANY | xem / duyệt mọi chi nhánh, thấy doanh thu; không quản trị user |
| Admin công ty | Company | `COMPANY_ADMIN` | COMPANY | user, nhóm, role của mọi chi nhánh |
| Giám đốc chi nhánh | Branch | `BRANCH_DIRECTOR` | BRANCH | xem / duyệt toàn chi nhánh |
| Admin chi nhánh | Branch | `BRANCH_ADMIN` | BRANCH | user, nhóm của chi nhánh mình |
| Trưởng phòng | Department | `DISPATCH_LEAD`… | DEPARTMENT | xem / duyệt cả phòng |
| Nhân viên | Department | `DISPATCHER`… | OWN / DEPARTMENT | dữ liệu của mình / của phòng |

### 12.4 Quy tắc / Rules
- **R1** Group ở tầng Company có hiệu lực ở mọi chi nhánh → thay cờ `include_children` trên assignment. EN: company-level groups apply in every branch.
- **R2** Cấp bậc = độ rộng scope `OWN < DEPARTMENT < BRANCH < COMPANY`; không có bảng cấp bậc riêng. EN: seniority is scope width. (→ chốt Q3)
- **R3** Quyền quản trị cũng có scope: `BRANCH_ADMIN` chỉ thấy / sửa user, group của chi nhánh mình. Cộng chống leo thang → admin chi nhánh không tự nâng mình lên admin công ty. EN: admin permissions are scoped; anti-escalation blocks self-promotion.
- **R4** `core_department.manager_account_id` dùng cho **luồng duyệt + sơ đồ tổ chức**, **không sinh quyền**. Quyền trưởng phòng đến từ group "Trưởng phòng". EN: department manager routes approvals, grants nothing.
- **R5** (Q16) Giám đốc công ty có thể chọn phạm vi làm việc "Toàn công ty" để xem gộp mọi chi nhánh. EN: optional whole-company working context.

Tham chiếu / References: Dynamics 365 access level User / BU / Parent-child BU / Organization; AD ủy quyền quản trị theo OU; SAP vị trí "Chief" của Org Unit dùng cho duyệt.

**Câu hỏi / Questions**
- **Q15** Giám đốc có cần quyền quản trị user không, hay tách hẳn (12.1)? EN: should directors also hold user-admin rights?
- **Q16** Có cần chế độ "Toàn công ty" (R5)? EN: is the whole-company working context needed?

## 13. Danh mục quyền có thể setup / Catalog of configurable permissions (đề xuất 2026-12-08)

> Đề xuất dựa trên thuật ngữ dev (Bill, Chuyến, Xe, `tms.trip:combine`), quyền đã seed (`vehicle:*`, `planning:*`, `driver:*`), các change đang có (`company-hierarchy`, `partner-master`, `unit-catalog`, location / geo) và nghiệp vụ TMS thông thường. Dev chốt danh sách resource + action nghiệp vụ (Q17).
> EN: a proposal built from the dev glossary, existing seeds, current changes and standard TMS operations; the dev confirms the final list.

### 13.1 Những gì admin setup được trên 1 role / What an admin configures per role

> ⚠️ Cách lưu quyền đã được dev chốt lại ở §17 (1 dòng / role × app: viewScope, isWrite, writeScope, isPrint, isExport). / Superseded by §17.

| # | Mục setup / Setting | Giá trị / Values | Ví dụ / Example |
|---|---|---|---|
| 1 | **Permission** (màn hình + chức năng) | tick từng `module.resource:action` | `tms.trip:view`, `tms.trip:combine` |
| 2 | **Scope** theo từng permission | INTERNAL `OWN / DEPARTMENT / BRANCH / COMPANY`; EXTERNAL `ASSIGNED / PARTNER` | `tms.bill:view` = BRANCH, `tms.bill:update` = OWN |
| 3 | **Field group** (cột nhạy cảm) | tick `view` / `update` theo group | `revenue:view` ✓, `cost:update` ✗ |
| 4 | Thuộc tính role | `category`, `user_types`, `status` | INTERNAL, [EMPLOYEE] |

Màn hình không khai báo permission riêng: thấy màn = có `<resource>:view` (đã bỏ kind `SCREEN`). Action khác `view` tự kéo theo `view` của resource đó trong ma trận.
EN: a screen is visible with `<resource>:view`; ticking any other action auto-ticks that resource's `view`.

### 13.2 Action chuẩn / Standard actions

| Action | Nghĩa / Meaning | Có scope / Scoped |
|---|---|---|
| `view` | xem danh sách + chi tiết, mở màn hình | ✅ |
| `create` | tạo mới (bản ghi mang `company_id`, `department_id`, `created_by_account_id` của người tạo) | — |
| `update` | sửa | ✅ |
| `delete` | xoá (soft delete `storage_state`) | ✅ |
| `export` | xuất Excel / in | ✅ (theo `view`) |
| `import` | nhập Excel hàng loạt | — |

Action nghiệp vụ (bên dưới) đều có scope, trừ khi ghi khác.
EN: business actions are scoped unless stated otherwise.

### 13.3 Module `tms` — vận hành / operations

| Resource | Màn hình / Screen | Action chuẩn | Action nghiệp vụ / Business actions |
|---|---|---|---|
| `tms.order` — Đơn hàng / Bill | Danh sách bill, form order | view create update delete export import | `confirm` xác nhận đơn · `cancel` huỷ · `lock` / `unlock` khoá sửa sau khi chốt · `assign` giao cho điều phối viên |
| `tms.planning` — Kế hoạch | Bảng kế hoạch | view create update delete | `approve` duyệt kế hoạch · `publish` phát hành cho đội xe |
| `tms.trip` — Chuyến | Danh sách chuyến, shipment tree | view create update delete export | `dispatch` điều xe / tài xế · `combine` ghép chuyến · `split` tách chuyến · `start` / `complete` cập nhật trạng thái · `cancel` · `reopen` mở lại chuyến đã xong |
| `tms.tracking` — Theo dõi | Bản đồ, timeline | view | `update_event` nhập mốc (đến / đi / POD) |
| `tms.pod` — Chứng từ giao hàng | ảnh / file POD | view create | `verify` xác nhận POD hợp lệ |
| `tms.cost` — Chi phí chuyến | tab chi phí | view create update delete | `approve` duyệt chi phí · `unapprove` |
| `tms.revenue` — Cước / doanh thu | tab cước | view create update | `approve` chốt cước |
| `tms.invoice` — Hoá đơn / đối soát | đối soát khách hàng, nhà xe | view create export | `issue` phát hành · `cancel` |
| `tms.report` — Báo cáo | các báo cáo | view export | — (mỗi báo cáo 1 resource nếu cần chia nhỏ: `tms.report.revenue:view`) |

### 13.4 Module `fleet` — đội xe / fleet

| Resource | Action chuẩn | Action nghiệp vụ |
|---|---|---|
| `fleet.vehicle` — Xe | view create update delete export import | `deactivate` ngừng hoạt động · `assign_driver` gán tài xế mặc định |
| `fleet.driver` — Tài xế | view create update delete export | `issue_account` cấp / khoá tài khoản app tài xế · `deactivate` |
| `fleet.fleet` — Đội xe | view create update delete | — |
| `fleet.maintenance` — Bảo dưỡng | view create update delete | `approve` |
| `fleet.fuel` — Nhiên liệu | view create update delete | `approve` |

### 13.5 Module `master` — danh mục / master data

| Resource | Action | Ghi chú / Note |
|---|---|---|
| `master.partner` — Đối tác (khách hàng / nhà xe) | view create update delete export | `partner-master`; `merge` gộp đối tác trùng |
| `master.location` — Địa điểm | view create update delete import | |
| `master.route` — Tuyến | view create update delete | |
| `master.unit` — Đơn vị tính | view create update delete | `unit-catalog`; thường chỉ admin |
| `master.price` — Bảng giá | view create update delete | `approve` bảng giá |

### 13.6 Module `core` — quản trị / administration

| Permission | Nghĩa | Scope | assignable |
|---|---|---|---|
| `core.company:view` | xem cây công ty / chi nhánh | ✅ | ✅ |
| `core.company:manage` | tạo / sửa chi nhánh | COMPANY | ✅ |
| `core.department:manage` | tạo / sửa phòng ban, đặt trưởng phòng | ✅ | ✅ |
| `core.member:view` | xem user, nhóm, quyền thực tế | ✅ | ✅ |
| `core.member:manage` | mời / khoá user, gán chi nhánh làm việc + phòng ban | ✅ | ✅ |
| `core.group:manage` | tạo nhóm, thêm / bớt thành viên, gán role cho nhóm | ✅ | ✅ |
| `core.role:manage` | tạo / clone / sửa role CUSTOM | COMPANY | ✅ |
| `core.direct_permission:manage` | cấp quyền trực tiếp (nếu giữ — Q9) | ✅ | ✅ |
| `core.setting:manage` | cấu hình công ty (đánh số, mẫu in…) | COMPANY | ✅ |
| `core.audit:view` | xem nhật ký thao tác | ✅ | ✅ |
| `core.partner_account:manage` | admin đối tác quản user của đối tác mình (Q14) | PARTNER | ✅ (EXTERNAL) |
| `platform.tenant:manage` | tạo tenant, Super Admin đầu tiên | — | ❌ (chỉ platform admin) |

`grant_all` của `SUPER_ADMIN` lấy mọi permission `assignable = true`.
EN: SUPER_ADMIN's grant_all covers every assignable permission.

### 13.7 Field group (cột) / Field groups

> ⚠️ Thay bằng §16: nhóm cột khai báo **theo app**, không dùng chung. / Superseded by §16.

| Field group | Cột ví dụ / Sample columns | Áp cho resource |
|---|---|---|
| `revenue` | cước khách hàng, đơn giá bán, doanh thu, lợi nhuận | order, trip, invoice, report |
| `cost` | cước nhà xe, chi phí chuyến, giá mua | trip, cost, invoice, report |
| `margin` | lợi nhuận, % lãi | trip, report |
| `pii` | SĐT, CCCD, địa chỉ tài xế / người nhận | driver, order, partner |
| `bank` | số tài khoản, MST đối tác | partner, driver |

Mỗi field group có `view` và `update` (vd `tms#revenue:view`). Chưa có `view` → cột trả `null` + `_hiddenFields`; filter / sort / export cột đó bị chặn. Q6 vẫn mở (group dùng chung hay theo resource) — bảng trên giả định **dùng chung**, áp cho nhiều resource.
EN: each field group has view/update; hidden columns come back null and cannot be filtered, sorted or exported. The table assumes global field groups (Q6 still open).

### 13.8 Role mẫu / Sample roles (CUSTOM, admin tạo từ catalog trên)

| Role | Permission chính (scope) | Field group |
|---|---|---|
| `SUPER_ADMIN` (SYSTEM) | grant_all (COMPANY) | tất cả |
| `COMPANY_ADMIN` | `core.*` (COMPANY), `*.view` (COMPANY) | — |
| `BRANCH_ADMIN` | `core.member/group:manage`, `core.member:view` (BRANCH) | — |
| `DIRECTOR` | `*:view`, `*:approve`, `tms.report:*` (COMPANY) | revenue, cost, margin |
| `BRANCH_DIRECTOR` | như DIRECTOR, scope BRANCH | revenue, cost, margin |
| `SALES` | `tms.order:*` (OWN), `master.partner:view/create` (BRANCH), `master.price:view` | revenue |
| `DISPATCH_LEAD` | `tms.order:view` (BRANCH), `tms.trip:*` + `combine/split/reopen` (DEPARTMENT), `tms.planning:approve` | cost |
| `DISPATCHER` | `tms.order:view` (DEPARTMENT), `tms.trip:view/create/update/dispatch/combine` (OWN), `fleet.vehicle:view`, `fleet.driver:view` | — |
| `FLEET_MANAGER` | `fleet.*` (BRANCH) | pii |
| `CHIEF_ACCOUNTANT` | `tms.cost/revenue/invoice:*` + `approve/issue` (BRANCH), `tms.report:*` | revenue, cost, margin, bank |
| `ACCOUNTANT` | `tms.cost/revenue:view/create/update`, `tms.invoice:view/create` (DEPARTMENT) | revenue, cost |
| `VIEWER` | `*:view` (DEPARTMENT) | — |
| `PARTNER_ADMIN` (SYSTEM, EXTERNAL) | `core.partner_account:manage`, `tms.order:view`, `tms.trip:view` (PARTNER) | — |
| `CARRIER_USER` (EXTERNAL) | `tms.trip:view/update_event`, `tms.pod:create` (PARTNER) | cost (cước của mình) |
| `CUSTOMER_USER` (EXTERNAL) | `tms.order:view/create`, `tms.tracking:view` (PARTNER) | revenue (cước của mình) |
| `DRIVER_APP` (SYSTEM) | `tms.trip:view/start/complete`, `tms.tracking:update_event`, `tms.pod:create` (ASSIGNED) | — |

### 13.9 Quy tắc ma trận / Matrix rules
- **MX1** Tick action bất kỳ → tự tick `view` cùng resource; bỏ `view` → bỏ mọi action của resource. EN: actions imply view.
- **MX2** Scope của action không rộng hơn scope `view` cùng resource (sửa được thì phải thấy được). EN: action scope ≤ view scope.
- **MX3** `export` dùng scope của `view` + field group của user (không xuất được cột bị ẩn). EN: export follows view scope and hidden fields.
- **MX4** Permission EXTERNAL chỉ hiện khi role `category = EXTERNAL`; `assignable = false` không bao giờ hiện. EN: matrix filtered by role category.
- **MX5** Ma trận nhóm theo Module → Resource → Action, cột scope dạng dropdown, cột field group ở tab riêng. EN: UI grouping.

### 13.10 Câu hỏi / Questions
- **Q17** Danh sách resource / action nghiệp vụ ở 13.3–13.5 có đúng nghiệp vụ BeeTrans không? Thêm / bớt gì (vd kho bãi, container, hải quan)? EN: confirm the resource and business-action list.
- **Q18** Có tách `fleet` và `master` thành module riêng, hay gộp vào `tms` (`tms.vehicle:update` như §9)? EN: separate modules or all under `tms`?
- **Q19** Báo cáo: 1 quyền chung `tms.report:view` hay mỗi báo cáo 1 quyền? EN: one report permission or one per report?

## 14. Phân tích Scope + loại action (dev hỏi 2026-12-08) / Scope options and action types

### 14.1 Scope — các lựa chọn với cấu trúc hiện tại / Scope options for this structure

Scope = điều kiện WHERE gắn vào truy vấn, quyết định **bản ghi nào** user thấy / sửa được. Mỗi giá trị cần 1 cột trên bản ghi.
EN: scope is a WHERE condition deciding which records a user can see or change; each value needs a column on the record.

**A. Theo cây tổ chức (bậc thang) / Org ladder** — INTERNAL

| Scope | Điều kiện / Condition | Cột cần / Column | Tương đương / Equivalent |
|---|---|---|---|
| `OWN` | bản ghi mình tạo **hoặc** mình phụ trách | `created_by_account_id` (có sẵn), `owner_account_id` (mới) | Dynamics User · Salesforce owner |
| `DEPARTMENT` | phòng ban của bản ghi = phòng ban của user tại chi nhánh làm việc | `department_id` (mới) | Dynamics Business Unit |
| ~~`DEPARTMENT_TREE`~~ | ~~phòng ban + phòng con~~ — **bỏ**: không có phòng con (Q10, dev 2026-12-09) | — | — |
| `BRANCH` | `company_id` = chi nhánh làm việc | `company_id` (có sẵn) | Dynamics BU (chi nhánh) |
| `COMPANY` | mọi chi nhánh của công ty chứa chi nhánh làm việc | `company_id` + `parent_path` | Dynamics Organization |
| `ORGANIZATION` | mọi công ty trong tập đoàn (`company-hierarchy` có type `ORGANIZATION`) | `company_id` + `parent_path` | Salesforce View All |

**B. Ngoài bậc thang / Off-ladder** — không so sánh rộng / hẹp được với bậc thang

| Scope | Điều kiện | Cột cần | Khi nào dùng / When |
|---|---|---|---|
| `GROUP` | bản ghi của thành viên cùng group / giao cho group | `owner_group_id` (mới) | nhóm kiêm nhiệm nhiều phòng (Dynamics team-owned, Odoo sales team) |
| `SUBORDINATE` | bản ghi của người mình quản lý (theo `manager_account_id`) | `owner_account_id` | trưởng nhóm không trùng phòng ban (Dynamics hierarchy security) |
| `SHARED` | bản ghi được chia sẻ riêng cho mình | bảng `security_record_share` | ngoại lệ từng bản ghi (Dynamics Share, Salesforce manual sharing) — phase sau |
| `ATTRIBUTE` | điều kiện theo thuộc tính: khách hàng được giao, tuyến, khu vực, đội xe | bảng gán user ↔ khách hàng / khu vực / đội xe | sales chỉ thấy khách của mình; điều phối theo vùng (Salesforce territory, Samsara tag) — phase sau |

**C. EXTERNAL**

| Scope | Điều kiện | Cột cần |
|---|---|---|
| `ASSIGNED` | bản ghi giao cho account (chuyến của tài xế) | `driver_account_id` / qua `tms_driver` |
| `PARTNER` | bản ghi liên quan đối tác của account; cột theo vai trò đối tác: đơn → `customer_id`, chuyến → `carrier_id` | map resource → cột partner (khai báo trong `PermissionDefinition`) |

**D. Hai cách lưu scope / Two ways to store scope**

| Cách | Mô tả | Merge | Ưu / nhược |
|---|---|---|---|
| D1 **Bậc thang 1 giá trị** | `scope` = 1 enum trên `security_role_permission` | lấy lớn nhất (M5) | đơn giản, dễ hiểu cho admin; không biểu diễn được `GROUP` / `ATTRIBUTE` |
| D2 **Tập điều kiện** | `scopes` = set (vd `{OWN, GROUP}`), WHERE = OR các điều kiện | hợp các tập | linh hoạt; ma trận role phức tạp hơn |

**Đề xuất / Recommendation:** D1 cho phase 1 với bậc `OWN < DEPARTMENT < BRANCH < COMPANY` (+ `ORGANIZATION` nếu tenant có nhiều công ty). `OWN` gồm cả "mình tạo" + "mình phụ trách" (`owner_account_id`). `GROUP`, `SHARED`, `ATTRIBUTE` để phase sau, lúc đó chuyển sang D2 (bậc thang vẫn là 1 phần tử của tập — không phá dữ liệu cũ).
EN: phase 1 uses a single-value ladder; OWN covers creator and owner; GROUP/SHARED/ATTRIBUTE come later by moving to a condition set, which stays backward compatible.

**Quy tắc chung / Common rules**
- Ngoài scope → `NOT_FOUND` (không lộ bản ghi tồn tại). EN: out-of-scope records look non-existent.
- `create`: bản ghi nhận `company_id` = chi nhánh làm việc, `department_id` = phòng của user, `owner_account_id` = user → luôn nằm trong scope `OWN` của người tạo.
- Bản ghi liên kết (chi phí của chuyến, POD) theo scope của bản ghi cha. EN: child records follow their parent's scope.
- Danh mục dùng chung (đối tác, địa điểm, đơn vị tính) mặc định scope `COMPANY`; chỉ dữ liệu giao dịch (đơn, chuyến, chi phí) dùng `OWN` / `DEPARTMENT` / `BRANCH`.

### 14.2 Loại action ngoài read / write / export / Action types beyond read/write/export

Đối chiếu / Reference: Dynamics (Create, Read, Write, Delete, Append, Append To, Assign, Share), Salesforce (Read, Create, Edit, Delete, View All, Modify All + system perms Export, Mass update…), SAP activity (01 tạo, 02 sửa, 03 xem, 06 xoá, 16 thực thi, 43 khoá…), Odoo (read, write, create, unlink).

| Nhóm / Category | Action | Nghĩa / Meaning |
|---|---|---|
| **Dữ liệu / Data** | `view` · `create` · `update` · `delete` | CRUD cơ bản |
| | `restore` | khôi phục bản ghi đã xoá mềm (`storage_state`) |
| | `purge` | xoá hẳn — thường không assignable |
| | `duplicate` | sao chép bản ghi (vd copy đơn) |
| **Hàng loạt / Bulk** | `export` · `import` · `print` | xuất Excel, nhập Excel, in chứng từ |
| | `bulk_update` | sửa nhiều dòng một lần trên grid |
| **Vòng đời / Lifecycle** | `confirm` · `approve` · `reject` · `cancel` | chuyển trạng thái nghiệp vụ |
| | `lock` · `unlock` | khoá sửa sau khi chốt / khoá kỳ |
| | `reopen` | mở lại bản ghi đã hoàn tất |
| **Sở hữu / Ownership** | `assign` | đổi người phụ trách (`owner_account_id`) — Dynamics Assign |
| | `share` | chia sẻ bản ghi cho người ngoài scope (khi có `SHARED`) |
| **Liên kết / Relation** | `attach` | gắn bản ghi con / file (Dynamics Append) — thường gộp vào `update` |
| **Cộng tác / Collaboration** | `comment` · `upload` · `download` | bình luận, tải file đính kèm |
| | `notify` | gửi email / SMS cho khách hàng, tài xế |
| **Lịch sử / Audit** | `history` | xem lịch sử thay đổi của bản ghi |
| **Cấu hình / Config** | `manage_view` | tạo view / bộ lọc **dùng chung** cho mọi người (VGrid favorite public) |
| | `configure` | cấu hình resource (đánh số, mẫu in, trường bắt buộc) |
| **Ngoại lệ / Override** | `override` | vượt kiểm tra nghiệp vụ (vd giá dưới mức tối thiểu, sửa sau khoá) |
| **Hạn mức / Limit** | `approve` + `limit` | duyệt trong hạn mức giá trị (vd chi phí ≤ 10 triệu) — thuộc tính của permission, phase sau |
| **Cột / Field** | `<module>#<field_group>:view` · `:update` | field group (§13.7) |

**Đề xuất cho catalog / Recommendation**
- Phase 1 chỉ cần: `view create update delete export import print` + action vòng đời theo từng resource (`confirm approve reject cancel lock unlock reopen`) + `assign` + `history` + `manage_view`.
- `attach` gộp vào `update`; `download` gộp vào `view`; `comment` gộp vào `view` (ai thấy thì bình luận được) — tránh ma trận quá dày.
- `restore`, `purge`, `override`, hạn mức duyệt, `share` → phase sau.
EN: phase 1 keeps CRUD + export/import/print + per-resource lifecycle actions + assign + history + manage_view; attach/download/comment fold into update/view; the rest comes later.

### 14.3 Câu hỏi / Questions
- **Q20** Bản ghi có "người phụ trách" khác người tạo không (sales phụ trách đơn, điều phối phụ trách chuyến)? → cần `owner_account_id` + action `assign`. EN: do records have an owner distinct from the creator?
- **Q21** Có cần scope `GROUP` / `ATTRIBUTE` (theo khách hàng, tuyến, khu vực, đội xe) ở phase 1 không? EN: are group or attribute scopes needed in phase 1?
- **Q22** Có duyệt theo hạn mức giá trị không? EN: is amount-limited approval needed?

### 14.4 Vì sao `GROUP` chưa nằm trong bậc thang / Why GROUP is not on the ladder (dev hỏi 2026-12-08)

Bậc thang cần **lồng nhau**: mỗi bậc chứa trọn bậc dưới (`OWN ⊂ DEPARTMENT ⊂ BRANCH ⊂ COMPANY`) thì merge "lấy lớn nhất" mới đúng. Group hiện tại không lồng:
- Group nhận thành viên phòng khác (C1, Q8) → bản ghi của group **không nằm trọn** trong 1 phòng ban → không so được `GROUP` với `DEPARTMENT`.
- Group đặt ở tầng Company / Branch (Admin công ty, Giám đốc HPH — §12) là **nhóm phân quyền**, không phải tổ làm việc sở hữu dữ liệu → scope theo group đó vô nghĩa.
- 1 user ở nhiều group → "group của tôi" là nhiều tập.
EN: a ladder needs nesting; groups can span departments, some groups are permission groups not data-owning teams, and users belong to many groups.

**Hai hướng / Two options**

| | G-A: Group lồng trong Department | G-B: Tổ = phòng ban con, Group chỉ để phân quyền (khuyến nghị) |
|---|---|---|
| Cấu trúc | Company → Branch → Department → Group (thành viên **chỉ** từ phòng đó) | Company → Branch → Department → **Tổ** (`core_department.parent_id`); Group tách riêng, chỉ để gán role |
| Bậc thang | `OWN < GROUP < DEPARTMENT < BRANCH < COMPANY` | `OWN < DEPARTMENT < DEPARTMENT_TREE < BRANCH < COMPANY` (user ở tổ thấy tổ; trưởng phòng thấy cả phòng + các tổ) |
| Cột trên bản ghi | `group_id` (group của người tạo; user nhiều group → phải chọn 1 group chính) | chỉ `department_id` (= tổ của người tạo) |
| Q8 | "không" | "có" — group nhận thành viên phòng khác thoải mái |
| Rủi ro | 1 người làm 2 việc ở 2 phòng phải có 2 group; nhóm phân quyền và tổ làm việc bị trộn | thêm cấp phòng con (Q10 = có) |

Khuyến nghị G-B: 1 khái niệm cho 1 việc — **phòng ban / tổ = dữ liệu thuộc về đâu (scope)**, **group = ai được làm gì (role)**. Giống Dynamics (BU cho dữ liệu, team cho role), AD (OU vs security group), Odoo (department vs access group).
EN: recommend G-B — departments/teams decide where data belongs, groups decide who may do what.

- **Q23** Chọn G-A (GROUP là 1 bậc scope, group nằm trọn trong phòng) hay G-B (tổ = phòng con, group chỉ phân quyền)? EN: pick G-A or G-B.
  - ~~Cập nhật 2026-12-09 (AI): Q10 = không phòng con ⇒ G-B bị loại, khuyến nghị G-A.~~ → **Dev chốt 2026-12-09: Q23 = G-B**, kết hợp Q10 ⇒ **G-B phẳng** (không có tổ / phòng con): phòng ban giữ dữ liệu, group chỉ phân quyền. Chi tiết + sơ đồ class: §20. EN: dev chose G-B; combined with Q10 it becomes flat G-B — see §20.

### 14.5 Trưởng nhóm chỉ thấy row của nhóm mình — cách tính / Group lead sees only their group's rows (dev hỏi 2026-12-08)

**Cần 3 thứ / Needs three things**
1. **Biết row thuộc nhóm nào** — 2 cách:

| | R1 Đóng dấu lúc tạo (khuyến nghị) | R2 Tính động theo thành viên |
|---|---|---|
| Cách | bản ghi có cột `group_id`, gán lúc tạo = nhóm chính của người tạo tại chi nhánh làm việc (giống `company_id`, `department_id`) | không có cột; row thuộc nhóm nếu `owner_account_id` là thành viên nhóm **hiện tại** |
| WHERE | `group_id IN (:myGroupIds)` | `owner_account_id IN (SELECT account_id FROM security_group_member WHERE group_id IN (:myGroupIds))` |
| Người chuyển nhóm | row cũ ở lại nhóm cũ (lịch sử đúng); muốn chuyển → action `assign` | row cũ **đi theo người** sang nhóm mới; trưởng nhóm cũ mất, trưởng nhóm mới thấy |
| Tốc độ | index `(company_id, group_id)` | sub-query mỗi lần, chậm hơn khi nhóm lớn |
| Giống | Dynamics owning team, `company_id` hiện tại | Salesforce role hierarchy, Dynamics hierarchy security |

2. **Biết nhóm nào là "nhóm dữ liệu"**: chỉ nhóm làm việc mới đóng dấu row. `security_group.owns_data` (true = tổ / đội làm việc; false = nhóm phân quyền như "Admin HPH"). Mỗi user có tối đa 1 nhóm dữ liệu **chính** / chi nhánh làm việc (`security_group_member.is_primary`) — dùng khi đóng dấu.
3. **Biết ai là trưởng nhóm**: `security_group_member.is_leader`. Quyền "thấy cả nhóm" vẫn đến từ role (`tms.trip:view` scope `GROUP`), `is_leader` chỉ xác định **nhóm nào** áp scope đó.

**Tính toán / Computation** — 1 lần mỗi `(account, chi nhánh làm việc)`, cache cùng permission:
```
ctx.ownId          = account.id
ctx.groupIds       = nhóm owns_data mà user là is_leader tại chi nhánh Y     -- scope GROUP
ctx.departmentIds  = phòng ban của user tại Y (không có phòng con — Q10)      -- scope DEPARTMENT
ctx.branchId       = Y ; ctx.companyIds = cây con của công ty chứa Y
perm[tms.trip:view] = GROUP     -- merge: lấy lớn nhất OWN < GROUP < DEPARTMENT < BRANCH < COMPANY
```
WHERE sinh ra cho `tms.trip:view` scope `GROUP`:
```sql
WHERE trip.company_id = :branchId
  AND ( trip.group_id IN (:groupIds)            -- row của nhóm mình lãnh đạo
     OR trip.owner_account_id = :ownId          -- luôn gồm OWN
     OR trip.created_by_account_id = :ownId )
```
- Thành viên thường (role scope `OWN`) → chỉ 2 dòng OR cuối. EN: members see only their own rows.
- Nếu thành viên cũng cần thấy cả nhóm → dùng `is_member` thay `is_leader` khi tính `ctx.groupIds` (cấu hình theo scope: `GROUP_LED` vs `GROUP_MEMBER`, Q24).
- Bản ghi con (chi phí, POD) theo `group_id` của chuyến cha.

**Vị trí trong bậc thang / Ladder position**: chỉ đúng `OWN < GROUP < DEPARTMENT` khi nhóm dữ liệu **nằm trọn trong 1 phòng** (G-A). Nếu nhóm trải nhiều phòng → `GROUP` là điều kiện ngoài thang, merge = OR các điều kiện (D2).

**Trường hợp biên / Edge cases**
| Tình huống | R1 xử lý |
|---|---|
| User ở 2 nhóm dữ liệu | đóng dấu theo nhóm `is_primary`; UI cho chọn nhóm khi tạo nếu có quyền |
| User chưa có nhóm | `group_id = NULL` → chỉ thấy qua OWN / DEPARTMENT trở lên |
| Trưởng nhóm lãnh đạo 2 nhóm | `ctx.groupIds` có 2 phần tử |
| Đổi trưởng nhóm | đổi `is_leader` → evict cache, trưởng mới thấy ngay mọi row của nhóm |
| Giải thể nhóm | row giữ `group_id` cũ; admin `assign` sang nhóm khác hoặc chỉ cấp DEPARTMENT+ thấy |

EN: stamp `group_id` on create (R1), mark data-owning groups and leaders, compute the leader's group ids once per session and add `group_id IN (...) OR own` to the query.

- **Q24** Thành viên thường có cần thấy row của cả nhóm không, hay chỉ trưởng nhóm? EN: should ordinary members also see the whole group's rows?
- **Q25** Người chuyển nhóm: row cũ ở lại nhóm cũ (R1) hay đi theo người (R2)? EN: do old rows stay with the old group or follow the person?

### 14.6 Bản ghi cần những cột nào / Which columns a record needs (dev hỏi 2026-12-08)

| Cột | Dùng cho scope | Bắt buộc? |
|---|---|---|
| `company_id` (có sẵn `CompanyEntity`) | BRANCH, COMPANY, ORGANIZATION | ✅ luôn |
| `owner_account_id` | OWN | ✅ — hoặc dùng `created_by_account_id` có sẵn nếu không có "người phụ trách" khác người tạo (Q20) |
| `group_id` | GROUP | ✅ nếu dùng scope GROUP |
| `department_id` | DEPARTMENT | tuỳ — xem dưới |

**Bỏ `department_id` được không? / Can department_id be dropped?** Chỉ khi **cả 3** điều kiện đúng:
1. Nhóm nằm trọn trong 1 phòng ban (G-A) → `security_group.department_id` suy ra phòng ban của row.
2. Mọi user tạo dữ liệu đều có nhóm dữ liệu chính → `group_id` không bao giờ NULL.
3. Nhóm không bao giờ chuyển sang phòng khác (nếu chuyển, row cũ "đổi phòng" theo).
Khi đó scope DEPARTMENT = `group_id IN (:groupIdsOfMyDepartment)` (tính sẵn trong ctx).
EN: department_id can be derived from group_id only if groups sit in one department, every creator has a primary group, and groups never move departments.

**Khuyến nghị: giữ đủ 4 cột** / Recommendation: keep all four.
- Mỗi scope có cột riêng → không phụ thuộc quy tắc nhóm (G-A / G-B, Q8 đổi sau cũng không phải migrate dữ liệu).
- User chưa có nhóm vẫn có phòng ban → trưởng phòng vẫn thấy.
- Lịch sử ổn định: tái cơ cấu nhóm không làm row "đổi phòng".
- Báo cáo theo phòng ban không cần join.
- Tiền lệ: Dynamics lưu cả `ownerid`, `owningteam`, `owningbusinessunit` trên mọi bản ghi.
EN: one column per scope keeps scopes independent of group rules, survives users without groups and reorganisations, and matches Dynamics.

**Cách triển khai / Implementation**
- Base class mới `OwnedEntity extends CompanyEntity` (`owner_account_id`, `department_id`, `group_id`), `AuditEntityListener` tự điền lúc tạo từ ctx (chi nhánh làm việc, phòng ban, nhóm chính); `assign` đổi `owner_account_id` và cập nhật `department_id` / `group_id` theo người mới.
- Chỉ dữ liệu giao dịch (đơn, chuyến, chi phí, hoá đơn) kế thừa `OwnedEntity`. Danh mục (đối tác, địa điểm, đơn vị tính) giữ `CompanyEntity` (scope COMPANY).
- Bản ghi con (chi phí, POD) không cần 4 cột — lấy theo bản ghi cha.
- Index `(company_id, department_id)`, `(company_id, group_id)`, `(company_id, owner_account_id)`.

### 14.7 User có bắt buộc thuộc group không / Must every user belong to a group? (dev hỏi 2026-12-08)

Role chỉ gán cho group (C3) → **không có group = không có quyền**. Nhưng cần tách 2 câu hỏi:
EN: roles are only assigned to groups, so no group means no permissions; two separate questions follow.

**(1) Truy cập app / App access — CÓ, bắt buộc ≥ 1 group**
- Đăng nhập Keycloak vẫn được, nhưng tại chi nhánh làm việc Y user không có group nào áp tại Y (group của Y hoặc group tầng công ty) → quyền rỗng → FE hiện trang "Chưa được phân quyền, liên hệ quản trị"; RPC trả `PERMISSION_DENIED`.
- Giống Dynamics ("user không có security role không vào được app"), Salesforce (profile bắt buộc).
- Thứ tự điều kiện: membership chi nhánh (`core_account_company` ACTIVE) → ≥ 1 group áp tại chi nhánh đó → quyền.
- UI Thành viên: thêm user vào chi nhánh **phải chọn ít nhất 1 group**; gỡ group cuối cùng → cảnh báo "user sẽ mất truy cập".
EN: access requires branch membership plus at least one group at that branch; the member UI enforces picking a group.

**(2) Tạo dữ liệu / Creating data — cần group dữ liệu chính, không phải group bất kỳ**
- Quyền `create` đến từ group bất kỳ (kể cả nhóm phân quyền "Giám đốc HPH").
- `group_id` của row cần **group dữ liệu chính** (`owns_data = true`, `is_primary`). Giám đốc / admin thường chỉ ở nhóm phân quyền → không có group dữ liệu.

| Phương án | Cách | Hệ quả |
|---|---|---|
| T1 Bắt buộc | tạo row mà không có group dữ liệu chính → lỗi `MEMBER_NO_PRIMARY_GROUP` | `group_id` luôn có; giám đốc muốn tạo đơn phải vào 1 tổ |
| T2 Cho phép NULL (khuyến nghị) | `group_id = NULL`; row vẫn thấy qua OWN, DEPARTMENT trở lên | linh hoạt; trưởng nhóm không thấy row đó (đúng — row không thuộc nhóm nào) |
| T3 Bỏ `owns_data` | mọi group đều là group dữ liệu | đơn giản nhưng row của giám đốc gắn vào nhóm "Giám đốc HPH", lẫn khái niệm |

Khuyến nghị T2 + kiểm tra ở UI: user có quyền `create` trên dữ liệu giao dịch mà chưa có group dữ liệu chính → cảnh báo khi admin lưu thành viên (không chặn). Vì `group_id` có thể NULL → giữ `department_id` riêng (§14.6) là cần thiết.
EN: recommend allowing NULL group_id with an admin-side warning; this is another reason to keep department_id.

**Ngoại lệ không qua group / Exceptions**
| Account | Lấy role từ đâu |
|---|---|
| Super Admin đầu tiên | lúc tạo tenant, seed group "Super Admin" + thành viên |
| Platform admin (`tms-platform-admin`) | bypass, không cần group |
| DRIVER | role SYSTEM `DRIVER_APP` **gán ngầm theo `user_type`**, không group (§11.7 B) |
| EXTERNAL partner | group của đối tác (`security_group.partner_id`), do `PARTNER_ADMIN` quản (Q14) |

- **Q26** Chọn T1 (bắt buộc group dữ liệu khi tạo) hay T2 (cho NULL, chỉ cảnh báo)? EN: strict or nullable group on create?

## 15. Quyền read / write: lưu ở đâu, tính thế nào / Read & write permissions: storage and computation (dev hỏi 2026-12-08)

> ⚠️ Bảng quyền + merge thay bằng §17; phần cache / ScopeContext / WHERE theo scope vẫn dùng. / Storage and merge superseded by §17.

### 15.1 Lưu ở đâu / Where it is stored

| Tầng | Nơi lưu | Nội dung | Ai ghi |
|---|---|---|---|
| 1. Định nghĩa | **code** `PermissionDefinition` → sync vào `security_permission` | `tms.trip:view`, `tms.trip:update`… + map cột scope của resource (owner / department / group / company / partner column) | dev (code), sync lúc khởi động |
| 2. Role | `security_role` + `security_role_permission (role_id, permission_id, scope)` | role nào có quyền gì, **scope bao nhiêu** | admin (ma trận role) |
| 3. Gán | `security_group_role`, `security_group_member (is_primary, is_leader)`, `core_account_company (department_id)`, (`security_direct_permission` — Q9) | ai thuộc nhóm nào, nhóm có role nào | admin (màn Thành viên / Nhóm) |
| 4. Kết quả | **cache backend** `permissions` key `(accountId, branchId)` | `EffectivePermissions` đã merge | hệ thống tính |
| 5. Bản sao FE | RPC `getMyPermissions` → state FE | để ẩn menu / nút; **không** dùng để bảo mật | hệ thống |

Không đưa quyền vào JWT: đổi quyền phải có hiệu lực ngay (evict cache), và quyền thay đổi theo chi nhánh làm việc.
EN: DB is the source of truth, the backend cache holds the merged result per (account, working branch), the FE copy is for UI only; nothing goes into the JWT.

Ví dụ dữ liệu / Sample rows `security_role_permission`:
```
role          permission          scope
DISPATCHER    tms.trip:view       DEPARTMENT
DISPATCHER    tms.trip:update     OWN
DISPATCHER    tms.trip:combine    OWN
DISPATCH_LEAD tms.trip:view       BRANCH
DISPATCH_LEAD tms.trip:update     DEPARTMENT
```

### 15.2 Tính quyền hiệu lực / Computing effective permissions

Chạy khi request đầu tiên của `(account, chi nhánh Y)` (cache miss), `PermissionLoader.load`:
```sql
-- 1 truy vấn: mọi role của mọi group user thuộc, áp tại Y
SELECT rp.permission_id, MAX(scope_rank(rp.scope)) AS scope_rank
FROM security_group_member gm
JOIN security_group g        ON g.id = gm.group_id AND g.status = 'ACTIVE'
JOIN security_group_role gr  ON gr.group_id = g.id
JOIN security_role r         ON r.id = gr.role_id AND r.status = 'ACTIVE'
JOIN security_role_permission rp ON rp.role_id = r.id
JOIN security_permission p   ON p.id = rp.permission_id AND p.deprecated = false
WHERE gm.account_id = :accountId
  AND (g.company_id = :branchId OR g.company_id = :companyOfBranch)   -- group của chi nhánh hoặc tầng công ty
GROUP BY rp.permission_id
-- UNION quyền trực tiếp (Q9); role grant_all → mọi permission assignable, scope COMPANY
```
`scope_rank`: OWN=1, GROUP=2, DEPARTMENT=3, BRANCH=4, COMPANY=5 → **MAX = lấy scope rộng nhất** (M5).

Kèm ngữ cảnh scope (tính 1 lần):
```java
record EffectivePermissions(
    Map<String, Scope> permissions,   // "tms.trip:view" -> BRANCH
    Set<String> fieldGroups,          // "revenue", "pii"
    ScopeContext ctx) {}
record ScopeContext(String accountId, String branchId, List<String> companyIds,
                    List<String> departmentIds, List<String> groupIds /* is_leader, owns_data */) {}
```
Thay `ClientContext.permissions: Set<String>` (hiện tại, `ClientContext.java:17`) bằng `EffectivePermissions`; `hasPermission(p)` giữ nguyên, thêm `scopeOf(p)`.
EN: one query unions every role of every group applying at the branch, takes the max scope per permission, and caches it with the scope context.

### 15.3 Read — kiểm tra thế nào / How read is enforced

| Bước | Ở đâu | Làm gì |
|---|---|---|
| 1 | `RpcDispatcher` | `@RpcMethod(permission = "tms.trip:view")` → không có → `PERMISSION_DENIED` |
| 2 | search / `getById` / export (`SqlBuilder`, Groovy SQL) | `ScopeFilter.apply(query, "tms.trip:view")` thêm WHERE theo `scopeOf` |
| 3 | kết quả | cột thuộc field group không có quyền → `null` + `_hiddenFields` |

WHERE theo scope (cột lấy từ map cột của resource):
```
OWN        → (owner_account_id = :me OR created_by_account_id = :me)
GROUP      → group_id IN (:groupIds) OR <OWN>
DEPARTMENT → department_id IN (:departmentIds) OR <OWN>
BRANCH     → company_id = :branchId
COMPANY    → company_id IN (:companyIds)
```
`getById` ngoài scope → `NOT_FOUND`.

### 15.4 Write — kiểm tra thế nào / How write is enforced

| Thao tác | Kiểm tra |
|---|---|
| `create` | có `tms.trip:create` → lưu; `AuditEntityListener` đóng dấu `company_id = Y`, `department_id`, `group_id`, `owner_account_id = me` → row luôn nằm trong scope của người tạo |
| `update` / `delete` / action nghiệp vụ (`combine`, `approve`…) | có permission → **nạp row cũ kèm WHERE scope của chính action đó** (`scopeOf("tms.trip:update")`, không phải scope `view`) → không thấy → `NOT_FOUND`; thấy → lưu |
| sửa cột phạm vi (`company_id`, `department_id`, `group_id`, `owner_account_id`) | client không sửa trực tiếp; chỉ qua action `assign`, người nhận mới phải nằm trong scope `assign` của actor |
| field group | cột `revenue` không có `revenue:update` → bỏ qua giá trị gửi lên |
| hàng loạt (`bulk_update`, `delete` nhiều id) | áp scope cho cả tập: `UPDATE … WHERE id IN (:ids) AND <scope>`; số dòng ≠ số id → báo lỗi, rollback |

Ví dụ DISPATCHER (bảng 15.1): **thấy** mọi chuyến của phòng (`view` DEPARTMENT) nhưng chỉ **sửa / ghép** chuyến của mình (`update`, `combine` OWN). Merge với role khác có `tms.trip:update` BRANCH → sửa được cả chi nhánh.
EN: writes check the action's own scope against the stored row; scope columns change only via assign; bulk writes apply scope to the whole set.

### 15.5 Vòng đời cache / Cache lifecycle
- Key `(accountId, branchId)`, TTL 5' (như hiện tại).
- Evict toàn bộ khi ghi: role, role-permission, group, group-member, group-role, account-company, quyền trực tiếp, sync catalog.
- FE gọi lại `getMyPermissions` khi đổi chi nhánh làm việc hoặc nhận lỗi `PERMISSION_DENIED`.

## 16. Phân quyền cột — dev chốt lại (2026-12-08) / Column permissions — dev correction

> **Thay thế** §3.7 (đề xuất 2), §13.1 mục 3, §13.7 (field group dùng chung), §15.1 / §15.3 phần field group. Trả lời **Q6**: field group **theo app**, không dùng chung.
> EN: supersedes the earlier field-group parts; answers Q6 — field groups are per app.

### 16.1 Dev chốt / Dev decision
1. Role được xây bằng cách **thêm app** vào role; với mỗi app: action + scope (bắt buộc) và **nhóm cột (tuỳ chọn)**.
2. Nhóm cột **được khai báo theo bảng của từng app** (vd app `tms.trip` có `revenue`, `cost`; app `tms.order` có `revenue` riêng). Không có danh sách nhóm cột chung.
3. App **có khai báo** nhóm cột → cột trong nhóm **ẩn mặc định**, role phải được cấp nhóm đó mới xem được. Cột không thuộc nhóm nào → ai xem được app thì thấy. App **không khai báo** → phần nhóm cột không hiện trong role.
4. Quyền nhóm cột **chạy độc lập** với action và scope: không có scope, không suy ra từ `view` / `update`, không kéo theo action nào.
EN: a role is built by adding apps; per app: actions + scope (required) and optional column groups. Column groups are declared per app table, hidden by default once declared, and evaluated independently of actions and scope.

### 16.2 Cấu trúc role / Role structure
```
Role DISPATCHER
├── App tms.order   actions: view(DEPARTMENT)                 cột: —  (app có nhóm revenue → ẩn)
├── App tms.trip    actions: view(DEPARTMENT) update(OWN) combine(OWN)
│                   cột: ☑ cost   ☐ revenue   ☐ margin
└── App fleet.driver actions: view(BRANCH)                    cột: ☐ pii
```

### 16.3 Khai báo nhóm cột theo app / Declaring column groups per app (code)
```java
AppDefinition.of("tms.trip", "Chuyến")
  .actions(VIEW, CREATE, UPDATE, DELETE, EXPORT, "combine", "split", "dispatch")
  .fieldGroup("revenue", "Doanh thu", "freight_sell", "sell_unit_price", "revenue_total")
  .fieldGroup("cost",    "Chi phí",   "freight_buy", "trip_cost_total")
  .fieldGroup("margin",  "Lợi nhuận", "margin", "margin_pct");
```
Sync lúc khởi động như permission (§3.1): nhóm bỏ khỏi code → `deprecated`. Cột khai báo nhưng không có trong bảng / Groovy SQL của app → app không khởi động (fail-fast).
EN: declared in code next to the app, synced at startup, fail-fast on unknown columns.

### 16.4 Lưu trữ / Storage
| Bảng | Cột | Ghi chú |
|---|---|---|
| `security_field_group` | `app_id`, `code`, `label`, `columns` (jsonb), `deprecated` | PK `(app_id, code)`; sync từ code |
| `security_role_field_group` | `role_id`, `app_id`, `field_group_code` | có dòng = role được xem nhóm cột đó; FK `security_field_group` |
| `security_role_permission` | giữ nguyên (action + scope) | không chứa quyền cột nữa — bỏ `kind = FIELD` |

### 16.5 Tính quyền cột / Computing column visibility
```sql
SELECT DISTINCT rfg.app_id, rfg.field_group_code
FROM <các role của user tại chi nhánh Y — cùng nguồn §15.2>
JOIN security_role_field_group rfg ON rfg.role_id = r.id
JOIN security_field_group fg ON fg.app_id = rfg.app_id AND fg.code = rfg.field_group_code AND NOT fg.deprecated
```
- Kết quả: `Map<appId, Set<fieldGroup>>` trong `EffectivePermissions` (thay `Set<String> fieldGroups` ở §15.2).
- **Merge = hợp độc lập**: role nào cấp nhóm cột → thấy, **không cần** role đó cũng là role cho `view` app (vd role A cho `tms.trip:view`, role B chỉ cấp cột `revenue` của `tms.trip` → user thấy chuyến + cột revenue).
- Không có scope: được xem nhóm cột → xem trên **mọi** row mà user xem được.
- Cột ẩn của app = ∪ cột của các nhóm khai báo − ∪ cột của các nhóm được cấp. (1 cột nằm ở 2 nhóm → chỉ cần 1 nhóm được cấp.)
EN: column grants are unioned independently of which role grants view; no scope; hidden columns = declared minus granted.

### 16.6 Thực thi / Enforcement
| Chỗ | Xử lý |
|---|---|
| search / getById / export của app | cột ẩn → bỏ khỏi SELECT (hoặc `null`) + trả `_hiddenFields` |
| filter / sort / group by | theo cột ẩn → bỏ qua / báo lỗi (tránh suy ra giá trị) |
| create / update | giá trị cột ẩn gửi lên → bỏ qua, giữ giá trị cũ |
| FE VGrid / form | ẩn cột có trong `_hiddenFields` (không hiện "***") |
| Role editor | khi thêm app vào role, nếu app có nhóm cột → hiện thêm mục "Nhóm cột" với checkbox, mặc định bỏ tick |

### 16.7 Câu hỏi / Questions
- **Q27** Nhóm cột chỉ có "xem" (xem được thì sửa được nếu có `update`), hay tách "xem" / "sửa" riêng? EN: view only, or separate view/edit per column group?
- **Q28** Cột ẩn: bỏ hẳn khỏi grid, hay hiện cột với giá trị "***"? (đề xuất: bỏ hẳn) EN: drop the column or show "***"?

## 17. Quyền theo app — dev chốt (2026-12-08) / Per-app access — dev decision

> **Thay thế** cách lưu "mỗi action 1 permission + scope" ở §13.1–§13.2, §13.9, §15.1–§15.4. Quyền giờ là **1 dòng / (role, app)**. Nhóm cột giữ nguyên §16.
> EN: replaces per-action permission rows; access is now one row per (role, app). Column groups stay as §16.

### 17.1 Cấu trúc / Structure
| Thuộc tính | Kiểu | Ý nghĩa |
|---|---|---|
| `viewScope` | `OWN \| GROUP \| DEPARTMENT \| BRANCH \| COMPANY \| ORGANIZATION` | phạm vi row được xem; có app trong role = có xem |
| `isWrite` | boolean | được tạo / sửa / xoá |
| `writeScope` | như trên, **chỉ khi `isWrite`** | phạm vi row được sửa / xoá |
| `isPrint` | boolean | được in |
| `isExport` | boolean | được xuất Excel |
| nhóm cột | tuỳ chọn (§16) | cột được xem |

**Ràng buộc / Constraint:** `writeScope ≤ viewScope` (không sửa được row mình không thấy). `isWrite = false` ⇔ `writeScope = NULL`.
Thứ tự / Order: `OWN(1) < GROUP(2) < DEPARTMENT(3) < BRANCH(4) < COMPANY(5) < ORGANIZATION(6)`.

> ⚠️ **2026-12-09 — G-B phẳng (§20): bỏ `GROUP` khỏi thang** → `OWN(1) < DEPARTMENT(2) < BRANCH(3) < COMPANY(4) < ORGANIZATION(5)`. Đoạn dưới giữ lại để tra lịch sử. / EN: GROUP removed from the ladder by §20; paragraph below kept for history.

Hệ quả: `GROUP` nằm trong bậc thang giữa OWN và DEPARTMENT → nhóm dữ liệu phải **nằm trọn trong 1 phòng ban** (hướng G-A §14.4) thì so sánh mới đúng → trả lời Q23 = G-A (cần dev xác nhận Q8 = group không nhận thành viên phòng khác, ít nhất với nhóm dữ liệu `owns_data`).
EN: GROUP sits on the ladder, which implies data groups nest inside one department (G-A).

`print` / `export` dùng `viewScope` (in / xuất được những gì xem được) và áp ẩn cột §16.

### 17.2 Lưu trữ / Storage
```
security_role_app
  role_id      FK security_role
  app_id       FK security_app (khai báo trong code, sync — §16.3 AppDefinition)
  view_scope   VARCHAR(20) NOT NULL
  is_write     BOOLEAN NOT NULL DEFAULT false
  write_scope  VARCHAR(20) NULL
  is_print     BOOLEAN NOT NULL DEFAULT false
  is_export    BOOLEAN NOT NULL DEFAULT false
  PK (role_id, app_id)
  CHECK (is_write = (write_scope IS NOT NULL))
  CHECK (write_scope IS NULL OR scope_rank(write_scope) <= scope_rank(view_scope))
security_role_field_group (role_id, app_id, field_group_code)    -- §16, cần dòng security_role_app tương ứng? → không (độc lập, §16.5)
```
`security_role_permission` + catalog `module.resource:action` → thay bằng `security_app` + `security_role_app`.

### 17.3 Merge nhiều group / role — lấy cao nhất từng thuộc tính / Merge — highest per attribute
> ⚠️ Cách merge giữ nguyên, nhưng kết quả được tính sẵn và lưu vào `security_account_app_permission` (§18), không join lúc request. / Merge rules kept; result is stored per account (§18).
Nguồn: mọi role của mọi group account thuộc, áp tại chi nhánh làm việc Y (group của Y + group tầng công ty), role `ACTIVE`.

| Thuộc tính | Merge |
|---|---|
| `viewScope` | MAX |
| `isWrite` | OR |
| `writeScope` | MAX trên các role có `isWrite` |
| `isPrint`, `isExport` | OR |
| nhóm cột | hợp (§16.5) |

```sql
SELECT ra.app_id,
       MAX(scope_rank(ra.view_scope))                                   AS view_rank,
       BOOL_OR(ra.is_write)                                             AS is_write,
       MAX(CASE WHEN ra.is_write THEN scope_rank(ra.write_scope) END)   AS write_rank,
       BOOL_OR(ra.is_print)                                             AS is_print,
       BOOL_OR(ra.is_export)                                            AS is_export
FROM security_group_member gm
JOIN security_group g      ON g.id = gm.group_id AND g.status = 'ACTIVE'
                          AND g.company_id IN (:branchId, :companyOfBranch)
JOIN security_group_role gr ON gr.group_id = g.id
JOIN security_role r       ON r.id = gr.role_id AND r.status = 'ACTIVE'
JOIN security_role_app ra  ON ra.role_id = r.id
WHERE gm.account_id = :accountId
GROUP BY ra.app_id
```
Ràng buộc vẫn đúng sau merge: mỗi role có `write_i ≤ view_i ≤ MAX(view)` ⇒ `MAX(write) ≤ MAX(view)`.
`SUPER_ADMIN` (grant_all) → mọi app: view/write `ORGANIZATION` (hoặc `COMPANY` nếu tenant 1 công ty), print, export, mọi nhóm cột.

Ví dụ / Example — user thuộc 2 group:
| Nguồn | view | write | print | export |
|---|---|---|---|---|
| Group "Điều phối viên" → DISPATCHER (`tms.trip`) | DEPARTMENT | OWN | ✗ | ✗ |
| Group "Báo cáo HPH" → REPORTER (`tms.trip`) | BRANCH | — | ✓ | ✓ |
| **Hiệu lực** | **BRANCH** | **OWN** | **✓** | **✓** |

Kết quả cache: `Map<appId, AppAccess(viewScope, writeScope?, print, export, Set<fieldGroup>)>` + `ScopeContext` (§15.2), key `(account, Y)`.

### 17.4 Thực thi / Enforcement
| Thao tác | Kiểm tra |
|---|---|
| mở app / search / getById | có `AppAccess` cho app; WHERE theo `viewScope` (§15.3) |
| create | `isWrite`; row đóng dấu theo người tạo → luôn trong `writeScope` |
| update / delete | `isWrite`; nạp row với WHERE theo **`writeScope`** → không thấy → `NOT_FOUND` / `PERMISSION_DENIED` |
| print / export | `isPrint` / `isExport`; dữ liệu theo `viewScope`, bỏ cột ẩn |
RPC khai báo app + loại quyền: `@RpcMethod(app = "tms.trip", access = WRITE)` (`READ | WRITE | PRINT | EXPORT`). App không khai báo trong code → fail-fast.

### 17.5 Câu hỏi / Questions
- **Q29** Action nghiệp vụ (ghép chuyến, duyệt chi phí, huỷ đơn, khoá) tính vào `isWrite`, hay cần thêm cờ riêng (vd `isApprove`) / danh sách action tuỳ chọn theo app? EN: are business actions covered by isWrite?
- **Q30** `isWrite` gồm cả tạo + sửa + xoá, hay tách `isDelete` riêng? EN: does write include delete?
- **Q31** Account EXTERNAL (đối tác, tài xế) dùng scope riêng `ASSIGNED` / `PARTNER` (§11.6) — giữ ngoài bậc thang này? EN: keep external scopes separate?

## 18. Role = template, quyền lưu theo account (dev chốt 2026-12-08) / Role as template, permissions stored per account

> **Thay** §17.3 (tính quyền lúc request bằng join group → role). Role chỉ là **mẫu**; quyền thực tế được **tính sẵn và lưu** vào `security_account_app_permission` (extends `CompanyEntity` → `company_id` = công ty / chi nhánh mà quyền có hiệu lực). Kiểm tra quyền chỉ đọc bảng này.
> EN: roles are templates only; effective access is computed ahead and stored per account and company; enforcement reads only this table.

### 18.1 Tham chiếu of1-platform / of1-platform reference
of1-platform làm đúng mẫu này: `UserAppFeatureTemplate` (role type × app: capability, dataScope) → `UserAppFeature` (company × account × app, `sourceRoleTypeId`). `applyTemplateAppsToUser` ghi đè từ 1 role; row `sourceRoleTypeId = null` = quyền thêm tay, không bị template đè (`UserAppFeatureTemplateLogic.java:79-131`).
Khác ở tmsv2: account nhận **nhiều** template (qua nhiều group) → **merge lấy cao nhất** trước khi ghi, không ghi đè theo template cuối.
EN: same pattern as of1-platform's UserAppFeature; tmsv2 merges several templates instead of overwriting with the last one.

### 18.2 Bảng / Tables
```
security_role                (template)  id, code, name, role_type SYSTEM|CUSTOM, company_id, status
security_role_app            (template)  role_id, app_id, view_scope, is_write, write_scope, is_print, is_export
security_role_field_group    (template)  role_id, app_id, field_group_code

security_account_app_permission  extends CompanyEntity   ← nguồn duy nhất khi kiểm tra quyền
  id
  company_id      -- công ty / chi nhánh quyền có hiệu lực
  account_id
  app_id
  view_scope      OWN|GROUP|DEPARTMENT|BRANCH|COMPANY|ORGANIZATION
  is_write, write_scope, is_print, is_export
  field_groups    VARCHAR[]          -- nhóm cột được xem (§16)
  source          TEMPLATE | CUSTOM  -- CUSTOM = admin sửa tay, tính lại không đè
  source_role_ids VARCHAR[]          -- template nào đã góp vào (giải thích "quyền đến từ đâu")
  + created_by, modified_by, modified_time, version (PersistableEntity)
  UNIQUE (company_id, account_id, app_id)
  CHECK (is_write = (write_scope IS NOT NULL)), CHECK rank(write_scope) <= rank(view_scope)
```
`security_group_role` giữ: group là cách **áp template cho nhiều account** cùng lúc.

### 18.3 Tính và ghi / Compute and store
`AccountPermissionCalculator.recompute(accountId, companyId)`:
1. Lấy mọi template áp cho account tại `companyId`: role của các group account thuộc (group có `company_id = companyId`).
2. Merge theo app — lấy cao nhất từng thuộc tính (MAX scope, OR cờ, hợp field group) như §17.3.
3. Ghi vào `security_account_app_permission`:
   - app có trong kết quả, row chưa có → INSERT `source = TEMPLATE`.
   - row `TEMPLATE` → UPDATE giá trị mới + `source_role_ids`.
   - row `TEMPLATE` mà app không còn trong template nào → DELETE.
   - row `CUSTOM` → **không động**.
4. Evict cache `(account, *)`.

**Khi nào chạy / Triggers**
| Sự kiện | Chạy recompute cho |
|---|---|
| thêm / gỡ account khỏi group | account đó, company của group |
| thêm / gỡ role khỏi group | mọi thành viên group |
| sửa template (role) | **không tự chạy** — đúng nghĩa template; UI hiện "N account đang dùng template này, khác bản mới" + nút **Đồng bộ** (Q33) |
| admin sửa tay quyền 1 account | row → `CUSTOM`; nút **Khôi phục theo template** → về `TEMPLATE` + recompute |
| thêm app mới vào code | không tự cấp; `SUPER_ADMIN` có nút đồng bộ / hoặc grant_all tính khi recompute |

### 18.4 Đọc khi kiểm tra / Reading at enforcement
```sql
SELECT app_id, view_scope, is_write, write_scope, is_print, is_export, field_groups
FROM security_account_app_permission
WHERE account_id = :accountId AND company_id = :branchId
```
- 1 bảng, không join → nhanh; cache `(account, branch)` như cũ.
- Group / role tầng công ty (áp mọi chi nhánh): 2 cách (Q34)
  - **E1 (khuyến nghị)** ghi row với `company_id` = công ty; khi đọc lấy `company_id IN (:branchId, :companyOfBranch)` rồi merge MAX trong code → thêm chi nhánh mới không phải ghi lại.
  - E2 nhân bản row cho từng chi nhánh → đọc đúng 1 `company_id`, nhưng mở chi nhánh mới phải recompute.
- Kiểm tra READ / WRITE / PRINT / EXPORT + WHERE scope giữ nguyên §17.4, §15.3.

### 18.5 Ưu / nhược / Trade-offs
| Ưu | Nhược |
|---|---|
| Kiểm tra quyền đọc 1 bảng, đơn giản, nhanh | dữ liệu lặp (account × app × company) — vài nghìn row, chấp nhận |
| Admin thấy chính xác account có gì; sửa riêng từng account được (`CUSTOM`) | phải giữ đồng bộ khi group / role đổi (recompute) |
| Sửa template không âm thầm đổi quyền đang chạy (giống clone-and-diverge) | template sửa xong phải bấm Đồng bộ |
| Audit dễ: `modified_by`, `source_role_ids` | |

### 18.6 Chống leo thang / Anti-escalation
Admin chỉ cấp / sửa (tay hoặc qua template) giá trị ≤ quyền của chính mình **trên cùng app, cùng company**, so từng thuộc tính: `view_scope`, `write_scope`, các cờ, field group.

### 18.7 Câu hỏi / Questions
- **Q32** Có cho admin **sửa tay quyền từng account** (`CUSTOM`) không, hay chỉ qua template? EN: allow per-account manual edits?
- **Q33** Sửa template: chỉ đồng bộ khi bấm nút (đề xuất), hay tự đồng bộ cho mọi account đang dùng? EN: manual or automatic propagation of template edits?
- **Q34** Quyền tầng công ty: E1 lưu 1 row ở công ty, chi nhánh kế thừa khi đọc (đề xuất), hay E2 nhân bản row từng chi nhánh? EN: inherit company-level rows or duplicate per branch?
- **Q35** Ngoài group, có cho **áp template trực tiếp** cho 1 account (không qua group) không? EN: can a template be applied to an account directly?

### 18.8 Đánh giá: có nên thiết kế như vậy? / Assessment: is this the right design? (dev hỏi 2026-12-08)

**Kết luận / Verdict:** **Nên, nhưng thêm 4 điều kiện.** Lưu quyền theo account (materialize) là mẫu đã có tiền lệ — SAP PFCG (role → sinh profile → so khớp user master bằng PFUD), of1-platform (`UserAppFeature`). Rủi ro chính không nằm ở hiệu năng mà ở **thu hồi quyền** (quyền cũ còn sót lại).
EN: yes, with 4 guardrails; materialization is an established pattern, its real risk is failed revocation, not performance.

**So sánh / Comparison**
| | A. Tính lúc chạy (§17) — Dynamics, Salesforce, Keycloak | B. Lưu sẵn theo account (§18) — SAP, of1-platform |
|---|---|---|
| Nguồn sự thật | group + role | bảng account (bản sao) |
| Hiệu năng | 1 query join + cache | 1 query 1 bảng + cache — chênh lệch không đáng kể vì đều cache |
| Xem "account có quyền gì" | phải tính (RPC explain) | đọc thẳng bảng |
| Sửa riêng 1 account | cần bảng override riêng | có sẵn (`CUSTOM`) |
| Lệch dữ liệu (drift) | không thể | có thể nếu recompute lỗi / bị bỏ sót |
| Thu hồi khi gỡ group / sửa role | tức thì | chỉ đúng nếu recompute chạy đủ |
| Quen thuộc với team | mới | giống of1-platform |

**Điểm nguy hiểm trong bản §18 hiện tại / Risks in the current §18**
1. **Sửa template không tự lan** (Q33 "bấm Đồng bộ"): admin bỏ quyền xoá khỏi role vì phát hiện sai → mọi account vẫn giữ quyền xoá đến khi có người bấm Đồng bộ. Quên bấm = lỗ hổng.
2. **`CUSTOM` thay cả row**: account được sửa tay app `tms.trip`, sau đó bị gỡ khỏi group → row `CUSTOM` vẫn còn → **quyền mồ côi**. Người nghỉ việc / chuyển phòng giữ quyền cũ.
3. **Drift**: 1 đường ghi nào đó quên gọi recompute (import, script, bug) → bảng sai mà không ai biết.
4. Ý nghĩa "template" bị trùng với **clone role** đã có (§3.2 clone-and-diverge): muốn role không đổi theo bản gốc thì đã clone.

**4 điều kiện đề xuất / Guardrails**
- **GR1 Sửa template tự đồng bộ** cho mọi account đang dùng (trong cùng transaction hoặc job ngay sau). Muốn giữ bản cũ cho 1 nhóm người → clone role. → đổi đề xuất Q33 thành **tự động**.
- **GR2 Tách quyền sửa tay ra lớp riêng**: bảng `security_account_app_override` (cùng cột, + `reason`, `expires_at`), chỉ **cộng thêm** (merge MAX khi recompute). `security_account_app_permission` luôn = merge(template) ∪ override → **tính lại được 100%**, không còn row "không động vào".
- **GR3 Dọn quyền khi rời**: gỡ account khỏi company / khoá account → xoá mọi row + override tại company đó; override hết hạn → recompute. Màn "Quyền ngoại lệ" liệt kê override để rà định kỳ.
- **GR4 Job đối soát** mỗi đêm: tính lại toàn bộ, so với bảng, ghi log + sửa chỗ lệch. Mọi đường ghi group / role / member / override đi qua 1 service duy nhất (`AccountPermissionCalculator`).

Với 4 điều kiện này, bảng `security_account_app_permission` trở thành **bản tính sẵn luôn đúng** của group + role + override: giữ được ưu điểm của B (đọc nhanh, nhìn rõ, sửa riêng, quen thuộc) mà thu hồi vẫn an toàn như A.
EN: with these guardrails the table becomes an always-recomputable cache of groups + roles + overrides — B's convenience with A's safe revocation.

- Cập nhật / Updates: **Q32** → override riêng có lý do + hạn (GR2); **Q33** → đề xuất tự động (GR1).

### 18.9 Cách A không cần bảng quyền theo account / Option A needs no per-account table (dev hỏi 2026-12-08)

Lưu ý nhãn: **A = tính lúc chạy** (không có bảng), **B = lưu sẵn** (chính là `security_account_app_permission`). Bỏ bảng = chọn **A**.
EN: A = compute at runtime (no table); B = materialized table. Dropping the table means choosing A.

**Cách A còn lại những bảng / Tables kept in A**
```
security_role, security_role_app, security_role_field_group       template
security_group, security_group_member, security_group_role         ai ↔ template
security_account_app_override (account, company, app, …, reason, expires_at)   ngoại lệ — chỉ nếu Q32 = có
```
Quyền = join group_member → group_role → role_app (+ override) **lúc cache miss**, merge MAX (§17.3), cache `(account, branch)`, evict khi ghi.

**Bỏ được / Removed with A:** bảng `security_account_app_permission`, `AccountPermissionCalculator.recompute`, trigger recompute, nút Đồng bộ (GR1 tự đúng), job đối soát (GR4), toàn bộ rủi ro drift.
**Mất / Lost:** đọc thẳng quyền bằng SQL (thay bằng RPC `getEffectivePermissions` + màn "Quyền thực tế"); khác cấu trúc of1-platform.

**Đánh giá lại / Re-assessment:** sau GR1–GR4, bảng của B chỉ còn là **cache lưu xuống DB** của group + role + override — đúng thứ Spring cache của A đã làm. → **Khuyến nghị A** (+ bảng override nếu cần ngoại lệ). Chỉ chọn B nếu cần query quyền trực tiếp bằng SQL / báo cáo, hoặc muốn giữ y cấu trúc of1-platform.
EN: after the guardrails, B's table is just a DB-persisted cache of what A computes; recommend A unless SQL-level access to effective permissions or of1-platform parity matters.

- **Q37** Chọn A (không bảng quyền theo account, tính + cache) hay B (bảng `security_account_app_permission` + 4 guardrail)? EN: A or B?

### 18.10 Dev chốt Q32 = cho phép (2026-12-08) / Q32 answered: allowed

Admin **được cấp quyền ngoại lệ cho từng account** (cũng chốt luôn **Q9** — quyền trực tiếp).
EN: per-account exceptions are allowed; this also settles Q9 (direct permissions).

```
security_account_app_override  extends CompanyEntity
  id, company_id, account_id, app_id
  view_scope NULL, is_write, write_scope NULL, is_print, is_export, field_groups VARCHAR[]
  reason      VARCHAR NOT NULL          -- bắt buộc
  expires_at  TIMESTAMPTZ NULL          -- NULL = không hạn (cần quyền core.override:permanent?)
  status      ACTIVE | REVOKED
  + created_by, created_time, modified_by (audit)
  UNIQUE (company_id, account_id, app_id) WHERE status = 'ACTIVE'
  CHECK write_scope ≤ view_scope (sau khi merge với quyền từ role — kiểm ở service)
```
Quy tắc / Rules:
- **OV1** Chỉ **cộng thêm**: merge MAX với quyền từ role (§17.3), không bao giờ giảm quyền.
- **OV2** Bắt buộc `reason`; `expires_at` mặc định +30 ngày, admin sửa được.
- **OV3** Hết hạn → không tính nữa (A: loader bỏ qua `expires_at < now()`; B: job recompute). Account rời company / bị khoá → override `REVOKED`.
- **OV4** Chống leo thang: người cấp phải có ≥ quyền override đó tại company.
- **OV5** Quyền mới `core.override:manage` để cấp; màn **"Quyền ngoại lệ"** liệt kê mọi override (ai cấp, lý do, hạn) để rà định kỳ; màn "Quyền thực tế" ghi nguồn "override".
- Thay `security_direct_permission` (§9.3, §10.3, §11.6).

## 19. Quan hệ Group ↔ Role / Group–role relationship (dev hỏi 2026-12-08)

**Vai trò / Responsibilities:** Group = **"ai"** (tập người, đặt ở đâu trong tổ chức). Role = **"được làm gì"** (template quyền theo app). Group–role nối 2 cái → sinh `security_account_app_permission` cho từng thành viên.
EN: group = who, role = what; linking them generates each member's permission rows.

```
core_company (BEE-HPH)
   └── security_group "Điều phối viên"  (company_id = BEE-HPH, department_id = Điều phối, owns_data)
          ├─< security_group_member  >── account A, B, C          (N–N)
          └─< security_group_role    >── role DISPATCHER (template) (N–N)
                                            role VIEWER_REPORT
                     ⇓ recompute (§18.3)
security_account_app_permission (company_id = BEE-HPH, account = A/B/C, app…) = MAX(DISPATCHER, VIEWER_REPORT, role của group khác) ∪ override
```

### 19.1 Quy tắc / Rules
| # | Quy tắc | Lý do |
|---|---|---|
| GRL1 | **N–N**: 1 group gán nhiều role, 1 role dùng cho nhiều group (`security_group_role (group_id, role_id)`) | role là template tái sử dụng; group có thể cần 2 template (nghiệp vụ + báo cáo) |
| GRL2 | Group **quyết định company**: quyền sinh ra có `company_id = group.company_id`. Role **không** mang company khi gán | 1 role DISPATCHER dùng cho HPH và HCM qua 2 group khác nhau |
| GRL3 | Role `SYSTEM` dùng được ở mọi group; role `CUSTOM` của công ty X chỉ gán cho group thuộc X hoặc chi nhánh của X | không dùng role của tenant / công ty khác |
| GRL4 | `role.category = group.category` (INTERNAL / EXTERNAL); `user_types` của role khớp thành viên | không gán nhầm role nội bộ cho đối tác |
| GRL5 | Chống leo thang: người gán role cho group phải có ≥ quyền của role (từng app, từng thuộc tính) tại company của group | admin chi nhánh không tự nâng quyền |
| GRL6 | Group **có thể không có role** (tổ chỉ để làm scope `GROUP`); role **có thể chưa gán** group nào | tách "nhóm dữ liệu" và "nhóm phân quyền" (§14.5) |
| GRL7 | Thêm / gỡ role khỏi group, thêm / gỡ thành viên, sửa role → recompute thành viên liên quan (§18.3, GR1) | bảng quyền luôn đúng |
| GRL8 | Xoá role đang gán group → `ROLE_IN_USE`; gỡ hết group trước, hoặc set `INACTIVE` (recompute bỏ role đó) | không mất quyền âm thầm |
| GRL9 | Group tầng công ty → quyền ghi ở công ty, chi nhánh kế thừa khi đọc (Q34 · E1) | giám đốc / admin công ty |

### 19.2 Hai cách dùng — khuyến nghị / Usage patterns — recommendation
| Cách | Mô tả | Khi nào |
|---|---|---|
| **1 group – 1 role chính** (khuyến nghị mặc định) | group "Điều phối viên" ↔ role DISPATCHER | dễ hiểu, dễ rà soát: nhìn group biết quyền |
| 1 group – nhiều role | group "Trưởng phòng ĐP" ↔ DISPATCH_LEAD + REPORTER | ghép template nhỏ thay vì tạo role lớn mới |
| 1 người – nhiều group | A ∈ "Điều phối viên" + "Báo cáo HPH" | kiêm nhiệm; quyền merge MAX |

UI: màn Group có tab **Role** (chọn template) + tab **Thành viên**; màn Role có tab **Đang dùng ở group nào** + số account bị ảnh hưởng trước khi lưu.

### 19.3 Câu hỏi / Questions
- **Q36** Cho 1 group gán nhiều role (N–N), hay giới hạn 1 group = 1 role cho đơn giản? EN: allow several roles per group?

## 20. Dev chốt Q23 = G-B → G-B phẳng + sơ đồ class (2026-12-09) / Q23 = G-B → flat G-B + class diagram

> ⚠️ **Đã thay bằng §21 (model v4 — bỏ Group, cùng ngày).** Giữ lại để tra lịch sử. / EN: superseded by §21.

**Quyết định / Decision.** Dev chọn G-B (§14.4). Vì Q10 = *không có phòng ban con* nên dùng **G-B phẳng**:
- **Phòng ban** (`core_department`, phẳng, thuộc 1 node COMPANY / BRANCH) = dữ liệu thuộc về đâu → scope `DEPARTMENT`.
- **Group** = chỉ "ai được làm gì": gom account → áp role mẫu. Không giữ row, nhận thành viên mọi phòng (Q8 = có).
EN: dev chose G-B; with Q10 (no sub-departments) it is flat G-B — departments own data, groups only grant roles.

**Hệ quả / Consequences**

| Hạng mục | Trước (G-A / G-B gốc) | Giờ (G-B phẳng) |
|---|---|---|
| Thang scope (`DataScope`) | `OWN < GROUP < DEPARTMENT < (DEPARTMENT_TREE) < BRANCH < COMPANY < ORGANIZATION` | `OWN < DEPARTMENT < BRANCH < COMPANY < ORGANIZATION` (+ EXTERNAL `ASSIGNED < PARTNER`) |
| Cột trên bản ghi (`OwnedEntity`, §14.6) | `company_id`, `owner_account_id`, `department_id`, `group_id` | `company_id`, `owner_account_id`, `department_id` |
| `security_group_member` (§14.5) | `is_primary`, `is_leader`, `owns_data` (group) | bỏ cả 3 |
| `security_group.department_id` | phòng chứa nhóm dữ liệu | tùy chọn — chỉ là "phòng quản lý group", không ảnh hưởng scope |
| §14.5 (trưởng nhóm thấy row nhóm) | R1 / R2 | **không áp dụng**; trưởng phòng dùng scope `DEPARTMENT` |
| Câu hỏi | Q8, Q23, Q24, Q25, Q26 mở | Q8 = có · Q23 = G-B · Q24/Q25 n/a · Q26 → "user chưa có phòng ban" |

**Đánh đổi / Trade-off:** không còn "tổ chỉ thấy dữ liệu của tổ". Nếu cần lại → mở lại Q10 (thêm `parent_id` + scope `DEPARTMENT_TREE`) — chỉ thêm cột, không phải migrate bản ghi (vẫn dùng `department_id`).
EN: team-level data slices are gone; reopening Q10 adds them back without migrating records.

**Sơ đồ class / Class diagram** — bản xem: https://claude.ai/artifact/5SNtCxaqYfniiS1vHFMdYT (nguồn `rbac-class-diagram.html` cùng thư mục). Tóm tắt:

```
CoreCompany (ORG → COMPANY → BRANCH, parentId)
 ├─< CoreDepartment (companyId, managerAccountId)            ← phẳng; gốc scope DEPARTMENT
 ├─< CoreAccountCompany (accountId, companyId, departmentId, isDefault) >── CoreAccount
 └─< SecurityGroup (companyId, departmentId?, partnerId?, category, includeChildren)
        ├─< SecurityGroupMember (groupId, accountId)           >── CoreAccount   (mọi phòng)
        └─< security_group_role (N–N) >── SecurityRole (SYSTEM|CUSTOM, category, userTypes)
                                              ├─< SecurityRoleApp (appId, viewScope, isWrite, writeScope, isPrint, isExport) >── SecurityApp (code)
                                              └─< SecurityRoleFieldGroup (appId, fieldGroupCode)                        >── SecurityFieldGroup (code)
CoreAccount (category, userType, companyId, partnerId?) ─ 0..1 CorePartner · 1–1 TmsDriver
SecurityAccountAppOverride (companyId, accountId, appId, …, reason, expiresAt)   ngoại lệ, chỉ cộng thêm (§18.10)
SecurityAccountAppPermission                                                     chỉ khi Q37 = B
OwnedEntity «abstract» extends CompanyEntity (ownerAccountId, departmentId)      bản ghi giao dịch
```

**Quyền hiệu lực của account tại chi nhánh Y** = MAX từng thuộc tính của mọi `SecurityRoleApp` thuộc các role của các group mà account là thành viên (group áp tại Y, hoặc công ty cha nếu `includeChildren`) ∪ override còn hạn. `DEPARTMENT` = `core_account_company.department_id` của account tại Y.
EN: effective access at branch Y = per-attribute MAX over the roles of all the account's groups applying to Y, plus live overrides; DEPARTMENT comes from the account's department at Y.

## 21. Model v4 — bỏ Group, phòng ban dạng cây giữ role (dev chốt 2026-12-09) / Model v4 — no groups, department tree carries roles

> **Thay §20 và mọi phần về `security_group*` (§10, §11.6, §14.4–§14.5, §18.4, §19).** Sơ đồ: `rbac-class-diagram.html` (cùng thư mục) · https://claude.ai/artifact/5SNtCxaqYfniiS1vHFMdYT
> EN: supersedes §20 and every `security_group*` section.

### 21.1 Quyết định / Decisions
| # | Quyết định | Ghi chú |
|---|---|---|
| V1 | **Bỏ Group** (`security_group`, `_member`, `_group_role`) | Q8 / Q34 / Q36 không áp dụng |
| V2 | `core_department` = **cây ≤ 3 cấp** (`parent_department_id`, `parent_path`), thuộc 1 node COMPANY / BRANCH | Q10 / D2 mở lại = có phòng con |
| V3 | `core_department_role (department_id, role_id)` — thành viên **kế thừa trực tiếp** (tính lúc chạy, không copy) | C2; quyền của phòng = đúng danh sách này |
| V4 | Role **không** kế thừa xuống tổ con; mỗi node tự khai báo | tránh nhân viên tổ nhận role trưởng phòng |
| V5 | `security_account_role (account_id, company_id, role_id, include_children)` = role bổ sung riêng; FK kép → `core_account_company` | Q35 = có; đường duy nhất cho EXTERNAL |
| V6 | Account EXTERNAL cũng có 1 dòng `core_account_company` ở công ty chủ quản (`department_id` NULL) | để FK kép áp cho mọi account |
| V7 | Role 3 tầng: **SYSTEM** khoá (chỉ làm template, không gán) → **CUSTOM công ty** (`company_id`, dùng chung cây công ty) → **CUSTOM phòng** (`department_id`, chỉ phòng đó); `source_role_id` + "So sánh với bản gốc" | sao chép khi cần, không sao chép mặc định |
| V8 | Thang scope: `OWN < DEPARTMENT < BRANCH < COMPANY < ORGANIZATION` (+ EXTERNAL `ASSIGNED < PARTNER`). **`DEPARTMENT` = node phòng/tổ của account + toàn bộ cây con** (dev chốt 2026-12-09, bỏ `DEPARTMENT_TREE`) | bỏ `GROUP`, `DEPARTMENT_TREE`; phạm vi do vị trí trong cây quyết định (giống Salesforce role hierarchy, Odoo `child_of`) |
| V9 | Bản ghi (`OwnedEntity`): `company_id`, `owner_account_id`, `department_id` | không `group_id` |
| V10 | Giữ `security_account_app_override` (§18.10) | xem 21.4 (4.2) |

### 21.2 Bảng / Tables
```
core_department        id, company_id, parent_department_id, parent_path, code, name, manager_account_id, status
                       unique (company_id, code); cha cùng company_id; độ sâu ≤ 3
core_department_role   department_id, role_id                         PK (department_id, role_id)
core_account_company   account_id, company_id, department_id NULL, is_default, status
                       unique (account_id, company_id); INTERNAL: department_id cùng company_id
security_account_role  account_id, company_id, role_id, include_children, assigned_by, assigned_at
                       PK (account_id, company_id, role_id); FK (account_id, company_id) → core_account_company
security_role          id, code, name, role_type SYSTEM|CUSTOM, company_id NULL, department_id NULL,
                       source_role_id, category, user_types, status
                       CHECK SYSTEM ⇒ company_id IS NULL AND department_id IS NULL
                       CHECK department_id IS NOT NULL ⇒ company_id IS NOT NULL
security_role_app · security_role_field_group · security_app · security_field_group   (giữ §16–§17)
security_account_app_override                                                          (giữ §18.10)
```

### 21.3 Quy tắc / Rules
- **R1** `core_department_role` chỉ trỏ tới role CUSTOM của công ty thuộc cây công ty của phòng, hoặc role riêng của **chính phòng đó**; không trỏ SYSTEM.
- **R2** `security_account_role`: role CUSTOM của công ty X chỉ gán tại X / chi nhánh của X; role riêng của phòng P chỉ gán cho account đang ở P.
- **R3** `role.category = account.category`, `account.user_type ∈ role.user_types`.
- **R4** Chống leo thang: người gán / người tạo role riêng phải có ≥ quyền của role đó tại company đó.
- **R5** Sửa role → hiện số phòng + số account bị ảnh hưởng trước khi lưu.
- **R6** Cảnh báo phòng có thành viên nhưng không có role nào.
- **R7** Cache `(account, branch)` evict khi: đổi phòng ban của account, sửa `core_department_role`, sửa role, gán/gỡ `security_account_role`, override thay đổi.

**Quyền tại chi nhánh Y** = MAX từng thuộc tính (`viewScope`, `isWrite`, `writeScope`, `isPrint`, `isExport`, nhóm cột) của: role của phòng account đang ở tại Y ∪ `security_account_role` tại Y (∪ tại công ty cha nếu `include_children`) ∪ override còn hạn. `DEPARTMENT` = `department_id IN (:departmentIds)`, với `departmentIds` = phòng của account tại Y (`core_account_company.department_id`) + cây con (theo `parent_path`, ≤ 3 cấp, cache cùng quyền).
EN: effective access at Y = per-attribute MAX over department roles, personal roles (plus parent-company roles with include_children) and live overrides; DEPARTMENT covers the account's department at Y plus its whole subtree.

**Màn hình / Screens:** Phòng ban → tab **Role** (danh sách role của phòng) + **Quyền theo phòng ban** (ma trận app × quyền, ai có, từ role nào, ngoại lệ); Account → tab **Chi nhánh làm việc** (chi nhánh, phòng ban, role bổ sung); Role → **Đang dùng ở đâu** + **So sánh với bản gốc**; **Quyền thực tế** (nguồn: phòng / bổ sung / override).

### 21.4 Review so với hệ thống khác / Review against other systems
| tmsv2 | Tương đương | Nhận xét |
|---|---|---|
| Tách chức năng (role → app) / dữ liệu (scope theo cây phòng ban) | Salesforce Profile+Permission Set / Role Hierarchy; Dynamics Security Role / Business Unit | ✅ chuẩn |
| Thang scope | Dynamics access level User → BU → Parent:Child BU → Organization | ✅ gần như giống hệt |
| Role gắn phòng ban, kế thừa trực tiếp | SAP gán role gián tiếp qua org unit; Oracle role provisioning rule; Workday security group theo org | ✅ có tiền lệ |
| Role bổ sung riêng | Salesforce permission set; Dynamics gán role cho user | ✅ |
| Override có lý do + hạn | Azure PIM, SAP GRC Firefighter | ✅ |

Điểm còn treo (assumption, chờ dev):
- **3.1** Phòng cùng loại ở nhiều chi nhánh phải khai báo danh sách role nhiều lần. Giả định: role CUSTOM công ty dùng chung là đủ (nội dung role sửa 1 lần) + nút "sao chép danh sách role" giữa các phòng; chưa làm role theo loại phòng ban (D4).
- **3.3** 1 account = 1 phòng / chi nhánh → kiêm nhiệm chỉ có thêm chức năng (role bổ sung), không thêm scope phòng thứ 2. Giả định: phase 1 chấp nhận; phase 2 cân nhắc `core_account_department` (`is_primary`).
- **4.2** Override trùng vai trò với role bổ sung. Giả định: giữ override riêng (Q32).
- Phase 2: phân tách nhiệm vụ (SoD) — cặp role xung đột, cảnh báo khi 1 phòng / 1 người gom cả hai.
EN: model aligns with Dynamics/SAP/Oracle patterns; three review points are recorded as assumptions pending dev confirmation.

### 21.5 Bỏ `DEPARTMENT_TREE` (dev chốt 2026-12-09) / DEPARTMENT_TREE dropped
Lý do: ở node lá `DEPARTMENT` ≡ `DEPARTMENT_TREE` (admin không biết chọn gì); ở node phòng `DEPARTMENT` gần như rỗng vì bản ghi gắn `department_id` của tổ; cùng 1 role chạy khác nhau tuỳ chỗ gán. → 1 scope `DEPARTMENT` luôn gồm cây con; muốn thấy rộng hơn thì đứng ở node cao hơn. Mất: "đứng ở phòng nhưng chỉ thấy bản ghi gắn đúng node phòng" — hiếm; xử lý bằng scope `OWN` hoặc đặt người đó vào 1 tổ riêng.
EN: one DEPARTMENT scope that always includes the subtree; reach comes from tree position. The rare "department node only" case is handled with OWN or a separate team.

## 22. Đợt trả lời trước khi code + phân tích còn lại (2026-12-09) / Pre-coding answers + remaining analysis

### 22.1 Đã chốt / Decided
| # | Chốt | Ảnh hưởng thiết kế |
|---|---|---|
| Q37 | **A** — tính lúc chạy + cache | không có `security_account_app_permission`; Q33 bỏ |
| Q29 | action nghiệp vụ nằm trong `isWrite` | `security_role_app` không thêm cột action |
| Q30 | tách `isDelete` + **`deleteScope` riêng (D2, dev chốt)** | thêm `is_delete`, `delete_scope`; CHECK `is_delete = (delete_scope IS NOT NULL)`, `is_delete ⇒ is_write`, `rank(delete_scope) ≤ rank(write_scope)`; giống Dynamics / Odoo |
| Q27 | nhóm cột 4 mức `HIDDEN < MASKED < READ < WRITE` | `security_role_field_group.level`; merge MAX; app khai báo nhóm → mặc định `HIDDEN`; `WRITE` cần `is_write` của app; trả lời Q28 |
| Q20 | chưa cần người phụ trách | bỏ `owner_account_id`; `OWN` = `created_by`; `OwnedEntity` = `company_id` + `department_id` |
| Q26 | INTERNAL bắt buộc có phòng ban mới có quyền | INTERNAL không phòng ban ⇒ không app nào + thông báo; bản ghi INTERNAL tạo luôn có `department_id` (NOT NULL cho INTERNAL). *Giả định:* EXTERNAL miễn, nhận role qua `security_account_role` |
| D3 | thành viên = account, qua bảng User theo công ty | xem 22.5 |

### 22.2 Q11 — có cần `user_type`? / Is `user_type` needed?
| Hệ thống | Cách phân loại user |
|---|---|
| Odoo | 1 trục: Internal / Portal / Public. Khách hay nhà cung cấp là vai trò của **partner** gắn với user, không nằm trên user |
| Salesforce | loại license: internal (Salesforce) / Customer Community / Partner Community; external user gắn Contact → Account; khách hay đối tác suy từ Account |
| Dynamics 365 | internal = system user; bên ngoài = contact dùng portal, không phải system user |
| Oracle OTM / TMS lớn | user nội bộ + "service provider" user cho nhà xe (gắn bản ghi nhà xe); tài xế là bản ghi **driver/resource**, đăng nhập app tài xế qua liên kết tới bản ghi đó |

Nhận xét: mọi hệ thống chỉ có **1 trục internal / external** trên user; "loại" chi tiết (khách hàng / nhà xe / tài xế) **suy ra từ bản ghi liên kết**, không lưu trên user.
**Đề xuất:** bỏ `user_type`. Giữ `category`; suy ra: tài xế = account có `tms_driver.account_id` (cả tài xế nội bộ lẫn tài xế nhà xe); khách / thầu phụ / carrier = vai trò của `core_partner` (partner-master). `security_role.user_types` → bỏ, chỉ kiểm `category`. Nếu sau cần chặn "role tài xế chỉ gán cho tài xế" → thêm `security_role.audience` lúc đó.
EN: every system keeps a single internal/external axis; finer kinds come from the linked record. Recommend dropping user_type.

### 22.3 Q31 — scope cho account bên ngoài / External scopes
Account EXTERNAL không có phòng ban ⇒ cần scope riêng. Tham khảo: Salesforce **sharing set** (thấy bản ghi có Account = Account của user) + partner role User / Manager; Odoo portal record rule `partner_id child_of commercial_partner_id`; OTM service provider thấy shipment đã giao cho mình.

**Đề xuất:**
| Scope | Ý nghĩa | Ai dùng |
|---|---|---|
| `OWN` | bản ghi mình tạo **hoặc được giao cho mình** (cột người được giao khai báo theo app, vd `trip.driver_account_id`) | tài xế, nhân viên đối tác |
| `PARTNER` | mọi bản ghi của đối tác mình: cột đối tác khai báo theo app (vd `order.customer_id`, `trip.subcontractor_id`) = `account.partner_id` | admin đối tác |

- Thang EXTERNAL: `OWN < PARTNER`; INTERNAL: `OWN < DEPARTMENT < BRANCH < COMPANY < ORGANIZATION`. Role EXTERNAL chỉ chọn được `OWN` / `PARTNER`; role INTERNAL không chọn được `PARTNER`.
- Gộp `ASSIGNED` vào `OWN` (1 khái niệm "của tôi" cho cả 2 loại account).
- `AppDefinition` khai báo thêm `.partnerColumns(...)` và `.assigneeColumn(...)`; app không khai báo ⇒ role EXTERNAL không thêm được app đó (fail-fast).
EN: external ladder OWN < PARTNER; OWN also covers "assigned to me"; partner/assignee columns declared per app.

### 22.4 D5 — trưởng phòng quyết định điều gì? / What does the department head decide?
| Hệ thống | Cách làm |
|---|---|
| Odoo | `hr.department.manager_id` (1 người); dùng cho duyệt nghỉ phép, chi phí, sơ đồ tổ chức |
| Workday / Oracle HCM | 1 manager / supervisory org; các vai trò khác (HR partner…) gán theo org |
| Dynamics 365 | BU không có trưởng; user có `manager` riêng cho hierarchy security |
| of1-platform cũ | 3 vai Manager / Leader / Employee trong membership |

Trong model v4, **quyền xem dữ liệu không phụ thuộc trưởng phòng**: trưởng phòng thấy cả phòng vì đứng ở node phòng + có role của phòng. `manager_account_id` chỉ dùng cho: hiển thị / sơ đồ tổ chức, liên hệ, và **định tuyến duyệt** sau này (gửi duyệt cho trưởng phòng).
**Đề xuất:** 1 `manager_account_id` / node (phòng hoặc tổ — trưởng tổ = manager của node tổ); bỏ 3 vai Manager / Leader / Employee vì cây phòng ban đã thay vai trò "Leader". Ràng buộc: manager phải là account thuộc chính node đó (hoặc node cha).
EN: the head does not drive permissions in v4; keep one manager per node for display and future approval routing.

### 22.5 D3 — bảng User theo công ty / Company user table
Dev muốn: thêm account vào **danh sách User của công ty** trước, phòng ban chỉ chọn account trong danh sách này. Đây chính là `core_account_company`. **Đề xuất đổi tên `core_company_user`** cho đúng nghĩa:
```
core_company_user   account_id, company_id (COMPANY | BRANCH), department_id NULL, is_default, status, joined_at
                    unique (account_id, company_id)
```
Luồng: (1) admin thêm account vào chi nhánh → dòng `department_id = NULL`, trạng thái "chưa phân vị trí" (không vào app nào — Q26); (2) gán phòng / tổ → có role của phòng. Màn "User của công ty" lọc được người chưa phân vị trí. `security_account_role` FK kép → `core_company_user`.
EN: the requested company user list is `core_account_company`; rename to `core_company_user`; users without a department are listed as unplaced and get no access.

### 22.6 Chốt giả định + 4.2 hướng tốt hơn cho ngoại lệ (2026-12-09) / Assumptions confirmed + better options for exceptions
- **Q26** OK — EXTERNAL không phòng ban, role qua `security_account_role`. **⚑ Cần review lại** khi làm cổng đối tác / app tài xế.
- **D3** OK — `core_company_user`. **3.1** OK. **3.3** 1 account ≤ 1 phòng ban / 1 node công ty (COMPANY hoặc BRANCH); công ty / chi nhánh khác → phòng ban khác được. = `unique (account_id, company_id)` đã có.
- **4.2** giữ override riêng. Phân tích thêm:

| Hướng | Mô tả | Hệ thống tương tự | Đánh giá |
|---|---|---|---|
| O1 (hiện tại) | `security_account_role` (vĩnh viễn) + `security_account_app_override` (theo app, lý do, hạn) | — | ổn, nhưng "role tạm thời" (trực thay 2 tuần) phải dùng override từng app |
| **O2** | O1 + thêm `reason` (tuỳ chọn) + `expires_at` (tuỳ chọn) vào `security_account_role` | Azure PIM eligible/active assignment có hạn; Okta time-bound group | ✅ gán **cả role** có hạn mà không cần override từng app; override chỉ còn cho ngoại lệ chi tiết 1 app |
| O3 | Gộp 2 bảng thành 1 `security_account_grant` (type ROLE / APP) | — | ❌ bảng đa hình, ràng buộc rối |
| **O4 (phase 2)** | **Uỷ quyền** `security_delegation (from_account, to_account, company_id, from, to, role_ids[])` — A nghỉ phép giao role cho B trong khoảng ngày | SAP substitution, Oracle delegated role, ERP VN (MISA, Fast) "uỷ quyền" | ✅ case ngoại lệ phổ biến nhất ở doanh nghiệp VN; tự hết hạn; truy vết "B làm thay A" |
| **O5 (phase 2)** | Quy trình **xin quyền → duyệt** tạo override / role có hạn + **rà soát định kỳ** (quý) | SAP GRC access request, Okta access requests + certification | ✅ quản trị chặt; cần workflow |

**Đề xuất:** phase 1 = **O2** (thêm 2 cột tuỳ chọn vào `security_account_role`, loader bỏ qua dòng hết hạn); giữ override cho ngoại lệ 1 app. Phase 2 = **O4 uỷ quyền** + **O5 xin/duyệt + rà soát**. Chờ dev chốt.
EN: recommend O2 now (optional reason + expiry on personal roles), delegation and request/approve/review in phase 2.

### 22.7 4.2 = O2 (dev chốt) + đề xuất role cho account EXTERNAL / 4.2 = O2 + external role proposal
```
security_account_role
  account_id, company_id, role_id, include_children
  reason      NULL      -- bắt buộc khi có expires_at
  expires_at  NULL      -- NULL = vĩnh viễn
  assigned_by, assigned_at
  PK (account_id, company_id, role_id) · FK (account_id, company_id) → core_company_user
```
- Đơn vị cấp = cả role (trực thay, kiêm nhiệm, role EXTERNAL). Override chỉ còn cho ngoại lệ 1 app.
- Loader bỏ `expires_at < now()`; job hằng ngày dọn + evict cache; màn "Quyền theo phòng ban" hiện role bổ sung là **ngoại lệ** kèm hạn + lý do.

**Đề xuất (gắn ⚑ Q26, chờ dev):** SYSTEM `CUSTOMER_PORTAL` / `CARRIER_PORTAL` / `DRIVER` → công ty sao chép 1 lần thành CUSTOM → khi tạo account EXTERNAL, tự ghi role mặc định theo vai trò của `core_partner` (khách → CUSTOMER_PORTAL, thầu phụ / nhà xe → CARRIER_PORTAL, có `tms_driver` → DRIVER; nhiều vai trò → gán đủ, merge MAX). Đây là **copy** (khác kế thừa trực tiếp của phòng ban): đổi mặc định sau này không tự áp cho account cũ → nút "Áp lại role mặc định". Dòng tự gán: `assigned_by = system`, `reason = mặc định theo loại đối tác`.
EN: 4.2 = O2 settled; external accounts get copied default roles by partner type (proposal, pending dev).

### 22.8 Chia change (dev chốt 2026-12-09) / Change split
| # | Change | Nội dung | Phụ thuộc |
|---|---|---|---|
| 1 | `rbac` | phòng ban (cây), `core_company_user`, danh mục app từ code, role 3 tầng, `security_role_app` (đủ cột), nhóm cột (lưu), role phòng ban + role bổ sung (O2) + override, loader cách A + cache, `@RpcMethod(app, op)`, UI quản trị | `company-hierarchy` |
| 2 | `rbac-data-scope` | `ScopeContext` + `ScopeFilter` (search / getById / export / write / delete), `OwnedEntity.department_id` + backfill, `partnerColumns` / `assigneeColumn`, bulk | `rbac` |
| 3 | `rbac-field` | áp HIDDEN / MASKED / READ / WRITE ở BE + VGrid / form, fail-fast cột | `rbac` |

Giữa change 1 và 2: scope cấu hình được nhưng chưa lọc bản ghi (vẫn tách theo `company_id`). Có thể release 1 + 2 cùng lúc. Openspec change 1: `openspec/changes/rbac/`.
EN: three changes in build order; scopes take effect only after change 2.

## 23. Ảnh hưởng của `entity-base` (2026-12-10) / Impact of `entity-base`

`entity-base` (`designs/of1-tmsv2/entity-base.md`, nhánh `ai/entity-base`) đổi nền dữ liệu trước khi code RBAC:

| Trước (design §21–§22) | Sau (2026-12-10) |
|---|---|
| `core_company.id`, `core_account.id` VARCHAR(36) UUID | `BIGINT` IDENTITY, `PersistableEntity`; mọi `account_id` / `company_id` / `department_id` / `role_id` là `BIGINT` |
| Đổi tên `core_account_company` giữ dữ liệu | Chưa có dữ liệu thật → **drop + tạo lại** `core_company_user` (`PersistableEntity`, unique `(account_id, company_id)`) |
| `security_role`, `security_account_role` thêm cột | Drop + tạo lại, `PersistableEntity`; `assigned_by/at` = `created_by/created_time` |
| `core_department`, override có "audit cols" | `CompanyEntity` (service gán `company_id` của node được chọn) |
| Thiếu header → `companyId = null` | Thứ tự: header → `is_default` → link ACTIVE cũ nhất → null; company INACTIVE → 403 `COMPANY_INACTIVE` (resolver chưa chặn — làm trong `rbac`) |
| `OwnedEntity` | Dev gọi **`OwnEntity`** (mức 3: `CompanyEntity` + `department_id`) — change `rbac-data-scope` |

Fleet (`Vehicle`, `Transporter`, `GPSConfig`) đã là `CompanyEntity`, lọc theo công ty hiện tại — scope `BRANCH` đã có sẵn cho fleet trước change 2.
Nhánh `ai/rbac` tách từ `ai/entity-base`. Openspec `openspec/changes/rbac/` đã cập nhật theo bảng trên (chưa code — dev 2026-12-10: chỉ cập nhật openspec).
EN: entity-base moved ids to BIGINT, allows drop/recreate, adds the default-company rule and the `OwnEntity` name; openspec rbac updated accordingly, no code yet.
