# service-context-params — Service nhận `ClientContext` + `ICompany` tường minh; SQL select qua GroovySql

> TODO: `brainstorms/of1-tmsv2/rbac.md` (dev 2026-12-14): "Các SQL select dùng GroovySql" · "Hàm service luôn có
> `ClientContext` (danh tính), optional `ICompany` (thuộc company nào — API master data toàn hệ thống thì không cần),
> sau đó mới tới params khác" · "Trường hợp lọc theo department thì nên tính toán ntn — 1 user 1 department thuộc công ty".
> Nhánh `ai/service-context-params` từ `ai/rbac-builtin-admin` (`482e20a`).

## 1. Hiện trạng / Today

- Danh tính / công ty lấy **ngầm**: `ClientContext.current()` (19 chỗ trong `main`), `guard.workingCompanyId()` /
  `ClientContext.requireCompanyId()` (10 chỗ). Đọc chữ ký hàm không biết hàm có phụ thuộc công ty hay không.
- ~92 `@RpcMethod` (core 74, tms 18). Dispatcher map tham số theo **tên** từ JSON (`RpcDispatcher.resolveArg`).
- ~40 câu `SELECT` inline (`jdbc.query*`) trong 8 file security; phần còn lại đã dùng Groovy (`sql/**/*.groovy`,
  `SqlQueryManager`).

## 2. Nghiên cứu / Research

