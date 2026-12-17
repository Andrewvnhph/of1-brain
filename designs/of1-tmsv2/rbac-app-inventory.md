# rbac-app-inventory — danh sách app và RPC hiện tại / current apps and RPCs

> Task 2.1 của `openspec/changes/rbac-access-ui/tasks.md`. Quét nhánh `ai/rbac` (`/c/OF1/of1-tms-platform/of1-tms/`) ngày 2026-12-11.
> Dev (2026-12-11): **chưa có app nào `PUBLIC`** ⇒ mọi app `ASSIGNED`.
> Op: `V` = VIEW, `W` = WRITE, `D` = DELETE. "đã gắn" = đã có `app` trong code; "đề xuất" = AI đề xuất, chờ dev duyệt.

## 1. Tổng quan / Overview

| | Số lượng |
|---|---|
| Service có `@RpcMethod` | 15 (core 12, fleet 3) |
| RPC | 89 |
| RPC đã gắn `app` | 32 (security: phòng ban, user công ty, role, ngoại lệ) |
| RPC chưa gắn | 57 → 31 gắn app + 11 hệ thống `SELF` + 15 hệ thống `LOOKUP` (sau L1 = a, xem §6) |
| App trong catalog BE (`CoreApps`) | 8 (`core.*`) |
| App đề xuất thêm | 4: `fleet.vehicle`, `fleet.transporter`, `fleet.gps`, `demo.showcase` |
| Trang FE (registry) | 3 app cha · 14 trang con |

## 2. Catalog app đề xuất / Proposed catalog (tất cả `ASSIGNED`)

| App id | Tên | Trạng thái | Trang FE | Service |
|---|---|---|---|---|
| `core.company` | Công ty | có trong catalog | Cài đặt › Công ty | `CoreCompanyService` |
| `core.account` | Tài khoản | có | Cài đặt › Tài khoản | `CoreAccountService` |
| `core.unit` | Đơn vị tính | có | Cài đặt › Đơn vị tính | `CoreUnitService` |
| `core.location` | Địa lý / Địa điểm | có | Cài đặt › Địa lý (tab quốc gia / tỉnh / phường / địa điểm) | `CoreLocationService`, `CoreGeoService` |
| `core.department` | Phòng ban | có | Cài đặt › Phòng ban | `DepartmentService` |
| `core.member` | User công ty | có | Cài đặt › User công ty | `CompanyUserService` |
| `core.role` | Role | có | Cài đặt › Role | `SecurityRoleService` |
| `core.override` | Quyền ngoại lệ | có | Cài đặt › Quyền ngoại lệ | `OverrideService` |
| `fleet.vehicle` | Xe | **mới** | Đội xe › Xe | `VehicleService` |
| `fleet.transporter` | Tài xế | **mới** | Đội xe › Tài xế | `TransporterService` |
| `fleet.gps` | Cấu hình GPS | **mới** | tab "Cấu hình GPS" trong Đội xe › Xe | `GPSConfigService` |
| `demo.showcase` | Demo | **mới** (id phải dạng `<module>.<name>`) | Demo (3 trang con) | — (gọi RPC của `core.location`…) |

## 3. RPC theo app / RPCs per app

### 3.1 Đã gắn (giữ nguyên) — 32
| App | Service | RPC (op) |
|---|---|---|
| `core.member` | `CompanyUserService` | search, personalRoles, assignableRoles, departmentOptions (V) · add, setDepartment, setDefault, changeStatus, assignRole, removeRole (W) |
| `core.department` | `DepartmentService` | search, getById, roles, departmentAccess, memberOptions, assignableRoles (V) · save, changeStatus, addRole, removeRole (W) |
| `core.override` | `OverrideService` | search, memberOptions (V) · save, revoke (W) |
| `core.role` | `SecurityRoleService` | search, getById, compareWithSource, whereUsed (V) · save, copy, changeStatus (W) · delete (D) |

