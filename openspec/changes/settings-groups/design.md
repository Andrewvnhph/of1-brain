## Context
Research (Odoo Users & Companies inside Settings; Dynamics 365 / Power Platform admin center separate) và so sánh v1/v2: `designs/of1-tmsv2/settings-groups.md`.
## Goals / Non-Goals
- Goals: tách khu quản trị; 1 ô = 1 màn = 1 app RBAC; quyền của tôi ở menu avatar. Non-Goals: đổi backend, nhóm lồng.
## Decisions
- Group `admin` (groupOrder 11) + ô trong `ALL_APPS`. App `me` đăng ký nhưng không có trong `ALL_APPS` ⇒ routable, không là ô.
- Bỏ v1 (`AppChild.apps`, `SettingGroupPage`).
## Risks / Trade-offs
- Link cũ `/settings/roles`… hết hiệu lực (chưa phát hành). Sidebar đã ghim `settings` vẫn đúng; ghim mới cho `admin` do user tự ghim.