| Nguồn | Cách làm | Lấy |
|---|---|---|
| of1-core (nền tảng cũ của OF1) | `run(ClientContext client, ICompany company, JobParams params)`, `DataTPRepositoryImpl.save(client, company, entity)`; `ICompany` = id, parentId, code, label, fullName; `ICompany.SYSTEM` | Mẫu chữ ký + tên kiểu (`net.datatp.module.data.db.entity.ICompany`) |
| Spring MVC `HandlerMethodArgumentResolver` | Tham số theo **kiểu** được framework inject (Principal, Locale…), không từ request body | Dispatcher inject theo kiểu `ClientContext` / `ICompany` | [Spring docs](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/arguments.html) |
| Dynamics 365 access levels | User / Business Unit / Parent:Child BU / Organization — tính từ **BU của user**, user không truyền BU | Phòng ban **suy ra** từ (user, công ty), mang trong `ICompany` | [Security roles & privileges](https://learn.microsoft.com/power-platform/admin/security-roles-privileges) |

## 3. Thiết kế / Design

### D1 — `ICompany` (core, `com.of1.tms.core.security.ICompany`)
`getId()`, `getParentId()`, `getCode()`, `getLabel()`, `getParentPath()`, **`getDepartmentId()`**, **`getDepartmentPath()`**
(phòng ban của user tại công ty này — 1 user 1 phòng / công ty; `null` nếu chưa phân). Implementation record
`CompanyContext`. Dùng cho change `rbac-data-scope` sau này (scope `DEPARTMENT` = `department.parent_path LIKE
company.departmentPath || '%'`; chưa có phòng ⇒ chỉ dữ liệu của mình — fail-closed).

### D2 — Nạp `ICompany`
`ClientContextFilter` (sau khi resolve công ty) gọi `CompanyContextLoader.load(accountId, companyId)` — 1 query
(core_company + core_company_user + core_department), **không cache** (review 2026-12-14: cache làm phòng ban / đường dẫn cây cũ tới 5 phút sau khi đổi; 1 query có index / request).
Gắn vào `ClientContext.company`. Không có công ty ⇒ `null`.

### D3 — Dispatcher inject theo kiểu
`resolveArg`: tham số kiểu `ClientContext` ⇒ `ClientContext.current()`; kiểu `ICompany` ⇒ `ctx.getCompany()`, `null` ⇒
`COMPANY_REQUIRED` (trừ platform admin chưa chọn công ty ⇒ `null`, giữ hành vi bootstrap hiện có). Không có request context ⇒ `PERMISSION_DENIED`. Không đọc từ JSON —
**FE không đổi**.

### D4 — Quy ước chữ ký (rule `designs/of1-tmsv2/rules/backend.md`)
`@RpcMethod` và hàm service public gọi chéo: `(ClientContext client, [ICompany company,] ...params)`.
- `ICompany` khi hàm thuộc / lọc theo công ty; **bỏ** với API master data toàn hệ thống (địa lý, đơn vị tính, danh mục
  app, ping, "của tôi").
- Kiểm tra lúc khởi động (cùng chỗ kiểm `app` / `shared`): tham số đầu là `ClientContext`; `ICompany` nếu có thì đứng
  thứ hai ⇒ sai thì **không khởi động**.
- Thay `guard.workingCompanyId()` / `ClientContext.requireCompanyId()` / `ClientContext.current()` trong service bằng
  `company.getId()` / `client`. Hạ tầng (RbacGuard, AccessLoader, AuditEntityListener, filter) vẫn được đọc
  `ClientContext.current()`.
- Gọi chéo service ⇒ truyền tiếp `client`, `company`.

### D5 — SQL select qua GroovySql
Mọi `SELECT` trong service / hạ tầng security chuyển sang `sql/security/*.groovy` (hoặc `sql/<module>/`), chạy qua
`SqlQueryManager` (`queryForListCamel` / `query(mapper)`). Câu ghi (INSERT / UPDATE / DELETE / upsert) giữ nguyên.
Tham số đặt tên, không nối chuỗi giá trị.

## 4. Assumptions
- A1 Platform admin không chọn công ty ⇒ `ICompany` = `null` (không lỗi) — giữ bootstrap khi DB chưa có công ty.
- A2 ~~cache cùng `AccessCache`~~ → bỏ cache sau review (dữ liệu luôn mới).
- A4 Hàm khai báo `ICompany` mà người gọi chưa chọn công ty bị chặn ngay ở dispatcher, kể cả các nhánh trả rỗng trước đây (vd `findVehicleLocations([])`) — chấp nhận.
- A3 Lọc dữ liệu theo scope (`OWN` / `DEPARTMENT` / `BRANCH` / `COMPANY`) **không** nằm trong change này → `rbac-data-scope`.

## 5. Work breakdown

≥ 2 module, ~92 hàm ⇒ chia WP. Nhánh `ai/service-context-params`; con `ai/service-context-params-wp<n>`.

| WP | Mục tiêu | File sở hữu | Phụ thuộc | Agent |
|---|---|---|---|---|
| WP0 | `ICompany`, `CompanyContext`, `CompanyContextLoader`, `ClientContext.company`, filter, dispatcher inject + `COMPANY_REQUIRED`, kiểm tra khởi động, rule backend, test support (`RbacITSupport`, `TestCompanyContext` helper `client()` / `company()`) | `security/ICompany.java`, `security/CompanyContext*.java`, `ClientContext.java`, `ClientContextFilter.java`, `RpcDispatcher.java`, validator khởi động, `RbacITSupport.java`, `tms/.../TestCompanyContext.java`, `rules/backend.md` | — | AI |
| WP1 | Service security admin: `SecurityRoleService`, `DepartmentService`, `CompanyUserService`, `OverrideService`, `AccessService` — chữ ký + SELECT → Groovy + IT | các file đó + `sql/security/*` mới của chúng + IT tương ứng | WP0 | agent 1 |
| WP2 | Hạ tầng security SELECT → Groovy: `AccessLoader`, `RbacGuard`, `AppCatalogSync`, `RoleRules` | các file đó + `sql/security/access/*` mới + IT tương ứng | WP0 | agent 2 |
| WP3 | Service core còn lại: Account, Company, Geo, Location, Unit, UIGridFavorite, Ping | các service + IT | WP0 | agent 3 |
| WP4 | Module tms: fleet (GPS, Transporter, Vehicle), demo | `module/tms/**` | WP0 | agent 4 |
| WP5 | Tích hợp + toàn bộ test + review độc lập | — | WP1–4 | agent review |

Số agent: **5** (4 song song + 1 review; trần 6). Rủi ro: test "kiểm tra khởi động trên class thật" chỉ xanh khi
WP1–4 merge đủ (mỗi WP bỏ qua lỗi của module khác); DB local dùng chung khi chạy IT; WP1 / WP2 cùng thư mục
`sql/security` — tách thư mục con (`sql/security/admin/` cho WP1, `sql/security/access/` cho WP2).

## 6. Kết quả / Outcome (2026-12-14)

| WP | Commit | Kết quả |
|---|---|---|
| WP0 | `61a6354` | `ICompany` + loader + inject + check chữ ký + test support; sửa lỗi thiếu `RbacSettings` trong IT công ty (từ `120883a`) |
| WP1 | `bbe37f4` | 45 RPC security admin (`AccessService` không `ICompany` — theo account); 19 SELECT → `sql/security/admin/` |
| WP2 | `f1180eb` | 18 SELECT hạ tầng → `sql/security/access/`, `sql/security/app/`; chữ ký giữ nguyên |
| WP3 | `e888ae1` | 35 RPC core (Company có `ICompany`; Account / Geo / Location / Unit / Ping / GridFavorite chỉ `client`) |
| WP4 | `06d2dc6` | 18 RPC fleet (`findAllPlugins` chỉ `client`); Logic nhận `company`; `FleetScope.companyId` |
| WP5 | `37559e0`, `be632cc` | Check chữ ký lúc khởi động; không còn SELECT inline trong `core/security`; fix review |

Review độc lập: 0 CRITICAL / HIGH; 5 LOW — L1/L3/L5 (cache cũ) xử lý bằng bỏ cache, L2 thêm test, L4 `PERMISSION_DENIED` khi không có context.
Test: core + tms 442, chỉ 3 lỗi có sẵn (Geo 1, Location 2). App boot OK (check chữ ký trên class thật).
