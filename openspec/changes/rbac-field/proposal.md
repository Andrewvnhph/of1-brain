## Why
Nhóm cột (field group) đã có catalog, mức và ma trận Role nhưng chưa bảo vệ cột nào: không app khai báo nhóm, backend trả đủ cột, list / form không ẩn. Dev 2026-12-15 chốt R1–R7 (review `designs/of1-tmsv2/rbac-field-review.md`). Chi tiết: `designs/of1-tmsv2/rbac-field.md`.
EN: field-group permissions exist only as configuration; enforce them on data, lists, forms and saves.

## What Changes
- `AppDefinition.withFieldGroup(code, label, columns, mask)` + `searchSql` / `entity` của app; tên cột = khoá camelCase của `queryForListCamel` = thuộc tính entity = cột VGrid; test kiểm tên (R2).
- Backend: sau mỗi hàm `@RpcMethod(app)` có nhóm cột, bỏ cột HIDDEN và che một phần cột MASKED; bỏ lọc / sắp xếp theo cột không được xem (R3, R4).
- Backend khi lưu: đọc bản ghi hiện có bằng SQL search của app theo `ids`, ghi đè cột không có quyền Sửa (R5, R6).
- Phiên trả `fieldColumns`; `DbEntityList` xoá cột HIDDEN khỏi config, khoá sửa cột MASKED / READ, lưu chỉ gửi cột WRITE; form tương tự.
- Changeset cấp sẵn mức cho role đang có app khi khai báo nhóm (R1). Bắt đầu `fleet.transporter` nhóm `pii` (R7).

## Capabilities
### New Capabilities
- `rbac-field`: thực thi quyền nhóm cột.
### Modified Capabilities
(none)

## Impact
core (AppDefinition, RpcDispatcher, AccessService session), tms (FleetApps, transporter SQL), webui ui (AccessStore, DbEntityList, EntityEditor) + tms; Liquibase changeset dữ liệu.
