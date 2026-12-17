## Why
"Áp dụng cả chi nhánh con" làm role cá nhân gán ở công ty mẹ có hiệu lực ở công ty con — khó thấy ở màn công ty con và vẫn cần user là thành viên công ty con. Dev 2026-12-15: công ty nào phân quyền ở công ty đó. Kèm làm gọn các bảng phân quyền (S2, S3, S5). Chi tiết: `designs/of1-tmsv2/rbac-company-local-access.md`.

## What Changes
- **BREAKING**: bỏ `security_account_role.include_children`; role cá nhân chỉ hiệu lực ở công ty được gán; `assignRole` không còn `includeChildren`; nguồn quyền không còn `inherited`.
- UI: bỏ ô tích / cột "Cây con"; bảng rỗng hiện một dòng chữ; trạng thái bằng tiếng Việt; popup 🔗 "Thuộc tính | Giá trị"; cột Nguồn chỉ tên nguồn, chi tiết trong tooltip.

## Capabilities
### New Capabilities
- `rbac-company-local-access`: quyền gán theo từng công ty; hiển thị bảng phân quyền.
### Modified Capabilities
(none — rbac chưa archive)

## Impact
DB (Liquibase drop column), core (AccessLoader, CompanyUserService, SQL), webui tms + ui. Dev DB: không cần drop.
