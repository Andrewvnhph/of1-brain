# Backend rules — of1-tms (Java / Spring)

Quy ước bắt buộc cho code backend `of1-tms` (`module/core`, `module/tms`). AI và dev cùng tuân theo; review chặn khi vi phạm.
EN: mandatory conventions for of1-tms backend code; reviews block on violations.

## 1. Chữ ký hàm service / Service signatures (openspec `service-context-params`)

```java
@RpcMethod(app = CoreApps.ROLE, op = AppOp.VIEW)
public RoleDetail getById(ClientContext client, ICompany company, Long id) { ... }

@RpcMethod(shared = RpcShared.LOOKUP)              // master data toàn hệ thống: không ICompany
public List<Province> searchProvinces(ClientContext client, SqlQueryParams params) { ... }
```

- Tham số **thứ nhất luôn là `ClientContext client`** (danh tính người gọi). Tham số **thứ hai là `ICompany company`**
  khi hàm thuộc / lọc theo công ty; sau đó mới tới các tham số nghiệp vụ.
  EN: first parameter is always `ClientContext`; second is `ICompany` when the method is company-bound; then the rest.
- **Bỏ `ICompany`** với API master data toàn hệ thống (địa lý, đơn vị tính, danh mục app, ping, "của tôi" theo account).
  EN: omit `ICompany` for global master data.
- Dispatcher inject hai tham số này **theo kiểu**, không đọc từ body ⇒ FE không gửi, body không giả được.
  Hàm khai báo `ICompany` mà người gọi chưa chọn công ty ⇒ `COMPANY_REQUIRED` (platform admin ⇒ `null`).
  EN: injected by type, never from the body; missing company ⇒ `COMPANY_REQUIRED` (platform admin ⇒ `null`).
- Khởi động **thất bại** nếu `@RpcMethod` sai thứ tự (`AppCatalogSync.validateRpcSignatures`).
  EN: startup fails on a wrong order.
- Trong service: dùng `client` / `company.getId()`; **không** gọi `ClientContext.current()`, `guard.workingCompanyId()`,
  `ClientContext.requireCompanyId()`. Chỉ hạ tầng (filter, `RbacGuard`, `AccessLoader`, audit listener) được đọc ThreadLocal.
  EN: services use the parameters, not the ThreadLocal; only infrastructure reads it.
- Gọi chéo service ⇒ truyền tiếp `client`, `company`.
  EN: service-to-service calls pass them along.
- **Phòng ban** của user không phải tham số: `company.getDepartmentId()` / `getDepartmentPath()` (1 user 1 phòng / công
  ty; `null` = chưa phân). Cây: `parent_path` gồm cả chính nút ⇒ cây con = `parent_path LIKE :path || '%'`.
  EN: the user's department comes from `ICompany`, never a parameter; subtree = path prefix.
- Test: `RbacITSupport.client()` / `company()` (core), `TestCompanyContext.client()` / `company()` (tms).

## 2. SQL

- Mọi câu **SELECT** viết trong file Groovy `module/<m>/src/main/resources/sql/<module>/[<sub>/]<Name>Sql.groovy`
  (extends `SqlBuilder`). **Không** viết SELECT inline bằng `jdbc.query*`.
  EN: every SELECT lives in a Groovy SQL file; no inline `jdbc.query*` selects.
