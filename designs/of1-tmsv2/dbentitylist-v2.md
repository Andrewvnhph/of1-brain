# Design — DbEntityListV2 (TMS-native entity list on VGrid)

> Branch: `ai/dbentitylist-v2` (of1-tms). Date: 2026-12-01.
> Input: `dbentitylist-clone-review.md` (review → direction change by dev).

## Mục tiêu / Goal

Dùng VGrid như 1 bảng mới trong TMS qua `DbEntityListV2` riêng. **Code cũ giữ nguyên**: `entity/DbEntityList.tsx`,
`wbootstrap/grid/*`, `app/*`, 5 list hiện có (`geo/*`, `demo/ShipmentTreeList`) không sửa.
EN: Use VGrid as a new TMS table via a dedicated `DbEntityListV2`. Old code stays untouched.

## Approach

- Không clone 602 dòng gốc; viết lại TMS-native, lấy feature set của bản gốc nhưng dùng primitive của tms.
  EN: rewrite TMS-native with the original feature set, not a verbatim clone.
- **Promise-based backend** qua `IGridBackend.call<T>()` (interface đã có trong grid) thay cho callback `server.*`.
  Plugin không phụ thuộc React/AppContext → test được bằng vitest không cần DOM.
- Không mang `wbootstrap/sql`, `wbootstrap/tree`, `BeanObserver`, `VExplorer` (out of scope v2.0).
- `hasUserWriteCapability()` không có trong tms `PageContext` → V2 dùng prop `writeCap?: boolean` (default `true`) thay vì sửa PageContext.

## File / module boundary (all new, under `webui/ui/src/entity/v2/`)

| File | Vai trò |
|---|---|
| `RecordFilter.ts` | `EntityRecordFilter` interface + `ExcludeRecordIdFilter` (lọc record theo id). Tên khác `grid/model/RecordFilter` để tránh trùng. |
| `AppGridBackend.ts` | `AppGridBackend implements IGridBackend` — AppContext + backend name → Promise. (Bản cũ là private trong `DbEntityList.tsx`.) |
| `DbEntityListV2Plugin.ts` | Logic thuần: searchParams, recordFilter, update/addOrUpdate, `search()`, `deleteRecords()`, `changeStorageState()`. |
| `DbEntityListV2.tsx` | React component: VGridContext, load/reload, loading skeleton + error state, select/multi-select, delete (confirm), change state. |
| `index.ts` | Barrel. Import qua `@of1-tms/ui/entity/v2` (path alias sẵn có) → không sửa `entity/index.ts`. |
| `__tests__/*.test.ts` | vitest. |

Demo: `tms/src/demo/CountryListV2.tsx` + tab trong `DemoPage` (file mới; DemoPage chỉ thêm render). 

## Data model

```ts
interface DbEntityListV2BackendConfig {
  backend?: string;               // backend server name; default = pageContext.getBackendServer()
  service: string;
  searchMethod: string;
  deleteMethod?: string;          // params { entityIds }
  changeStorageStateMethod?: string; // params { request: { entityIds, newStorageState } }
  entityLabel?: string;           // default 'Record'
}
```
`searchParams: P` (generic, default `Record<string, any>`); `setSearchParam(name, value)` — falsy value ⇒ xoá key (giữ hành vi bản gốc, trừ `0`/`false` được giữ lại — fix bug bản gốc).

## Task plan

1. vitest devDep + `test` script cho `@of1-tms/ui`.
2. RED: tests cho RecordFilter, Plugin (params, filter, update, search/delete/changeState, lỗi config), AppGridBackend.
3. GREEN: implement 4 file.
4. Component + demo; `tsc --noEmit` không thêm lỗi mới; `pnpm build` host OK.
5. Review.

## Assumptions

- "DEntityListv2" = `DbEntityListV2`.
- V2.0 không gồm editor (BeanObserver), explorer (VTree), UISearchParams (sql) — thêm ở V2.x nếu cần.
- Delete/changeState chỉ gọi được khi BE có RPC tương ứng; không cấu hình method ⇒ throw rõ ràng.
