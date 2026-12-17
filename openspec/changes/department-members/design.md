## Context
Xem `designs/of1-tmsv2/department-members.md` (Research Odoo / Dynamics 365).
## Goals / Non-Goals
- Goals: thấy và thêm thành viên từ phòng ban. Non-Goals: gỡ khỏi phòng, thành viên nhóm con.
## Decisions
- Dùng RPC sẵn có (`memberOptions`, `setDepartment`, `add`, `accountOptions`); chỉ thêm 2 cột vào `MemberOptionsSql`.
## Risks / Trade-offs
- Chuyển user khỏi phòng cũ có thể bị `MEMBER_LAST_ADMIN` chặn — báo lỗi theo từng user.