- **Gọi theo đúng một mẫu** (dev 2026-12-14): hằng số đường dẫn `*_SQL` + `SqlQueryParams` + `queryForListCamel`:

  ```java
  private static final String ACCOUNT_SEARCH_SQL = "sql/account/AccountSearchSql.groovy";

  var p = params != null ? params : new SqlQueryParams();            // từ FE, hoặc tự dựng: new SqlQueryParams().addParam("companyId", id)
  return sqlQueryManager.queryForListCamel(ACCOUNT_SEARCH_SQL, p.toParams());
  ```

  **Không** dùng `sqlQueryManager.query(path, params, RowMapper)` / `queryForList` / `Map.of` / `HashMap` tự dựng.
  Kết quả là `List<SqlMapRecord>` (openspec `sql-map-record`): vẫn là `LinkedHashMap` khoá camelCase (JSON trả FE như
  cũ), ngày giờ là chuỗi compact. Đọc giá trị bằng getter có kiểu — `r.getLong("id")`, `r.getString("code")`,
  `r.getEnum("level", FieldLevel.class, FieldLevel.READ)`, `r.getBoolean("member", false)`, `r.getInstant("expiresAt")`,
  `SqlMapRecord.getIds(rows)`. **Không** ép kiểu tay trên dòng SQL (`((Number) r.get(..)).longValue()`, `(String) r.get(..)`)
  và không viết helper `lng` / `asLong` / `bool` / `instant` — `SqlCallPatternGlobalTest.noHandCastOfSqlRows` chặn.
  Thiếu khoá → `null` (dùng bản có `def` nếu cần mặc định); sai kiểu → `IllegalStateException`. Cột bị bảo mật cột che
  (MASKED) là chuỗi che: chỉ đọc bằng `getString`.
  EN: always a `*_SQL` constant + `SqlQueryParams` + `queryForListCamel`; no RowMapper / queryForList / hand-built maps;
  rows are `SqlMapRecord` (still a camelCase `LinkedHashMap`, JSON unchanged) read with typed getters; no hand casts or
  helpers on SQL rows (guard test); missing → `null`, wrong type → `IllegalStateException`; a masked column is a string.
- **`var` chỉ khi vế phải cho thấy kiểu** (dev 2026-12-16; theo OpenJDK *LVTI Style Guidelines* P2 / P3 / G3 / G6 —
  https://github.com/openjdk/amber-docs/blob/master/site/guides/lvti-style-guide.md):
  1. Dùng `var` khi vế phải đã nói rõ kiểu: `new X(...)`, factory có tên kiểu, literal rõ ràng
     (`var p = new SqlQueryParams();`).
  2. **Ghi kiểu tường minh** khi vế phải là lời gọi hàm mà tên không cho biết kiểu trả về — bắt buộc với dòng SQL:
     `List<SqlMapRecord> rows = sqlQueryManager.queryForListCamel(...)`, `SqlMapRecord row = ….get(0)`,
     `for (SqlMapRecord r : sqlQueryManager.queryForListCamel(...))`. Guard: `SqlCallPatternGlobalTest.sqlRowsDeclaredWithTheirType`.
  3. Không ghép `var` với diamond `<>` hay generic rỗng (`var q = new PriorityQueue<>()` → `PriorityQueue<Object>`;
     `var l = List.of()` → `List<Object>`).
  EN: `var` only when the right-hand side shows the type; explicit types when a method call's name doesn't (always for
  SQL rows, guard test); never `var` with diamond or an empty generic call.
- Câu ghi (INSERT / UPDATE / DELETE / upsert) được viết inline (`NamedParameterJdbcTemplate`) hoặc qua JPA.
  EN: writes may stay inline or go through JPA.
- Tham số luôn **đặt tên** (`:companyId`); chỉ ghép chuỗi cho phần cấu trúc (điều kiện tuỳ chọn), không ghép giá trị.
  EN: always named parameters; string-build structure only, never values.
- Đường dẫn cây (`parent_path`) so sánh bằng `LIKE :path || '%'`.

## 3. Phân quyền / Access control (openspec rbac, rbac-access-ui, rbac-company-local-access)

- **Luôn kiểm quyền** — không có công tắc (`of1.rbac.enforce-app-access` đã bỏ 2026-12-15). Sau khi deploy, platform admin
  (Keycloak `tms-platform-admin` → role dựng sẵn `PLATFORM_ADMIN`) thiết lập phòng ban / role.
  EN: access is always enforced (switch removed); the platform admin prepares departments and roles after a deploy.
- Mọi `@RpcMethod` khai `app` + `op` (`AppOp.VIEW / WRITE / DELETE …`) **hoặc** `shared` (`RpcShared.SELF`, `LOOKUP`); thiếu cả hai ⇒
  khởi động thất bại (`validateRpcMethods`). App mới khai trong catalog (`CoreApps` / `FleetApps`…) và hằng số FE `APPS` (FE rule §10).
  EN: every RPC declares `app` + `op` or `shared`; new apps go in the catalog and the FE `APPS`.
- **Một hàm, nhiều app — không viết hàm trùng việc** (dev 2026-12-17): màn hình của app khác cần dùng một RPC sẵn có (vd ô chọn xe
  trên màn điều vận) ⇒ thêm app đó vào **mảng** `app`, **không** tạo hàm mới làm cùng việc:
  `@RpcMethod(app = {FleetApps.VEHICLE, TmsApps.DISPATCH}, op = AppOp.VIEW)`. Người gọi cần `op` trên **một trong** các app
  (`RpcDispatcher.checkAppAccess`). App đầu tiên là app gốc của hàm. Module core không phụ thuộc tms ⇒ ghi id dạng chuỗi
  (hằng `static final` có chú thích); `validateRpcMethods` bỏ qua app của module không nạp trong context, nhưng sai tên trong
  module đã nạp vẫn lỗi, và phải có ít nhất 1 app được khai. Chỉ mở VIEW / LOOKUP kiểu tra cứu; hàm ghi vẫn thuộc app gốc.
  EN: one method, several apps — never a duplicate method doing the same job: list the extra app in the `app` array; the
  caller needs `op` on any one of them; the first app is the method's own. Core uses string ids for tms apps (core doesn't
  depend on tms); the startup check skips apps of modules absent from the context but still catches typos inside a loaded
  module and requires one declared app. Open read/lookup methods this way; writes stay with the owning app.
