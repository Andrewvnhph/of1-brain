# Hiển thị quyền trên cột ở Role phòng ban, Role, Quyền của tôi (dev 2026-12-16)

## Hiện trạng (nhánh `ai/rbac-field-entity`)
- **Role** (editor): có tab "Bảo mật cột" (mức cấp theo nhóm). **Danh sách Role**: chỉ tóm tắt quyền theo app, không có mức cột.
- **Role phòng ban** (`DepartmentPage`, `departmentAccessDetail`): quyền gộp theo app + role cấp; **không có mức cột**.
- **Quyền của tôi** (`MyAccessPage` / `EffectiveAccessPanel`): quyền theo app + nguồn; **không có mức cột** dù session đã có
  `fieldLevels` (mức hiệu lực theo `entity#nhóm`).

## Nghiên cứu
- Dataverse: màn user hiện security roles; column security profiles là màn riêng — xem mức cột của 1 user phải mở profile
  ([field-level-security](https://learn.microsoft.com/power-platform/admin/field-level-security)).
- Salesforce: "View Summary" của permission set / user liệt kê Field Permissions theo object (Read / Edit)
  ([FieldPermissions](https://developer.salesforce.com/docs/atlas.en-us.object_reference.meta/object_reference/sforce_api_objects_fieldpermissions.htm)) — `unverified` cho tên màn chính xác.
→ Nên có một bảng "Bảo mật cột" cạnh quyền theo app ở mọi nơi xem quyền.

## Đề xuất
Một khối dùng chung **"Bảo mật cột"** (in-memory `DbEntityList`): Entity | Nhóm | Cột | Mức | Nguồn.
- **Quyền của tôi**: mức hiệu lực từ `fieldLevels`; Nguồn = role cấp mức cao nhất, hoặc "Mặc định của nhóm".
- **Role phòng ban** (chi tiết quyền phòng ban): mức gộp từ các role của phòng ban + role cấp.
- **Danh sách Role**: thêm cột tóm tắt "Bảo mật cột" (vd `Tài xế · Thông tin cá nhân: Sửa`); editor đã có tab.
- Backend: `AccessSource` / explain trả thêm mức cột theo nguồn (`fieldLevels` từng role) để tính cột Nguồn; `departmentAccessDetail`
  trả thêm mức cột gộp + role cấp.

## Kết quả / Outcome (dev 2026-12-16) — nhánh `ai/rbac-field-entity`
- `e40efa9`: `AccessSource.fieldLevels`; RPC mới `AccessService.explainFieldAccess` (SELF / `core.member` Sửa), `DepartmentService.departmentFieldAccessDetail`;
  `SecurityRoleService.search` trả `fieldLevels` (json_agg); FE `FieldAccessBlock` ở Quyền của tôi, Người dùng, Phòng ban; cột "Bảo mật cột" ở danh sách Role.
- Review độc lập: 0 CRITICAL / HIGH. Sửa `5877889`: M1 (panel giữ quyền của user trước / trả lời muộn), M2 ("Chưa có nhóm cột" khi đang
  tải / lỗi). Còn LOW: user là platform admin xem từ màn Người dùng hiện mức không phải admin; phòng ban ngừng hoạt động vẫn gộp role;
  parse JSON role search dùng ObjectMapper riêng.
- Test: core 536 (3 lỗi cũ); FE tms security 123/123, toàn bộ tms 329 (agent) ; tsc mốc.
