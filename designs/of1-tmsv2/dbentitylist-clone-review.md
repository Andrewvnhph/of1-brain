# Review — Clone VGrid + DbEntityList (of1-webui → of1-tms)

> Type: research / review (no code). Date: 2026-12-01.
> Source: `/c/OF1/forgejo/of1-platform/of1-webui/src` (HEAD `d28fe42`)
> Target: `/c/OF1/forgejo/of1-tms-platform/of1-tms/webui/ui/src` (`@of1-tms/ui`, HEAD `96a3d98`)
> Constraint (dev): những gì of1-tms đã có thì KHÔNG copy — appContext, pageContext, inputs, icons.
> EN: anything of1-tms already has is NOT copied — appContext, pageContext, inputs, icons.

## 1. Hiện trạng / Current state

| Module | of1-webui (source) | of1-tms (target) | Kết luận / Verdict |
|---|---|---|---|
| `wbootstrap/grid` (VGrid) | 38 files | 40 files — 31 khác, +2 riêng (`FavoriteService.ts`, `TreeAggregationDisplayModel.ts`) | **Không clone lại**. tms đã fork và đi trước (Favorites, IGridBackend, IGridLocale, drag reorder, fill-down, fixed-col wheel…). Copy đè = mất tính năng. EN: do NOT re-clone; tms fork is ahead. |
| `entity/DbEntityList.tsx` | 602 dòng, full feature, 266 file dùng | 119 dòng, bản rút gọn (load + render + skeleton), 5 file dùng (geo/*, demo) | **Đây là phần cần port**. EN: this is the real gap. |
| `app/AppContext`, `PageContext`, `AppComponent` | có | có (bản tms riêng) | Skip — chỉ bổ sung method thiếu (xem §3). |
| `wbootstrap/input` | 7 files | 7 files (đã có) | Skip. |
| `wbootstrap/core` | 26 files | 26 files (13 khác — bản tms giữ nguyên) | Skip. |
| Icons | `react-feather` | `react-feather` + `components/icons.ts` | Skip. |
| `util/*`, `i18n` (`getT`) | có | có | Skip. |
| `wbootstrap/sql` | 4 files (~590 dòng) | **không có** | Copy. |
| `wbootstrap/tree` (VTree) | 2 files (~350 dòng) | **không có** | Copy (chỉ khi cần Explorer). |

Grid API mà DbEntityList gốc gọi (`DBRecord`, `addOrUpdateByRecordId`, `addOrUpdateRecordListById`,
`getSelectedRecordIds`, `removeSelectedDisplayRecords`, `getRecordById`, `VGridEditorProps`,
`forceUpdateView`) + `bs.dialogConfirm`, `bs.notificationShow` **đều đã có** trong tms → không phải đụng grid.
EN: every grid/core API the original DbEntityList calls already exists in tms — no grid changes required.

## 2. Danh sách file cần mang sang / Files to bring

| File (source) | Dòng | Deps | Ghi chú |
|---|---|---|---|
| `entity/DbEntityList.tsx` | 602 | sql, tree, server, app, BeanObserver, DbEntityBackend, VExplorer, EntityList, Dependency | **Merge**, không đè: giữ `AppBackend implements IGridBackend`, `SkeletonTable`, backend name dạng string của bản tms. |
| `entity/BeanObserver.tsx` | 463 | util, grid, input | Copy nguyên — deps đã có. |
| `entity/DbEntityBackend.tsx` | 27 | — | Copy nguyên (enum `ExplorerActions`, `ModifyBeanActions`). |
| `entity/EntityList.tsx` | 106 | app, grid, sql | Copy — cần `RecordFilter`, `ExcludeRecordIdFilter`. |
| `entity/VExplorer.tsx` | 75 | tree, core, app | Copy nếu port `DbEntityExplorer`. |
| `entity/Dependency.tsx` | 3 | i18n | Copy (`T = i18n.getT(['entity'])`). |
| `wbootstrap/sql/*` | ~590 | **path alias** `util/common`, `util/TimeUtil`, `wbootstrap/input`, `i18n` | Copy + đổi alias → relative import (tms quy ước 0 alias, commit `7b17eb1`). |
| `wbootstrap/tree/*` | ~350 | **path alias** `util/common`, `wbootstrap/core`; `react-window` | Copy + đổi alias → relative. `react-window` đã bundle sẵn. |

Tổng ≈ 2.200 dòng. EN: ~2.2k lines total, mostly verbatim copies; only DbEntityList needs a real merge.

## 3. Khoảng trống API phải adapt / API gaps to adapt

| Source dùng | tms hiện có | Đề xuất / Proposal |
|---|---|---|
| `server.BackendResponse` | `RestResponse` (`app/backend`) | map type. |
| `server.HttpBackendCall`, `SuccessCallback` | `HttpBackendCall` (`app/backend`, có `withSuccess/withSuccessData/withFail/withEntityOpNotification`) | dùng bản tms; `ui/src/server/index.ts` chỉ là stub → không dùng. |
| `server.BackEndServer`, `BackendContext` | `PageContext.getBackendServer(): BackEndServer` (string) | `DbEntityListBackendConfig.backend?: string` (giữ kiểu tms), bỏ `context`. |
| `appContext.DO_NOT_USE_serverPOST/GET` | không có | **Bỏ** (deprecated) → dùng `createHttpBackendCall`. |
| `DO_NOT_USE_changeStorageState` (`getRestClient().put`) | không có | **Bỏ**; dùng `backendChangeState` qua RPC. |
| `pageContext.hasUserWriteCapability()` | **không có** | Thêm vào tms `PageContext`, nối với `PermissionLoader`/`ClientContext` (TODO security #1); tạm default `true`. |
| `pageContext.back()` | có | OK. |
| `app.AppComponentProps` | `entity/AppComponent.ts` | OK. |

## 4. Rủi ro / Risks

1. **Phá 5 list hiện có** (`CountryList`, `ProvinceList`, `WardList`, `LocationList`, `ShipmentTreeList`): `searchParams: any` → `sql.SqlSearchParams | null`, `searchMethod` bắt buộc → optional. Cần giữ backward-compat hoặc sửa 5 file cùng lúc.
   EN: changing plugin typings can break the 5 existing tms lists — keep compat or migrate them together.
2. **Không dùng `diff`/copy đè grid**: mọi fix VGrid từ of1-webui sau này phải cherry-pick thủ công (2 fork đã lệch 31 file).
   EN: never overwrite grid; future upstream fixes need manual cherry-picks.
3. **BE contract**: `backendDelete` / `backendChangeState` gọi `deleteMethod` / `changeStorageStateMethod` — BE tms (`@RpcMethod`) phải có method tương ứng, nếu không UI có nút nhưng gọi lỗi.
4. **Bundle size** `@of1-tms/ui`: +sql +tree ~ +40–60KB (ước lượng), chấp nhận được; thêm sub-path export `sql`, `tree` vào `tsup.config.ts` + `package.json`.
5. **i18n namespace** `entity` phải có file dịch trên host, nếu không `T()` trả về key.

## 5. Đề xuất thực hiện / Recommended plan (khi dev duyệt)

1. Copy `wbootstrap/sql`, `wbootstrap/tree` → sửa alias sang relative → `pnpm build` xanh.
2. Copy `DbEntityBackend`, `Dependency`, `EntityList`, `BeanObserver`, `VExplorer`.
3. Merge `DbEntityList.tsx`: lấy toàn bộ API source (searchParams helpers, recordFilter, updateByRecordId/addOrUpdate*, backendDelete/ChangeState, onSelect/onMultiSelect/needSelector, `VGridEntityListEditor`, `DbEntityExplorer`, `VGridButtonMultiSelect`) + giữ `AppBackend`/`SkeletonTable`.
4. Thêm `PageContext.hasUserWriteCapability()`.
5. Export từ `entity/index.ts`; sửa 5 list hiện có; test (TDD) cho `DbEntityListPlugin` (searchParams, recordFilter, addOrUpdateByRecordId).

Ước lượng / Estimate: ~1–1.5 ngày. Go ✅ (rủi ro thấp vì grid API đã đủ).