- Cần thêm quyền của app khác trong cùng hàm ⇒ `guard.requireApp(app, op)`; phạm vi công ty ⇒ `guard.checkCompanyInScope(id)`.
  EN: a second app → `requireApp`; company scope → `checkCompanyInScope`.
- **Role cá nhân chỉ có hiệu lực ở đúng công ty được gán** (không kế thừa xuống công ty con — `include_children` đã bỏ). Role của
  phòng ban không kế thừa xuống nhóm con. Định nghĩa role công ty mẹ vẫn dùng chung xuống cây (chọn để gán).
  EN: personal roles apply only at their company; department roles don't flow to sub-groups; parent role definitions stay shareable.
- **Admin cuối cùng**: mọi thao tác có thể làm giảm quyền (đổi / bỏ phòng, ngừng user / phòng / role, gỡ role, sửa role, thu
  hồi ngoại lệ) chạy trong `guard.guardLastAdmin(companyIds, () -> { …mutate… })` ⇒ `MEMBER_LAST_ADMIN` nếu công ty mất người
  cuối có Sửa `core.member`. Chỉ sửa entity **bên trong** supplier.
  EN: any access-reducing change runs inside `guardLastAdmin`; mutate only inside the supplier.
- **Lỗi RPC = mã tiếng Anh + câu tiếng Anh cho dev + `params`** (dev 2026-12-15):
  `new RpcException("MEMBER_LAST_ADMIN", "company " + code + " would have no account managing users", RpcException.params("companyId", id, "companyCode", code))`.
  Câu cho người dùng (tiếng Việt) **do frontend dựng** từ mã + `params` (`webui/tms/src/errorMessages.ts`, FE rule §13). Mã mới ⇒ thêm dòng ở
  bảng đó (guard `tms/src/__tests__/errorMessages.test.ts`). Đối tượng nằm ngoài cây công ty của người gọi: không đưa mã của nó vào params.
  EN: RPC errors = English type + English developer message + params; the frontend words them; a new code needs a line in the
  frontend table (guarded); never put codes of objects outside the caller's company tree into params.

## 4. Liquibase

- Thay đổi schema / dữ liệu = **file changeset mới** `module/<m>/src/main/resources/db/changelog/changes/<yyyyMMddHHmmss>-<tên>.sql`
  (`--liquibase formatted sql`, `--changeset ai:<cùng id>`, dòng `--comment:` nêu lý do); **không sửa** changeset đã chạy.
  EN: schema / data changes go in a new formatted-SQL changeset; never edit an applied one.
- Changeset idempotent khi có thể (`IF EXISTS` / `ON CONFLICT DO NOTHING`); dữ liệu cũ phải được xử lý rõ (chuyển, giữ, hay xoá) và ghi
  trong `--comment`.
  EN: idempotent where possible; say what happens to existing data.
- Task lớn: chỉ WP nền tảng (WP0) tạo changeset (brainstorms/CLAUDE.md). DB dev `of1_tms` drop được — báo dev trước khi cần drop.
  EN: in large tasks only WP0 adds changesets; the dev DB may be dropped after telling the dev.
