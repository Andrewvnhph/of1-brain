# of1-tmsv2 — `SqlMapRecord` (kiểu trả về của `queryForListCamel`)

> Status: design (2026-12-15) · code: **làm sau** (dev 2026-12-15 "viết spec và làm sau")
> Brainstorm: `../../brainstorms/of1-tmsv2/sql-query-params.md` · openspec: `openspec/changes/sql-map-record/`
> Source gốc / origin: `of1-platform/of1-core/module/data/.../db/SqlMapRecord.java` + `lib/common/.../util/ds/MapObject.java`
> Target: `of1-tms-platform/of1-tms` `module/core/src/main/java/com/of1/tms/core/sql/`

## 1. Hiện trạng / Current state

- `SqlQueryManager.queryForListCamel(path, params)` trả `List<Map<String, Object>>`: mỗi dòng là `LinkedHashMap` mới, khoá
  snake → camel, `Date`/`Timestamp` → chuỗi compact (`DateUtil.asCompactDateTime`).
  EN: returns plain `LinkedHashMap` rows, camelCase keys, dates as compact strings.
- tmsv2 không phụ thuộc of1-core (`net.datatp`) → không có `MapObject` / `SqlMapRecord`. 20 file gọi `queryForListCamel`
  (17 core, 3 tms: `GPSConfigLogic`, `TransporterLogic`, `VehicleLogic`); 34 khai báo `List<Map<String, Object>>` ở main,
  6 ở test; ~20 hàm service `public` trả thẳng list này ra RPC (FE nhận JSON).
  EN: no of1-core dependency; 20 caller files, 34 `List<Map<…>>` declarations, ~20 public service methods return the rows to RPC.
- Caller tự ép kiểu: `(String) r.get("code")`, `((Number) r.get("id")).longValue()`; helper lặp: `lng` (`AccessLoader`,
  `CompanyContextLoader`), `bool`, `instant` (`AccessLoader`).
  EN: callers cast by hand; small helpers are duplicated.
- of1-tms cũ: `QueryContext.query(...)` → `List<SqlMapRecord>`; `SqlMapRecord extends MapObject` có `getString`,
  `getLong/getInteger/getDouble` (mặc định 0), `getIds/getIdSet`.

## 2. Nghiên cứu / Research

