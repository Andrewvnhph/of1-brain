# rbac-builtin-admin — platform admin dùng role `PLATFORM_ADMIN` có sẵn thay vì bypass / built-in admin role instead of a bypass

> TODO: `brainstorms/of1-tmsv2/rbac.md` ("Platform admin: role SYSTEM `ADMIN` có sẵn, gắn ảo — dev 2026-12-11").
> Repo: `/c/OF1/of1-tms-platform/of1-tms/` · `module/core` + `webui/ui` + `webui/tms` · nhánh `ai/rbac` (chưa merge; sửa thẳng trên nhánh này).
> Trạng thái: design + openspec. **Chưa code** (dev 2026-12-11: "viết pipeline nhưng chưa code").

## 1. Hiện trạng / Current state (`ai/rbac`)

Tài khoản có role Keycloak `tms-platform-admin` → `ClientContext.platformAdmin = true` (`ClientContextFilter:55`) và **bỏ qua** lớp phân quyền ở nhiều chỗ:

| Chỗ / Where | Hành vi / Behaviour |
|---|---|
| `RpcDispatcher.checkAppAccess:89` | `if (ctx.isPlatformAdmin()) return;` — không kiểm tra `app`/`op` |
| `RbacGuard.checkNoEscalation:70` | miễn kiểm tra leo thang (R4) |
| `RbacGuard:51` | thao tác ngoài cây company của mình |
| `CompanyResolver:29-46` | vào company bất kỳ ACTIVE không cần membership |
| `SecurityRoleService:234` | chỉ platform admin sửa role SYSTEM |
| `AccessStore.ts:40,43` | `can()` luôn `true`, không bao giờ `UNPLACED` |
| `AccessLoader.isUnplaced` | admin không có membership ⇒ `UNPLACED`, `apps = {}` (FE che bằng cờ) |

Vấn đề / Problems:
- Mỗi điểm kiểm tra quyền mới phải nhớ thêm nhánh admin → dễ sót.
- `FieldLevel`: không có dòng = `HIDDEN` ⇒ khi làm che cột (`rbac-data-scope` / `rbac-field`) admin sẽ bị che hết nếu không thêm nhánh nữa.
- `explainAccess` / `EffectiveAccessPanel` của admin rỗng, chỉ hiện dòng "bỏ qua kiểm tra quyền".
EN: the admin bypass is scattered over 6+ places, future column masking would hide everything from the admin, and the effective-access view is empty.

## 2. Nghiên cứu / Research

