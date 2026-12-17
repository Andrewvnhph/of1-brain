# page-context-backend — gọi backend qua `PageContext` / call the backend through `PageContext`

> TODO: `brainstorms/of1-tmsv2/ui-design-system.md` ("Gọi backend qua `PageContext`", prereq của `rbac`).
> Repo: `/c/OF1/of1-tms-platform/of1-tms/` · `webui/ui` + `webui/tms` · nhánh `ai/page-context-backend` (từ `develop`).

## 1. Hiện trạng / Current state
- `renderUI(appContext, pageContext)` đã cấp 2 context cho mọi màn; `PageContext` giữ `appCtx` + `backendServer` (mặc định `'default'`, popup kế thừa).
- Promise-wrapper bị chép 2 lần: `AppBackend` (private trong `ui/src/entity/DbEntityList.tsx`) và `PageBackend` (`tms/src/settings/unit/unitBackend.ts`, kèm interface tạm `AppContextLike`…). `ai/company-hierarchy` cũng import `unitBackend`.
- `DbEntityListPlugin.loadData` không có `withFail` → search lỗi ⇒ grid skeleton mãi (Unit phải override `loadData`).
- `AppRegistry.CreatePageContent` = `(any, any)`; `PageContext.CreatePageContent` đã có kiểu thật.
EN: both contexts already reach every screen; the promise wrapper is duplicated; the default list loader hangs on errors; the registry type is `any`.

## 2. Thiết kế / Design
| # | Thay đổi | File |
|---|---|---|
| 1 | `callBackend(appContext, server, service, method, params): Promise<T>` — server rỗng ⇒ config mặc định; lỗi ⇒ reject `BackendError` (`message` = `errorMessage ?? errorCode ?? 'backend error'`, `code` = `errorCode`, `response`) | `ui/src/app/backend/callBackend.ts` (mới) |
| 2 | `PageContext implements IGridBackend`: `call<T>(service, method, params)` → `callBackend(appCtx, backendServer, …)` | `ui/src/app/PageContext.ts` |
| 3 | `DbEntityList`: `config.backend = props.pageContext`; xoá `AppBackend` | `ui/src/entity/DbEntityList.tsx` |
| 4 | `DbEntityListPlugin.loadData`: Promise qua `callBackend` (server = `backend.backend ?? pageContext.getBackendServer()`); thành công ⇒ `update(data ?? [])`; lỗi ⇒ `update([])` + `notificationShow('danger', 'Load <entityLabel> failed', msg)`; luôn `markLoading(false)` + `forceUpdate()` | như trên |
| 5 | `AppRegistry.CreatePageContent` = type của `PageContext` | `ui/src/app/AppRegistry.ts` |
| 6 | Unit: xoá `unitBackend.ts` + test; xoá override `UnitListPlugin.loadData`; `UnitPage` / `BBRefUnit` dùng `pageContext` | `tms/src/settings/unit/*` |

- Cách dùng / Usage: list → `DbEntityListPlugin` + `{ service, searchMethod }` (mẫu `LocationList`); lệnh khác → `await this.props.pageContext.call(service, method, params)`; nơi cần `IGridBackend` (plugin, VGrid) → truyền `pageContext`.
- `BackendError.code` để màn hình phân biệt lỗi nghiệp vụ (vd `PERMISSION_DENIED` của `rbac`).
- Không đổi `HttpBackendCall` / callback API (code cũ vẫn chạy).
- Rule sync VGrid (of1-tms → tmsv2) không áp dụng: sửa trực tiếp tmsv2, không đụng `wbootstrap/grid`.

## 3. Ảnh hưởng nhánh khác / Other branches
`ai/company-hierarchy` (`CompanyPage.tsx`, `CompanyListPlugin.ts`) import `../unit/unitBackend` → khi merge sau nhánh này: đổi `new PageBackend(appContext, pageContext)` → `pageContext` (ghi vào `brainstorms/of1-tmsv2/company.md`).

## 4. Task
1. RED `ui/src/app/__tests__/callBackend.test.ts` + `PageContext.test.ts`; RED `ui/src/entity/__tests__/DbEntityList.test.tsx` (backend = pageContext, loadData success / fail ends loading + notifies).
2. GREEN 1–5.
3. Unit: cập nhật test (`registerUnitSetting`, `UnitListPlugin` không còn override), xoá `unitBackend*`; GREEN.
4. `vitest` ui + tms xanh; `tsc` không thêm lỗi so với baseline (ui 28, tms 30, host 37); `/code-review`.

## 5. Assumption
- A1 Thông báo lỗi load mặc định: `Load <entityLabel ?? 'data'> failed` (Unit trước là `Load units failed`).
- A2 `BBRefUnitProps.appContext` giữ (optional) cho tương thích API cũ, không dùng nữa.

## 6. Rev 2 — theo of1-tms (dev chốt 2026-12-09) / aligned with of1-tms
Tham khảo of1-tms (`/c/OF1/of1-platform/of1-tms/webui`): `PageContext` của of1-webui chỉ giữ `backendServer`; ~500 chỗ gọi `appContext.getBackendConfigs().getBackendConfig("tms").createHttpBackendCall(...).withSuccessData(...).call()`; promise adapter `ui/src/vgrid/entity/AppGridBackend.ts` (`DbEntityListV2`).
**Thay §2 dòng 1–3** (commit `3e442de`):
| Cách gọi | Dùng khi |
|---|---|
| `pageContext.createHttpBackendCall(service, method, params).withSuccessData(cb).call()` | **mặc định** cho màn hình (giống of1-tms, server theo trang thay vì ghi cứng `"tms"`) |
| `pageContext.getBackend()` → `AppGridBackend` (Promise, `IGridBackend`) | plugin, VGrid, chỗ cần `await` |
| `AppGridBackend(appContext, name \| () => name)` | adapter, cùng tên / chữ ký of1-tms; lỗi = `BackendError` (giữ `code`) — nên port ngược về of1-tms |
Bỏ `PageContext.call()` + `implements IGridBackend` (`app` không phụ thuộc grid). Tên `createHttpBackendCall` (không `createBackendCall` — of1-webui dùng tên đó cho WS + REST).
EN: rev 2 follows of1-tms: callback builder on the page context by default, AppGridBackend adapter for promises.
