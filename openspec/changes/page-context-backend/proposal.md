## Why

Mỗi màn tự chép lớp bọc Promise để gọi backend (`AppBackend` private trong `DbEntityList`, `PageBackend` trong `settings/unit/unitBackend.ts`), dù `renderUI` đã cấp `pageContext` chứa đủ `appContext` + `backendServer`. Loader mặc định của `DbEntityListPlugin` không xử lý lỗi nên grid treo ở trạng thái loading. `rbac` cần một cách gọi backend dùng chung (kèm `errorCode`) trước khi làm UI.
EN: the promise wrapper is duplicated per module although `pageContext` already has everything; the default list loader hangs on errors; `rbac` needs a shared call path with error codes.

## What Changes

- `PageContext.createHttpBackendCall(service, method, params)` (callback, giống of1-tms) + `getBackend()` (Promise).
- `AppGridBackend(appContext, name | () => name)` (cùng tên / chữ ký of1-tms) + `BackendError` (`code`, `response`) trong `@of1-tms/ui` app/backend.
- `DbEntityList` dùng `AppGridBackend` làm `VGridConfig.backend`; xoá `AppBackend`.
- `DbEntityListPlugin.loadData` xử lý lỗi: list rỗng, báo lỗi, tắt loading.
- `AppRegistry.CreatePageContent` dùng kiểu thật `(AppContext, PageContext)`.
- Unit: xoá `unitBackend.ts` và override `loadData`; dùng `pageContext`.

## Capabilities

### New Capabilities
- `page-context-backend`: gọi backend dạng Promise qua `PageContext`, loader danh sách có xử lý lỗi.

### Modified Capabilities
(none)

## Impact

- Repo `/c/OF1/of1-tms-platform/of1-tms/` — `webui/ui` (`app/`, `entity/DbEntityList.tsx`), `webui/tms/src/settings/unit/`.
- Không đổi API callback `HttpBackendCall`; code cũ vẫn chạy.
- `ai/company-hierarchy` import `unitBackend` → sửa khi merge (ghi trong `company.md`).