### 3.2 Đề xuất gắn — 46 (bản đầu; sau L1 = a còn 31 — các RPC tra cứu chuyển sang `LOOKUP`, §6)
| App | Service | RPC (op đề xuất) |
|---|---|---|
| `core.company` | `CoreCompanyService` (6) | getById, search, getTree (V) · save, move, changeStatus (W) |
| `core.account` | `CoreAccountService` (2) | search (V) · create (W) |
| `core.location` | `CoreLocationService` (5) | getById, getByCode, search (V) · save (W) · archive (**D**) |
| `core.location` | `CoreGeoService` (7) | searchCountries, searchProvinces, searchWards, loadCountry, loadCountryByCode, loadProvince, loadWard (V) |
| `core.unit` | `CoreUnitService` (8) | search, searchGroups, getById, getByName, convert (V) · save, saveGroup (W) · changeStorageState (**D**) |
| `fleet.vehicle` | `VehicleService` (6) | searchVehicles, loadVehicle, findVehicleLocations (V) · saveVehicle, saveVehicles (W) · deleteVehicles (D) |
| `fleet.transporter` | `TransporterService` (5) | searchTransporters, loadTransporter (V) · saveTransporter, saveTransporters (W) · deleteTransporters (D) |
| `fleet.gps` | `GPSConfigService` (7) | findAllPlugins, searchGPSConfigs, loadGPSConfig (V) · saveGPSConfig, connectVehicles, addVehicles (W) · deleteGPSConfigs (D) |

- `archive` / `changeStorageState` (ẩn khỏi dùng, xoá mềm) đề xuất là **D** — dev có thể chọn W.

### 3.3 RPC hệ thống `SELF` (không gắn app) — 11
| Service | RPC | Lý do |
|---|---|---|
| `AccessService` | getMyAccess, getSession, setMyDefaultCompany | quyền / phiên của chính mình |
| `AccessService` | explainAccess | đã tự kiểm tra trong code: chính mình, hoặc platform admin |
| `AccessService` | listApps | catalog app (ma trận role, test registry) — `INTERNAL` |
| `UIGridFavoriteService` | loadFavorites, saveFavorite, deleteFavorite, markLastUsed | cấu hình lưới cá nhân của user |
| `CorePingService` | ping, pingInternal | kiểm tra kết nối / xác thực |

## 4. Trang FE / Client registry

| App cha | Trang con | `app` |
|---|---|---|
| `demo` | shipment-tree, form-location, form-order | `demo.showcase` (đề xuất) |
| `fleet` | vehicles | `fleet.vehicle` (đề xuất); tab GPS ẩn nếu không có `fleet.gps` |
| `fleet` | transporters | `fleet.transporter` (đề xuất) |
| `settings` | geo | `core.location` (đề xuất) |
| `settings` | accounts | `core.account` (đề xuất) |
| `settings` | departments · company-users · roles · overrides | đã gắn |
| `settings` | my-access ("Quyền thực tế") | trang tự phục vụ → coi như trang khung (không cần app) — xem L3 |
| `settings` | company (`COMPANY_SETTING_CHILD`, Cài đặt › Công ty) | `core.company` (đề xuất) — đăng ký ở `Init.tsx:113` |
| `settings` | unit (`UNIT_SETTING_CHILD`, Cài đặt › Đơn vị tính) | `core.unit` (đề xuất) — đăng ký ở `Init.tsx:112` |

- App cha (`demo`, `fleet`, `settings`) không cần `app` riêng: hiện khi có ≥ 1 con được phép (đã có `isAppVisible`).
- Tile Home cứng trong `webui/host/src/home/apps.ts`: `orders`, `shipments`, `warehouse`, `customers`, `tracking`, `routes`, `reports`, `documents`, `loads` **chưa có app / trang** (chỉ là tile mẫu). Hiện `AppGrid` vẫn hiện chúng (`!cfg ⇒ hiện`). Theo nguyên tắc đóng mặc định → ẩn tile không có trong registry (L4).

## 5. Vấn đề phát hiện / Issues found

- **L1 — RPC tra cứu dùng chéo app (quan trọng)**: picker / ô chọn ở màn khác gọi RPC của app khác — vd form Xe chọn địa điểm gọi `CoreLocationService.search` / `CoreGeoService.*`, form chọn đơn vị gọi `CoreUnitService.search` / `getByName` / `convert`, demo gọi Location. Nếu gắn các RPC này vào `core.location` / `core.unit` (`ASSIGNED`) thì user chỉ có role Đội xe **không chọn được địa điểm / đơn vị**. Phương án:
  - (a) RPC tra cứu (search / get / convert dùng cho picker) vào `SystemRpc` — mọi user `INTERNAL` gọi được; còn trang quản lý vẫn theo app. *gợi ý*
  - (b) Bắt buộc role nào dùng picker cũng phải có VIEW `core.location` / `core.unit` (role mẫu tự kèm).
  - (c) Sau này đánh dấu `core.location` / `core.unit` là `PUBLIC` (chỉ đọc) — dev đang chốt chưa có app `PUBLIC`.
