# rbac-field-review — Review phân quyền theo cột (field group) — dev 2026-12-15

> TODO `brainstorms/of1-tmsv2/rbac.md`: "Quay lại TODO phân quyền, kiểm tra phân quyền trên field. t cần review".
> Đối chiếu code `origin/develop` (of1-tms) với thiết kế `rbac.md` §16 + Q27/Q28 (§ bảng quyết định dòng 1540) và spec `openspec/changes/rbac`.

## 1. Thiết kế đã chốt
- Nhóm cột **khai báo theo app** trong code (`AppDefinition.withFieldGroup(code, label, columns)`), sync lúc khởi động; bỏ khỏi code ⇒ `deprecated`.
- 4 mức `HIDDEN < MASKED < READ < WRITE` (Q27); app đã khai báo nhóm ⇒ **mặc định HIDDEN**; `WRITE` cần quyền Sửa của app; gộp nhiều role lấy **mức cao nhất**; độc lập với scope.
- Thực thi (§16.6, change riêng **`rbac-field`** — spec rbac: "applying them to data is out of scope"): search / getById / export bỏ hoặc che cột,
  chặn filter / sort theo cột ẩn, save bỏ qua giá trị cột không được sửa, FE ẩn cột.

## 2. Hiện trạng code
| Phần | Trạng thái |
|---|---|
| Bảng `security_field_group` (columns jsonb), `security_role_field_group.level` | ✅ có (Liquibase rbac-v4, catalog-entity) |
| Sync catalog từ `AppDefinition.fieldGroups` | ✅ có (`AppCatalogSync`) — **chưa kiểm cột có thật** (thiết kế §16.3 yêu cầu fail-fast) |
| Tính quyền: gộp MAX, WRITE→READ khi không có Sửa, app PUBLIC tối đa READ, PLATFORM_ADMIN = WRITE mọi nhóm | ✅ (`AccessLoader`, `AccessMerger`, `RoleRules`), có IT với app thử `it.trip#revenue` |
| Ngoại lệ cấp mức nhóm cột (`OverrideRequest.fieldGroups`) | ✅ |
| Ma trận Role (FE) chọn mức từng nhóm | ✅ (`RoleMatrix`, `FIELD_LEVEL_LABELS` Ẩn / *** / Xem / Sửa) |
| `MyAccess` / `AccessStore` mang `fields` về client | ✅ có dữ liệu, **không chỗ nào đọc** |
| **App thật khai báo nhóm cột** | ❌ **không có** — DB `security_field_group` rỗng; mục "Nhóm cột" không hiện ở bất kỳ role nào |
| **Áp mức cột vào dữ liệu (BE)** | ❌ chưa — search / getById / export trả đủ cột cho mọi người |
| **Ẩn / che cột trên FE (VGrid, form)** | ❌ chưa |
| Chặn filter / sort / ghi theo cột không được phép | ❌ chưa |

⇒ Phần **khai báo + lưu + tính + chỉnh trên Role** đã xong; phần **có tác dụng thật** (khai báo nhóm cho app nghiệp vụ, che dữ liệu BE, ẩn cột FE) chưa làm — đúng phạm vi đã định (`rbac-field`), nhưng hiện **chưa bảo vệ cột nào**.

## 3. Rủi ro / điểm cần quyết trước khi làm `rbac-field`
| # | Vấn đề | Đề xuất |
|---|---|---|
| R1 | Khai báo nhóm ⇒ mặc định HIDDEN ⇒ **mọi role hiện có mất cột đó** ngay khi deploy (trừ platform admin) | Changeset dữ liệu cấp sẵn mức `READ` (hoặc `WRITE` nếu role có Sửa) cho role đang có app đó, hoặc chỉ khai báo nhóm cho cột thật nhạy cảm |
| R2 | Chưa fail-fast cột khai báo sai tên | Kiểm cột với Groovy SQL / entity lúc sync |
| R3 | `MASKED` hiện gì: `***` toàn bộ hay che một phần (vd SĐT `090****123`) | Đề xuất: `***` cho số tiền; che một phần cho SĐT / CCCD (hàm mask theo nhóm) |
| R4 | Chỗ thực thi BE: lọc trong Groovy SQL (không SELECT) hay hậu xử lý `List<Map>` sau `queryForListCamel` | Đề xuất hậu xử lý tập trung (1 helper theo app + `EffectiveAccess`), vì mọi SELECT đã qua một mẫu (`queryForListCamel`) |
| R5 | Filter / sort / group / export theo cột ẩn có thể suy ra giá trị | `SqlQueryParams`: bỏ filter / sort theo cột HIDDEN / MASKED; export dùng cùng helper |
| R6 | Ghi: cột READ / MASKED gửi lên | Giữ giá trị cũ (bỏ qua), không báo lỗi |
| R7 | App nào / cột nào cần nhóm trước | Ứng viên: `fleet.transporter` (SĐT, CCCD, địa chỉ — rbac-access-hardening M4b đã hẹn), sau là `tms.bill` / `tms.trip` (doanh thu, chi phí, lợi nhuận) |