| Hệ thống / System | Cách làm / Approach | Ưu / Pros | Nhược / Cons | Nguồn / Source |
|---|---|---|---|---|
| AWS IAM | Managed policy `AdministratorAccess` = `Allow` `Action: "*"` `Resource: "*"`, do AWS duy trì; đi qua cùng engine đánh giá policy | 1 engine cho mọi principal; service mới tự phủ | Wildcard (ta có catalog nên liệt kê được) | [AWS](https://docs.aws.amazon.com/aws-managed-policy/latest/reference/AdministratorAccess.html), [job functions](https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies_job-functions.html) |
| Django | `User.has_perm` → `True` cho superuser active; `ModelBackend._get_permissions` nạp **mọi** `Permission` cho superuser ⇒ `get_all_permissions()` trả đủ | Danh sách quyền thật, liệt kê được | `has_perm` vẫn short-circuit (ticket #28588: che quyền không tồn tại) | [backends source](https://docs.djangoproject.com/en/5.0/_modules/django/contrib/auth/backends/), [#28588](https://code.djangoproject.com/ticket/28588), [#17903](https://code.djangoproject.com/ticket/17903) |
| Keycloak | Client `realm-management` định nghĩa role quản trị; role composite → user nhận đệ quy mọi role con | Role có sẵn, thấy được trên UI | Nội dung composite `realm-admin` cụ thể: `unverified` | [Red Hat Keycloak 26 – roles & groups](https://docs.redhat.com/en/documentation/red_hat_build_of_keycloak/26.0/html/server_administration_guide/assigning_permissions_using_roles_and_groups) |
| Salesforce | Standard profile (System Administrator) có sẵn; object permission **không sửa được**, muốn khác thì clone | Không bị sửa nhầm → không khoá admin | Không tuỳ biến (đúng ý) | [standard profiles](https://developer.salesforce.com/docs/atlas.en-us.202.0.fundamentals.meta/fundamentals/adg_securing_data_standard_profiles.htm), [admin blog 2026](https://admin.salesforce.com/blog/2026/the-salesforce-admins-guide-to-profiles-and-permissions) |
| Odoo | Superuser / `sudo()` bỏ qua access rights + record rules | Đơn giản | Đúng là kiểu bypass đang muốn bỏ | trí nhớ — `unverified` |

Kết luận / Takeaway: AWS, Django (phần liệt kê), Keycloak, Salesforce đều cho admin **một bộ quyền thật, có sẵn, không sửa được, đi qua cùng cơ chế** với user thường. Ta lấy: role có sẵn khoá (Salesforce), nội dung = toàn bộ catalog (Django `_get_permissions`, AWS `*`), cùng engine merge / check (AWS).
EN: comparable systems give the admin a real, built-in, locked permission set evaluated by the same engine; we copy that.

## 3. Phương án / Options

| # | Phương án | Kết luận |
|---|---|---|
| A | Giữ cờ bypass (hiện trạng) | Loại — rải rác, sai khi có che cột |
| B | `AccessLoader` tự dựng `EffectiveAccess.full(catalog)` trong code, không có role trong DB | Được nhưng không thấy trên UI, `explainAccess` không có nguồn |
| C | Role SYSTEM `ADMIN` seed + **tự gán thật** lúc load nếu chưa có | Loại — SYSTEM role "never assigned"; cần membership + phòng ban giả ở mọi company (lộ trong danh sách user, lệch đếm `MEMBER_LAST_ADMIN`); ghi DB trong đường đọc; role trôi khi thêm app; sửa giảm ⇒ khoá admin; ngược quyết định "SYSTEM không seed" (dev 2026-12-07) |
| **D** | **Role SYSTEM có sẵn `PLATFORM_ADMIN` (`is_builtin`), đồng bộ từ catalog lúc khởi động, khoá; `AccessLoader` gắn ảo cho `tms-platform-admin`** | **Chọn** (dev 2026-12-11) — thấy trên UI, cùng engine, không ghi DB lúc load, không membership giả |

## 4. Thiết kế / Design (phương án D)

### 4.1 Dữ liệu / Data
- Changeset mới `<ts>-security-role-builtin.sql`: `security_role.is_builtin BOOLEAN NOT NULL DEFAULT FALSE`; partial unique index `security_role (is_builtin) WHERE is_builtin` (tối đa 1 role builtin); CHECK `NOT is_builtin OR (role_type = 'SYSTEM' AND company_id IS NULL AND department_id IS NULL)`.
- Entity `SecurityRole.builtin` (`is_builtin`).

### 4.2 Đồng bộ / Sync (`AppCatalogSync.sync`, sau khi upsert app + field group)
- Upsert role `code = PLATFORM_ADMIN`, `name = Platform admin`, `role_type = SYSTEM`, `category = INTERNAL`, `is_builtin = TRUE`, `status = ACTIVE`.
- Nếu đã có role SYSTEM `PLATFORM_ADMIN` **không** builtin (do người tạo tay) → **fail startup** với thông báo rõ (giống `@RpcMethod.app` không có trong catalog).
- Thay toàn bộ `security_role_app` của role: mọi app `NOT deprecated` với `view_scope = write_scope = delete_scope = ORGANIZATION`, `is_print = is_export = TRUE`.
- Thay toàn bộ `security_role_field_group`: mọi field group `NOT deprecated` (app không deprecated) với `level = WRITE`.
- Chạy trong cùng transaction với sync catalog; idempotent. Xoá cache `access` sau sync.

### 4.3 Nạp quyền / Loading (`AccessLoader`)
- Chữ ký mới: `load(Long accountId, Long companyId, boolean platformAdmin)`, cache key `accountId:companyId:platformAdmin`; `compute` / `loadSources` thêm tham số. Nơi gọi truyền `ctx.isPlatformAdmin()`.
- `platformAdmin = true`:
  - Nguồn = `AccessSource(Type.BUILTIN, roleId, "PLATFORM_ADMIN", …, apps của role builtin)` + các nguồn thường (nếu có membership) → merge như user thường (kết quả vẫn là full).
  - **Không** áp `UNPLACED` (không cần membership / phòng ban). `companyId == null` ⇒ vẫn `OK` + full (để bootstrap khi DB chưa có company) — xem A3.
- `AccessSource.Type` thêm `BUILTIN`.

### 4.4 Bỏ bypass / Remove the bypass
| Chỗ | Đổi |
|---|---|
| `RpcDispatcher.checkAppAccess:89` | Bỏ nhánh `isPlatformAdmin()` → `ctx.getAccess().allows(...)` tự pass |
| `RbacGuard.checkNoEscalation:70` | Bỏ miễn trừ → so với access full ⇒ luôn pass |
| `AccessStore.ts:40,43` | Bỏ `platformAdmin` trong `isUnplaced` / `can` → dùng `apps` |
| `EffectiveAccessPanel.tsx:77` | Bỏ dòng "bỏ qua kiểm tra quyền", hiện nguồn `PLATFORM_ADMIN (built-in, qua tms-platform-admin)` |

**Giữ cờ `platformAdmin`** cho việc ngoài quyền app: `RbacGuard:51` (ngoài cây company), `CompanyResolver` (company không membership), sửa role SYSTEM (`SecurityRoleService:234`), nhãn TopBar, `MyAccess.platformAdmin`.
EN: the flag stays only for non-app concerns (company tree, company switch, SYSTEM role editing, label).

### 4.5 Khoá role builtin / Locking
- `save`, `changeStatus`, `delete` trên role builtin → `ROLE_BUILTIN_READONLY` (kể cả platform admin).
- `copy` từ role builtin → `ROLE_BUILTIN_READONLY` (không cho nhân bản "full quyền" xuống company).
- `checkRoleUsable` đã chặn SYSTEM (`ROLE_SYSTEM_NOT_ASSIGNABLE`) ⇒ không gán được.
- `search` / `getById` vẫn trả role builtin (tab Hệ thống, chỉ đọc, có badge "Built-in"); `whereUsed` trả 0.
- FE `RoleEditor`: role builtin → readonly, ẩn nút Copy / Xoá / Đổi trạng thái.

## 5. Work breakdown / Task

≤ 8 task, 2 tầng (BE + FE) nhưng nhỏ (< ½ ngày) ⇒ **1 agent, tuần tự** (không chia WP).

1. RED `AppCatalogSyncIT`: tạo builtin; app mới → role có app đó; app deprecated → bỏ; field group mới → `WRITE`; role SYSTEM `PLATFORM_ADMIN` tay → fail startup; chạy 2 lần idempotent.
2. RED `AccessLoaderIT`: platform admin không membership ⇒ `OK` + mọi app full + mọi field group `WRITE`; `companyId null` ⇒ `OK`; nguồn `BUILTIN`; user thường không đổi; cache key tách theo cờ.
3. RED `SecurityRoleServiceIT`: save / delete / changeStatus / copy role builtin ⇒ `ROLE_BUILTIN_READONLY`; search có builtin. RED `RpcDispatcherAccessTest`: platform admin pass **qua access**, không qua cờ (ctx cờ true + access rỗng ⇒ `PERMISSION_DENIED`).
4. GREEN changeset + entity + sync + loader + dispatcher / guard + service.
5. RED vitest `AccessStore`: `platformAdmin` + `apps` rỗng ⇒ `can()` false (không còn bypass); `apps` full ⇒ true. GREEN `AccessStore`, `EffectiveAccessPanel`, `RoleEditor`.
6. `./gradlew :core:test` + `pnpm test` xanh; `/code-review`; sửa CRITICAL / HIGH; cập nhật spec `rbac` (bỏ scenario "Platform admin bypass").

## 6. Assumption
- A1 Code role = `PLATFORM_ADMIN` (không phải `ADMIN`) để tránh trùng role SYSTEM `ADMIN` dev có thể tạo tay cho admin công ty.
- A2 Mức cao nhất = scope `ORGANIZATION` cho view / write / delete, print + export, mọi field group `WRITE`.
- A3 Platform admin chưa có company (DB rỗng) ⇒ access `OK` + full (để tạo company đầu tiên).
- A4 Role builtin không copy được (tránh tạo bản "full quyền" ở công ty; admin công ty copy từ role SYSTEM thường).
- A5 Merge builtin + nguồn thường giữ nguyên engine (kết quả full); `explainAccess` liệt kê cả hai.

## 7. Rủi ro / Risks
- Cache key đổi (thêm cờ) → mọi nơi gọi `AccessLoader.load` phải cập nhật; test bắt compile.
- Một người vừa là platform admin ở Keycloak vừa là member công ty: thấy full ở mọi công ty (đúng như hiện tại).
- Field group / app deprecated rồi restore → sync lại vào role builtin (theo task 1).