- **L2** `archive` / `changeStorageState` là D hay W?
- **L3** "Quyền thực tế" (`my-access`) là trang tự phục vụ: coi như trang khung (không app) — đồng ý?
- **L4** Tile Home mẫu chưa có trang: ẩn (đóng mặc định) hay xoá khỏi `apps.ts`?
- ~~**L5** Màn Công ty / Đơn vị tính chưa đăng ký~~ — **AI báo nhầm** (grep sai cú pháp); cả hai đã đăng ký ở `Init.tsx:112–113` trên `develop` và `ai/rbac`.

## 6. Dev trả lời (2026-12-11) + RPC hệ thống / Answers + system RPCs

| # | Dev | Áp dụng |
|---|---|---|
| L1 | **a** — RPC tra cứu thành RPC hệ thống; hỏi "RPC hệ thống sẽ ntn" | §6.1 |
| L2 | **Delete** | `CoreLocationService.archive`, `CoreUnitService.changeStorageState` = `D` |
| L3 | **ok** | "Quyền thực tế" (`my-access`) = trang khung, không gắn app |
| L4 | **xoá** | Xoá 9 tile mẫu (`orders`, `shipments`, `warehouse`, `customers`, `tracking`, `routes`, `reports`, `documents`, `loads`) khỏi `webui/host/src/home/apps.ts` |
| L5 | hỏi 2 child dùng làm gì | Là mục menu (trang con) của app Cài đặt: `COMPANY_SETTING_CHILD` → màn **Công ty** (`CompanyPage`: cây Tổ chức / Công ty / Chi nhánh, tạo, di chuyển, đổi trạng thái); `UNIT_SETTING_CHILD` → màn **Đơn vị tính** (`UnitPage`: nhóm đơn vị, đơn vị, quy đổi). Không phải app riêng — gắn `core.company` / `core.unit`. |

### 6.1 RPC hệ thống — cách làm / How system RPCs work (L1)
Khai báo **ngay trên method**, cùng chỗ với `app` (không có file danh sách riêng phải đồng bộ):
```java
@RpcMethod(label = "My Session", shared = RpcShared.SELF)          // dữ liệu của chính user
@RpcMethod(label = "Search Locations", shared = RpcShared.LOOKUP)  // tra cứu cho picker
@RpcMethod(label = "Save Location", access = AccessLevel.INTERNAL, app = CoreApps.LOCATION, op = AppOp.WRITE)
```
- 2 loại:
  - `SELF` — chỉ đọc / ghi dữ liệu **của chính người gọi** (phiên, quyền của mình, công ty mặc định, cấu hình lưới cá nhân, ping). Code bên trong tự lọc theo account trong `ClientContext`.
  - `LOOKUP` — **chỉ đọc** danh mục dùng chung cho picker. Chỉ cho bảng mức hệ thống (không `company_id`): `CoreLocation`, `CoreCountry` / tỉnh / phường, `CoreUnit`, `CoreUnitGroup` đều `extends PersistableEntity` ⇒ không lộ dữ liệu công ty khác.
- Quy tắc khởi động (fail startup): mỗi `@RpcMethod` có **đúng một** trong `app` hoặc `shared`; `LOOKUP` chỉ cho method tên bắt đầu bằng `search` / `get` / `load` / `find` / `convert` (chặn gắn nhầm cho method ghi).
- `access = AccessLevel...` (INTERNAL / partner) vẫn áp như cũ; `shared` chỉ bỏ qua bước kiểm tra app.
- Trang quản lý (Cài đặt › Địa lý, Đơn vị tính) vẫn theo app: không có `core.location` thì không thấy trang, không lưu / xoá được — chỉ picker ở màn khác đọc được.

| Loại | RPC (26) |
|---|---|
| `SELF` (11) | `AccessService`: getMyAccess, getSession, setMyDefaultCompany, explainAccess (tự kiểm tra chính mình / platform admin), listApps · `UIGridFavoriteService`: loadFavorites, saveFavorite, deleteFavorite, markLastUsed · `CorePingService`: ping, pingInternal |
| `LOOKUP` (15) | `CoreLocationService`: getById, getByCode, search · `CoreGeoService`: searchCountries, searchProvinces, searchWards, loadCountry, loadCountryByCode, loadProvince, loadWard · `CoreUnitService`: search, searchGroups, getById, getByName, convert |

Còn gắn app (31): `core.company` 6 · `core.account` 2 · `core.location` save (W), archive (D) · `core.unit` save, saveGroup (W), changeStorageState (D) · `fleet.vehicle` 6 · `fleet.transporter` 5 · `fleet.gps` 7.
Tổng: 32 đã gắn + 31 gắn mới + 26 hệ thống = 89.

Đối chiếu: Odoo cho mọi user nội bộ đọc danh mục dùng chung (quốc gia, đơn vị) qua access rights của nhóm user cơ bản — `unverified` (chưa tra lại tài liệu).
