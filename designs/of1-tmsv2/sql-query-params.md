# of1-tmsv2 — `SqlQueryParams` (port gọn từ of1-tms)

> Status: design (2026-12-09) · source: `of1-platform/of1-core/module/data/.../db/query/SqlQueryParams.java` (+ `SearchFilter`, `OptionFilter`, `RangeFilter`, `OrderBy`, `FieldFilter`, `ExecutableSqlBuilder`)
> Target: `of1-tms-platform/of1-tms` `module/core/.../core/sql/`

## 1. Hiện trạng / Current state

- tmsv2: mỗi màn có 1 DTO riêng `*SearchRequest` + `toParams()` (Unit, Company, Location, Account, GPSConfig, Transporter, Vehicle; Geo dùng `{ req }` tương tự). Frontend gửi `{ req: { search, ... } }`.
  EN: one DTO per screen; the frontend sends `{ req: {...} }`.
- Groovy script kế thừa `SqlBuilder` (named params, an toàn) — `FILTER_BY_PARAM`, `FILTER_BY_OPTION`, `FILTER_BY_RANGE` (`<p>_from/_to`), `SEARCH_BY_PARAM`, `FILTER_BY_STORAGE_STATE` (`state`), `MAX_RETURN` (`limit`).
- of1-tms: 1 class chung `SqlQueryParams { params, filters, optionFilters, rangeFilters, orderBy, maxReturn }`, UI list (`DbEntityListV2`, search panel) dựng sẵn object này.

## 2. Giữ / Keep (JSON tương thích of1-tms)

```java
@JsonInclude(NON_NULL) @Getter @Setter
public class SqlQueryParams {
  Map<String,Object>  params;          // tham số tự do: countryId, gpsConfigId, rootId...
  List<SearchFilter>  filters;         // { name, filterValue }   ("search" = ô tìm kiếm)
  List<OptionFilter>  optionFilters;   // { name, selectOption | selectOptions[] }
  List<RangeFilter>   rangeFilters;    // { name, fromValue, toValue }  (compact datetime dd/MM/yyyy@HH:mm:ss)
  OrderBy             orderBy;         // { selectFields[], sort ASC|DESC }
  int                 maxReturn = 100;

  // builder: addSearchTerm(t) / addParam(k,v) / addOption(name, v...) / addRange(name, from, to) / orderBy(field, sort)
  // read:    getSearchTerm() / getParam(k) / getOptions(name) / getRange(name)
  Map<String,Object> toParams();       // 1 map phẳng cho SqlBuilder
}
```

`toParams()` (thay cả `toSqlParameter` + `toNamedQueryParams`):

| Nguồn / Source | Key trong map | Giá trị / Value |
|---|---|---|
| `filters[name]` | `name` | chuỗi đã trim; `*` → `%`; rỗng → bỏ |
| `optionFilters[name]` | `name` | `List<String>` (`selectOptions` hoặc `[selectOption]`); rỗng / `all` / `none` → bỏ |
| `rangeFilters[name]` | `name_from`, `name_to` | `Timestamp` (parse compact datetime; `to` +999ms); sai định dạng → lỗi `IllegalArgument` |
| `params[k]` | `k` | giữ nguyên; chuỗi rỗng → `null` |
| `orderBy` | `orderBy` | object `OrderBy` |
| `maxReturn` | `limit` | số (SqlBuilder `MAX_RETURN` kẹp ≤ 1000) |

`SqlBuilder` (giữ bản tmsv2, named params) — thêm:
- `ORDER_BY(params, String defaultOrder)`: validate identifier + ASC/DESC (như `ExecutableSqlBuilder.ORDER_BY`), không có thì dùng default.
- `FILTER_BY_STORAGE_STATE` đọc option `storageState` (chuỗi hoặc list), mặc định `ACTIVE` (bỏ key lạ `state`).

## 3. Bỏ / Dropped (và lý do)

| Bỏ / Dropped | Lý do / Why |
|---|---|
| `FieldFilter` (`table`, `tableField`, `filterOp`, `filterType`, `required`), `SqlUtil.createFieldExpression`, constructor theo entity class, `isearch/search/storageState/createdTime` factory, `RangeFilter.clause/AND()`, `SearchFilter.fields/filterExpression/addField` | Sinh SQL phía Java từ metadata entity — tmsv2 viết SQL trong Groovy. EN: Java-side SQL generation from entity metadata; tmsv2 writes SQL in Groovy. |
| `toSqlParameter()` (snake_case, `filter_val_prefix/suffix`, `org_filter_val`) | Trùng `toNamedQueryParams`; chỉ còn 1 `toParams()`. EN: duplicate path. |
| `storageStateDep` / `storageStateValuesDep` | Hack đặt tên; dùng option `storageState`. |
| Đoán ngày theo **độ dài chuỗi** trong `params` | Dễ sai (mã 10 ký tự bị parse thành ngày). Ngày đi qua `rangeFilters`. EN: fragile; dates go through `rangeFilters`. |
| `mergeValue`, `paramClone`, `assertSameFilter`, `supportILike`, `LIKE_OP/ILIKE_OP` | Không dùng ở server; Postgres luôn `ILIKE`. |
| `OptionFilter.options`, `multiple` | Danh sách lựa chọn là việc của UI; multiple suy ra từ `selectOptions`. |
| `MapObject`, `CaseFormat`, `net.datatp.util.*` | tmsv2 không có các lib này → `Map` + helper nhỏ. |
| Literal SQL escape (`SEARCH_BY` với `'...'`) | tmsv2 chỉ dùng `:namedParam`. |

## 4. Migrate

- Backend: thay 7 `*SearchRequest` (+ Geo) bằng `SqlQueryParams`; RPC `search(SqlQueryParams params)`. Tham số riêng → `params` (vd `gpsConfigId`, `countryId`, `rootId/parentId`) hoặc `optionFilters` (vd `groupNames`, `types`, `status`, `storageState`). Giá trị tính thêm (`searchPlate`, `searchNoSpaces`) tính trong service từ `getSearchTerm()`.
- Groovy: đổi key (`state` → `storageState`, …); `SEARCH_BY_PARAM(..., 'search', p)` giữ nguyên.
- Frontend: `ui/src/app/sql/SqlQueryParams.ts` (type + builder `withSearch/withParam/withOption/withRange/withOrder`), plugin list gửi `{ params }`; `searchReqAdapter` → `sqlParamsAdapter`; `BBRefEntityPlugin.createSearchParams`.
- Test: unit test `SqlQueryParams.toParams` + `SqlBuilder.ORDER_BY`; cập nhật các `*ServiceIT`; vitest frontend.

## 5. Assumptions
- A1: JSON giữ tên field như of1-tms để port UI (search panel, filter badge) sau này. EN: keep of1-tms JSON names.
- A2: Không hỗ trợ query không giới hạn — `maxReturn` mặc định 100, kẹp 1000 như `MAX_RETURN` hiện tại.
