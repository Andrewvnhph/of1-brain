# rbac-fe-review — Review phân quyền phía FE + thời điểm nạp quyền

> TODO `brainstorms/of1-tmsv2/rbac.md` (dev 2026-12-15): (1) review hệ thống phân quyền FE, vị trí code chặn render app
> không được phân quyền; (2) quyền app nạp vào pageContext khi reload trang hay khi truy cập app.
> Repo of1-tms, nhánh `ai/rbac-builtin-admin` (HEAD `ac4d109`). Research-only — chưa sửa code.

## 1. Luồng hiện tại / Current flow
```
Keycloak login ─► AppShell mount ─► loadSession() ─► AccessService.getSession  (1 call: account, company, apps{…})
                     ▲   (reload: SessionStore đọc cache localStorage `SESSION_PREFIX+login` ngay, rồi gọi lại)
                     └─ đổi công ty / company bị từ chối (403) / đặt mặc định ⇒ loadSession() lại + remount trang
SessionStore.apply ─► AccessStore.set(MyAccess)  — 1 bản quyền của MỌI app tại công ty đang làm việc
AppPage            ─► pageContext.setApp(child.app ?? app.app)  — pageContext chỉ giữ **id app**, không giữ quyền
```
Backend vẫn là nơi quyết định (RpcDispatcher kiểm `app/op` mỗi RPC); FE chỉ ẩn để UX gọn.

## 2. Bản đồ điểm chặn / Where rendering is gated
| Lớp | File | Chặn gì |
|---|---|---|
| Kho quyền | `ui/src/app/access/AccessStore.ts` | `can(app, op)`, `isViewOnly`, `isAppVisible`, `visibleChildren`, `firstVisibleChild`, `accessBlock`, `canStayOnPath` |
| Màn chính | `host/src/home/AppGrid.tsx:9`, `AppTile.tsx` | ẩn ô app không có con nào xem được; ô con theo `visibleChildren` |
| Sidebar | `host/src/layout/Sidebar.tsx:300,348` | app ghim / popover con theo quyền |
| Mở app (URL) | `host/src/layout/AppPage.tsx` (`accessBlock`) | **cổng chính**: `UNPLACED` / `DENIED` ⇒ thông báo thay vì render trang |
| Đổi công ty | `host/src/layout/AppShell.tsx` (`canStayOnPath`) | app không còn quyền ⇒ về màn chính |
| Badge | `TopBar.tsx:68`, AppTile, Sidebar | "Chỉ xem" |
| Lưới | `ui/src/entity/DbEntityList.tsx` (`applyAccess`) | ẩn action Thêm / Sửa / Xoá / Lưu trữ theo `WRITE`/`DELETE` |
| Form | `ui/src/entity/EntityEditor.tsx` (`rowAccess`, `isReadOnly`, `deletable`) | form chỉ xem, nút Xoá; cờ `canEdit/canDelete` của record thắng |
| Trang riêng | `CompanyUserPage`, `CompanyEditor`, `VehicleList/Page`, `GPSConfigEditor`, `DepartmentPage` | `AccessStore.can('<app>', op)` trực tiếp |

## 3. Phát hiện / Findings
| # | Mức | Vấn đề | Kịch bản |
|---|---|---|---|
| F1 | **HIGH** | **Chưa tải quyền ⇒ thấy hết.** `can()` trả `true` khi `AccessStore` rỗng; `AppShell` không chờ session. | Lần đầu đăng nhập (chưa có cache) hoặc cache bị xoá, mở thẳng `/admin/roles`: trang render, gọi RPC, backend từ chối ⇒ toast lỗi; màn chính nháy toàn bộ ô rồi mới ẩn. |
| F2 | **HIGH** | **Lưới chụp quyền 1 lần lúc tạo.** `DbEntityList` gọi `applyAccess` trong constructor; khi session tải xong / đổi quyền, toolbar không cập nhật (chỉ đổi khi remount — đổi công ty có remount, lần tải đầu thì không). | Kết hợp F1: lưới được tạo khi chưa có quyền ⇒ hiện đủ nút Thêm/Xoá cho tới khi rời trang. Ngược lại: cache cũ có quyền ghi, session mới mất quyền ⇒ nút vẫn còn (backend chặn khi bấm). |
| F3 | MEDIUM | **Quyền cũ trong phiên.** Chỉ nạp lại khi reload / đổi công ty / 403 của company. Admin gỡ quyền thì user đang mở vẫn thấy nút tới khi reload; `PERMISSION_DENIED` của RPC không kích hoạt nạp lại. | User bấm Lưu ⇒ "Không có quyền" lặp lại, giao diện không tự cập nhật. |
| F4 | LOW | Kiểm quyền rải rác bằng id cứng (`AccessStore.can('core.member', …)`) thay vì `pageContext.getApp()`. | Đổi id app / chuyển màn sang app khác phải sửa nhiều chỗ; dễ lệch với `setApp`. |
| F5 | LOW | Badge / class component đọc `AccessStore` trong `render` nhưng chỉ re-render khi cha re-render (`useAccess` ở AppPage/AppGrid). | Hiện đúng trong luồng hiện tại vì AppPage re-render; class con giữ state riêng có thể lệch. |