| Hệ thống / System | Cách làm / How | Ưu / Pros | Nhược / Cons | Nguồn / Source |
|---|---|---|---|---|
| of1-core `SqlMapRecord` (of1-tms cũ) | `extends MapObject` (`LinkedHashMap`) + getter có kiểu | Code cũ quen dùng; vẫn là Map | `getInteger` ép `(Integer)` một `Long` → `ClassCastException`; `getLong` từ chối `BigDecimal`/`Short`; mặc định 0 che giá trị null | code: `of1-core/module/data/.../SqlMapRecord.java`, `lib/common/.../MapObject.java` |
| Spring `NamedParameterJdbcTemplate.queryForList` | `List<Map<String, Object>>`, mỗi dòng 1 Map; `ColumnMapRowMapper` mặc định tạo "linked case-insensitive Map" | Chuẩn Spring, không cần class riêng | Không có getter có kiểu → caller ép kiểu | [NamedParameterJdbcTemplate](https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/jdbc/core/namedparam/NamedParameterJdbcTemplate.html), [ColumnMapRowMapper](https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/jdbc/core/ColumnMapRowMapper.html) |
| jOOQ `Record` | `<U> U get(String fieldName, Class<? extends U> type)` — "Get a converted value from this Record" | Đổi kiểu tập trung qua converter | Cả thư viện mới, không phải Map | [jOOQ Record](https://www.jooq.org/javadoc/latest/org.jooq/org/jooq/Record.html) |
| Record / DTO riêng (RowMapper) | map từng dòng sang `record` Java | Kiểu chặt nhất | Dev đã cấm `RowMapper` (rule backend §2, 2026-12-14); mỗi query 1 class | `designs/of1-tmsv2/rules/backend.md` §2 |

Chọn / Choice: **port gọn `SqlMapRecord`** (vẫn `extends LinkedHashMap`), getter đọc qua `Number` như tinh thần
`Record.get(name, type)` của jOOQ nhưng không thêm thư viện. Loại: giữ Map thường (lặp ép kiểu); jOOQ (quá lớn);
RowMapper/DTO (trái rule §2).
EN: port a lean `SqlMapRecord` (still a `LinkedHashMap`) whose getters convert through `Number`, like jOOQ's typed `get`
without the library. Rejected: plain maps (repeated casts), jOOQ (too big), RowMapper/DTO (forbidden by rule §2).

`unverified`:
- Kiểu Java PgJDBC trả cho `int4/int8/numeric/bool` qua `getObject` (không tìm thấy bảng chính thức) → getter phải nhận
  mọi `Number` và `Boolean`/chuỗi, không giả định `Long`/`Integer`. EN: PgJDBC getObject types not confirmed → accept any `Number`.
- Jackson ghi lớp con của `LinkedHashMap` thành object JSON theo entry (bỏ qua getter bean) — chưa có nguồn chính thức;
  **chặn bằng test** (D4). EN: not sourced; guarded by a test.

## 3. Thiết kế / Design

### D1. Class `com.of1.tms.core.sql.SqlMapRecord`

```java
public class SqlMapRecord extends LinkedHashMap<String, Object> {
  public SqlMapRecord() {}
  public SqlMapRecord(Map<String, ?> src) { putAll(src); }

  String  getString(String k)                 // null → null; khác String → toString()
  String  getString(String k, String def)
  Long    getLong(String k)                   // null → null; Number → longValue(); String rỗng → null; String số → parse
  long    getLong(String k, long def)
  Integer getInteger(String k)                // như getLong, Number → intValue() (KHÔNG ép (Integer))
  int     getInteger(String k, int def)
  Double  getDouble(String k)                 // Number → doubleValue(); String → parse
  BigDecimal getBigDecimal(String k)          // tiền / số lượng: BigDecimal giữ nguyên, Number khác → new BigDecimal(toString())
  Boolean getBoolean(String k)                // Boolean; Number ≠ 0; String "true"/"false"
  boolean getBoolean(String k, boolean def)
  Date    getDate(String k)                   // Date giữ nguyên; String compact → DateUtil.parseCompactDateTime
  Instant getInstant(String k)                // từ getDate
  <E extends Enum<E>> E getEnum(String k, Class<E> type)   // null/rỗng → null

  static List<Long> getIds(List<SqlMapRecord> rows)        // giữ thứ tự, bỏ null
  static Set<Long>  getIdSet(List<SqlMapRecord> rows)
}
```

- **Không** có mặc định 0 ngầm như bản gốc (`getLong(k)` trả `null` khi thiếu); muốn mặc định thì gọi bản có `def`.
  EN: no silent 0 default; use the `def` overload.
- Sai kiểu (vd `getLong` trên `"abc"` hoặc trên `Map`) → `IllegalStateException("<key>: <value> is not a long")`.
- Bỏ khỏi port / dropped: `putBoolean/putInteger/...`, `get(Class)`, `createMapValues`, `getStringArray`, Excel date,
  `dump()`, `Properties` ctor.

### D2. `SqlQueryManager.queryForListCamel` → `List<SqlMapRecord>`

- Mỗi dòng dựng `new SqlMapRecord()` thay `new LinkedHashMap<>()`; chuyển đổi khoá / ngày giữ nguyên.
- `queryForList` và `query(…, RowMapper)` giữ nguyên (đã bị rule §2 cấm dùng ở service; guard test đang chặn).

### D3. Caller

- Biến cục bộ + kiểu trả về `public` của service: `List<Map<String, Object>>` → `List<SqlMapRecord>`
  (`RoleUsage` record theo). Đọc giá trị: `r.getLong("id")`, `r.getString("code")`, `r.getEnum("level", FieldLevel.class)`…
- Xoá helper lặp `lng` / `bool` / `instant` (`AccessLoader`, `CompanyContextLoader`).
- List dựng tay không qua SQL (vd `guard.memberOptions` nếu ghép map) giữ `Map` nếu không đến từ `queryForListCamel`;
  assumption: chỉ đổi chỗ nhận trực tiếp từ `queryForListCamel`. EN: only rows that come from `queryForListCamel` change type.

### D4. RPC / JSON không đổi

- `SqlMapRecord` không khai báo getter bean dạng `getX()` không tham số (mọi getter đều nhận `key`) → không có thuộc
  tính bean nào để Jackson thêm vào. Test `SqlMapRecordJsonTest`: JSON của `SqlMapRecord` == JSON của `LinkedHashMap`
  cùng nội dung (thứ tự khoá giữ nguyên).
  EN: no zero-arg getters; a test asserts the JSON equals that of an equivalent `LinkedHashMap`.

### D5. Rule backend §2

Thay dòng "Kết quả là `List<Map<String, Object>>` … `((Number) r.get("id")).longValue()`" bằng: kết quả là
`List<SqlMapRecord>`, đọc bằng `getLong/getString/getEnum/…`, **không** ép kiểu `(Number)`/`(String)` trên dòng SQL.
Guard test (`SqlCallPatternGlobalTest`) thêm: cấm `List<Map<String, Object>> … = sqlQueryManager.queryForListCamel`.

## 4. Work breakdown

≤ 8 task, 1 tầng (backend), < 1 ngày → **không chia WP / agent** (dưới ngưỡng rule "Task lớn"). Làm tuần tự 1 nhánh.
EN: under the large-task threshold → one branch, sequential.

| # | Việc / Task | File | Test |
|---|---|---|---|
| 1 | RED `SqlMapRecordTest` + `SqlMapRecordJsonTest` → GREEN `SqlMapRecord` | `core/sql/SqlMapRecord.java` | `./gradlew :module:core:test --tests '*SqlMapRecord*'` |
| 2 | RED `SqlQueryManager` trả `SqlMapRecord` (IT có sẵn) → GREEN | `SqlQueryManager.java` | core IT |
| 3 | Caller core (17 file) + `RoleUsage` + test 6 chỗ; xoá helper lặp | `core/**` | `:module:core:test` |
| 4 | Caller tms (3 file) | `tms/fleet/**` | `:module:tms:test` |
| 5 | Guard test cấm `List<Map…> = queryForListCamel` + ép kiểu trên dòng SQL | `SqlCallPatternGlobalTest` | core test |
| 6 | Rule backend §2 | `designs/of1-tmsv2/rules/backend.md` | — |
| 7 | Toàn bộ test (baseline: 3 lỗi có sẵn Geo/Location) + `/code-review` | — | `./gradlew test` |

Nhánh: `ai/sql-map-record` từ `develop` (hoặc nhánh dev chỉ định lúc làm). Rủi ro: nhánh khác đang sửa cùng service
(rbac, partner, tms-bill-trip) → xung đột kiểu trả về khi merge; giảm bằng cách làm sau khi các nhánh đó merge.
EN: risk — other branches touching the same services will conflict on return types; best done after they merge.

## 5. Rà lại / Re-check 2026-12-16 (so với `develop` @ `5877889`)

Spec viết 2026-12-15; sau đó `rbac-field-entity` + `rbac-remove-override` đã merge vào `develop`. Độ lệch:
EN: the spec predates the `rbac-field-entity` merge; drift found:

| # | Lệch / Drift | Ảnh hưởng / Impact | Cập nhật / Update |
|---|---|---|---|
| R1 | `queryForListCamel` giờ gọi SPI `SqlResultGuard`: `RowFilter.apply(List<Map<String, Object>> rows)` sửa dòng **tại chỗ** (`ColumnRules`: `row.remove` / `row.put`) | Generic bất biến → không truyền `List<SqlMapRecord>` vào `apply` được. Vì sửa tại chỗ nên kiểu `SqlMapRecord` vẫn giữ. EN: invariant generics block the call; in-place edits keep the type. | **D6**: `apply(List<? extends Map<String, Object>> rows)` (cả `ColumnRules.apply`). Task 1.3. |
| R2 | Cột bị che (mask) bị thay bằng `String` (`FieldAccessFilter.mask` → `***` / `abc***xyz`), kể cả khi gốc là số | `getLong` / `getInteger`… trên cột đã che → `IllegalStateException` (theo D1). EN: typed numeric getters on a masked column throw. | **D7**: giữ D1 (không nuốt lỗi), có test; code server cần tính toán trên giá trị dùng `queryForList` (không qua guard) — đúng rule §2. |
| R3 | Số file gọi: core **19** (trước 17), tms 3 → **22**, chưa tính hạ tầng `sql/` (`SqlQueryManager`, `SqlResultGuard`, `SqlResultDescriber`); test khai báo `List<Map<String, Object>>`: **10** file (trước 6) | Task 2.1 lớn hơn, vẫn < 1 ngày, 1 tầng | Đếm lại trong tasks. |
| R4 | Helper lặp vẫn còn: `lng` (`CompanyContextLoader`, `AccessLoader`), `bool`, `instant` (`AccessLoader`) | Không đổi | — |
| R5 | rbac đã merge; còn `ai/partner` (+ `ai/partner-rules*`, worktree đang mở) chưa merge | Rủi ro xung đột chỉ còn với partner | Làm sau khi `ai/partner` merge. |

Vẫn ≤ 8 task, 1 tầng → không chia WP. EN: still under the large-task threshold → no WP split.

## 6. Rà lại sau merge `ai/partner` / Re-check after the `ai/partner` merge (2026-12-16, `origin/develop` @ `ae9ad51`)

R5 đã hết: `ai/partner` đã merge (local `ai/partner` còn 2 commit docs/home chưa lên, không chạm SQL). Hạ tầng `sql/`,
`ColumnRules`, `FieldAccessFilter` không đổi so với `5877889` → R1 / D6 giữ nguyên.
EN: R5 is gone; the SQL infrastructure is unchanged since `5877889`, so R1 / D6 stand.

| # | Điều chỉnh / Adjustment | Chi tiết / Detail |
|---|---|---|
| A1 | Caller **27** file (core 22 + tms 5), +5 từ partner | `CompanyLineage` (`((Number) row.get("id")).longValue()`, `instanceof String path`), `CorePartnerService` (`search` trả `List<Map…>`, 5 chỗ `(String) row.get(..Label)`), `CoreExternalSystemService.search`, `VehicleOwnerPolicy.searchOwners`, `VehicleOwnerRoleGuard` (2 chỗ `((Number) row.get(..Count)).longValue()`). |
| A2 | Test khai báo `List<Map<String, Object>>`: **13** file (+3: `CorePartnerServiceIT`, `CorePartnerTreeIT`, `PartnerExternalCodeIT`) | Task 2.1. |
| A3 | **Sửa D7** — tôi viết sai: "đọc để tính toán dùng `queryForList`" trái rule §2 (cấm `queryForList` ở service). Cơ chế đúng: `SqlQueryParams.internalRead()` (cờ `_internalRead`, guard bỏ qua) — có sẵn nhưng **chưa code main nào dùng**; script `sql/security/**` vốn được miễn. | EN: D7 was wrong (rule §2 bans `queryForList`); the right switch is `SqlQueryParams.internalRead()`, which exists but no main code uses yet. |
| A4 | Đọc nội bộ của server **đang đi qua guard**: `CompanyLineage` (id con cháu, `parentPath`), `VehicleOwnerRoleGuard` (đếm). Nếu cột bị che → hiện tại `ClassCastException`, sau port → `IllegalStateException` (cùng lỗi, rõ hơn). Có bị che thật hay không tuỳ catalog cột bảo mật — `unverified` (cột đếm là biểu thức, không có cột nguồn → khả năng không bị che). | **Đã kiểm khi code → bỏ**: chỉ `Transporter` có `@SecuredEntity`; `core_company` không bảo mật; cột đếm là biểu thức → 2 chỗ này không bao giờ bị che, không có test đỏ được ⇒ không thêm `internalRead()`. `CorePartnerService` labels giữ guard. EN: verified while coding — never masked today, so no `internalRead()` change. |
| A5 | 2 chỗ ép kiểu kiểu `instanceof Number` ở `CoreExternalSystemService.ownerCompany`, `VehicleOwnerPolicy.normalizeOwnerFilter` đọc **param**, không phải dòng SQL | Ngoài phạm vi; guard test không được bắt nhầm (chỉ khớp biến nhận từ `queryForListCamel`). |
| A6 | Helper lặp không đổi (`lng`×2, `bool`, `instant`); `KeycloakAdminClient.str` đọc JSON Keycloak, không phải dòng SQL | Ngoài phạm vi. |

Task vẫn **8** (gộp A4 vào 2.1 / 2.2), 1 tầng backend → không chia WP. Nhánh `ai/sql-map-record` tách từ
`origin/develop` (local `develop` đang sau `ae9ad51`).
EN: still 8 tasks (A4 folded into 2.1 / 2.2), backend only → no WP split. Branch from `origin/develop`.
