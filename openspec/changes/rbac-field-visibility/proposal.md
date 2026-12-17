## Why
Column-level rights (rbac-field-entity) are visible only in the Role editor tab; department access, the Role list and "Quyền của tôi"
show app rights only. Dev 2026-12-16.
## What Changes
- A shared "Bảo mật cột" block (Entity | Nhóm | Cột | Mức | Nguồn) on "Quyền của tôi", the user's effective access and department access;
  a column-security summary on the Role list.
- Backend: explain sources and department access detail carry column levels per source.
## Capabilities
### New Capabilities
- `rbac-field-visibility`: column levels shown wherever access is shown.
## Impact
core AccessLoader / AccessService explain, DepartmentService.departmentAccessDetail, role search SQL; webui EffectiveAccessPanel, DepartmentPage, RolePage.