Không thấy lỗ hổng bảo mật: mọi thao tác vẫn được backend kiểm (`RpcDispatcher` app/op + scope) — phù hợp
[OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)
("enforce authorization on the server side"; kiểm phía client chỉ là UX).

## 4. Câu hỏi 2: nạp quyền lúc reload hay lúc mở app? / Load access at reload or per app?
| Phương án | Cách | Ưu | Nhược |
|---|---|---|---|
| **A. Nạp 1 lần / phiên (hiện tại)** | `getSession` trả quyền mọi app tại công ty; lưu `AccessStore`; pageContext chỉ giữ id app | 1 call; màn chính + sidebar cần quyền của **mọi** app để ẩn/hiện trước khi mở; khớp Q37 (backend tính + cache theo (account, công ty)) | dữ liệu có thể cũ trong phiên (F3) |
| B. Nạp khi mở app | mỗi lần vào app gọi `getAppAccess(app)` rồi đặt vào pageContext | luôn mới nhất | màn chính / sidebar vẫn cần A; thêm 1 call + màn trống mỗi lần mở; 2 nguồn quyền dễ lệch |
| **C. A + làm mới có kiểm soát (đề xuất)** | giữ A; nạp lại khi: RPC trả `PERMISSION_DENIED`, cửa sổ được focus lại sau > N phút, sau khi admin lưu thay đổi ảnh hưởng chính mình | nhanh như A, bớt cũ như B | thêm vài điểm gọi `loadSession` |

