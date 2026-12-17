## Context
Xem `designs/of1-tmsv2/rbac-company-local-access.md` (Research Dynamics 365 / Odoo, D1–D4).
## Goals / Non-Goals
- Goals: quyền cá nhân theo đúng công ty; bảng phân quyền dễ đọc. Non-Goals: đổi role dùng chung xuống cây, phạm vi dữ liệu.
## Decisions
- Drop column bằng changeset mới (không sửa changeset cũ). `AccessSource.inherited` bỏ.
## Risks / Trade-offs
- Ai đang dựa vào cờ ở công ty mẹ sẽ mất quyền ở công ty con ⇒ admin gán lại ở công ty con (dev: chưa phát hành).