Đối chiếu: Dynamics 365 model-driven app nạp role của user vào global context khi tải app
([`userSettings.roles`](https://learn.microsoft.com/power-apps/developer/model-driven-apps/clientapi/reference/xrm-utility/getglobalcontext/usersettings)) —
cùng kiểu A; cơ chế làm mới trong phiên của họ `unverified`. OWASP: quyết định thật luôn ở server.

**Đề xuất:** giữ A (không chuyển sang nạp theo app), sửa F1 + F2 (HIGH), thêm làm mới kiểu C cho F3.

## 5. Hướng sửa / Proposed fixes (chưa làm — chờ dev)
- **F1:** `AppShell` / `AppPage` chờ `AccessStore.isLoaded()` (hoặc cache) trước khi render trang app; màn chính hiện skeleton
  thay vì toàn bộ ô. `can()` khi chưa tải ⇒ coi là chưa biết (không render), không phải `true`.
- **F2:** `DbEntityList` tính lại toolbar khi `AccessStore` đổi (subscribe → `applyAccess` lại + update grid), hoặc
  remount trang khi session tải xong lần đầu (`sessionKey` tăng sau lần load đầu).
- **F3:** `loadSession` lại khi gặp `PERMISSION_DENIED` (debounce), khi `visibilitychange` sau > 5 phút, và sau các lưu
  ở màn Quản trị ảnh hưởng tài khoản hiện tại.
- **F4:** các trang dùng `pageContext.getApp()` / hằng số app thay cho chuỗi cứng.

## 6. Kết quả / Outcome (dev 2026-12-15: F1 ok, F2 ok)
- **F1 + F2 đã làm** — `03d7475` trên `ai/rbac-builtin-admin`: `accessState()` LOADING/READY/FAILED
  (`AccessStore.markFailed` khi `loadSession` thất bại); AppPage chỉ render app khi READY; màn chính + app ghim ẩn tới
  khi READY; `DbEntityList` lọc lại toolbar khi `AccessStore` đổi. Test ui 476, tms 243; tsc mốc (ui 28, tms 30, host 37).
- **F3** — dev hỏi "tải lại khi nào": đề xuất ở chat (PERMISSION_DENIED, quay lại tab sau ≥ 5 phút, sau khi lưu ở
  màn Quản trị), chờ duyệt. Backend đã xoá cache quyền sau các thay đổi quản trị (`AccessCache.evictAll`).
- **F4** — dev hỏi lý do id app viết cứng: phần lớn là trang nhúng chức năng của **app khác** (User công ty có mục
  Quyền ngoại lệ ⇒ `core.override`; Xe có cấu hình GPS ⇒ `fleet.gps`) mà `pageContext` chỉ giữ 1 app. Đề xuất: giữ
  kiểm chéo app nhưng dùng hằng số; chỗ trùng app trang thì dùng `getApp()`. Chờ duyệt.

### F3 — đã làm (dev 2026-12-15 ok) — `6a864c2`
`installAccessRefresh` (AppShell) nạp lại phiên / quyền khi: RPC trả `PERMISSION_DENIED` (≤ 1 lần / 30 s, không khi đang
tải); ghi thành công ở service quản trị (`registerAdminServices` trong Init: role, phòng ban, user công ty, ngoại lệ;
"ghi" = động từ + chữ hoa: `assignRole` có, `assignableRoles` không); quay lại tab khi quyền đã ≥ 5 phút. `RestClient`
phát mọi phản hồi RPC (`onRpcResponse`); `loadSession({ background })` lỗi thì giữ quyền đang có. Test ui 480, tms 244.

### F4 — mô tả chi tiết (dev hỏi)
16 chỗ gọi `AccessStore.can(...)` với id app cố định trong `tms/src`:
| Nhóm | Chỗ | Ghi chú |
|---|---|---|
| A. Trùng app của trang (thay bằng `getApp()` được) | `CompanyUserPage.tsx:56,456` `'core.member'`; `DepartmentPage.tsx:296,431` `'core.company'`; `OverridePage.tsx:150` `'core.override'`; `RolePage.tsx:68` `'core.role'` | trùng với `app` khai trong Init ⇒ 2 nơi khai cùng 1 điều |
| B. Chéo app (cần giữ) | `CompanyUserPage.tsx:58,92,282,315` `'core.override'`; `DepartmentPage.tsx:297` `'core.role'`; `VehiclePage.tsx:28` `'fleet.gps'`; `VehicleList.tsx:63`, `GPSConfigEditor.tsx:46` `FLEET_GPS_APP` | trang nhúng chức năng của app khác; `pageContext` chỉ giữ 1 app |
| C. Demo | `LocationEditorDemo.tsx:155` `LOCATION_APP` | |

Rủi ro: (1) gõ sai / backend đổi mã app (`CoreApps.java`) ⇒ `can()` luôn `false` ⇒ chức năng **ẩn im lặng với mọi
người** (kể cả platform admin), không lỗi biên dịch, không test bắt; (2) khai 2 nơi (Init `app` + chuỗi trong
component) dễ lệch khi chuyển màn; (3) không nhất quán (`FLEET_GPS_APP` có hằng số nhưng `VehiclePage` gõ tay).
Đề xuất: 1 file hằng số `APPS` (khớp catalog backend, có test so với danh sách catalog), Init + component dùng hằng
số; nhóm A dùng `getApp()`; test chặn chuỗi `'xxx.yyy'` trong `AccessStore.can(`. ~1 giờ. Chờ duyệt.

### F4 + quyền qua page context — đã làm (dev 2026-12-15 ok) — `aabe0d1`
- `PageContext.can(op, app?)`, `access(app?)`, `isViewOnly(app?)` — đọc trực tiếp `AccessStore` (không chép); popup có
  tuỳ chọn `app` (popup cấu hình GPS chạy `fleet.gps`); `DbEntityList` / `EntityEditor` có `this.can(op, app?)`.
- `tms/src/apps.ts` (`APPS` = catalog backend); 16 chỗ `AccessStore.can('x.y')` + các đăng ký `app: 'x.y'` đổi sang
  `can(op)` (trùng app) / `can(op, APPS.X)` (chéo app) / `APPS.X`; bỏ `FLEET_GPS_APP`, `LOCATION_APP`.
- Test chặn `appIds.test.ts`; rule `rules/frontend.md` §10. Test ui 483, tms 247; tsc mốc (ui 28, tms 30, host 37).
