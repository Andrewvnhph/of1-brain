## Context
Chi tiết: `designs/of1-tmsv2/rbac-admin-ux.md` (vấn đề U1–U4, nghiên cứu Dynamics 365 / Workday / NetSuite / RBAC practice, D1–D5, WP).

## Goals / Non-Goals
- Goals: một màn cho mỗi việc (role công ty ở Role; role của phòng ở Phòng ban); nguồn quyền rõ; ngoại lệ không lấn luồng chính.
- Non-Goals: đổi DB / mô hình (nhiều role / phòng giữ nguyên); gỡ màn Quyền ngoại lệ; sao chép danh sách role giữa phòng ban.

## Decisions
- Nhiều role / phòng (dev 2026-12-14, ưu tiên scale) — bù bằng quyền gộp kèm role nguồn (D3).
- "Tuỳ chỉnh" = `copy` + `addRole(copy)` + `removeRole(gốc)` từ FE (3 RPC có sẵn); mã bản sao = mã gốc (unique theo công ty + phòng).
- `departmentAccessDetail` tính ở BE (FE không có quyền `core.role` để đọc từng role trong màn phòng ban).

## Risks / Trade-offs
- Tuỳ chỉnh không nguyên tử (3 RPC): lỗi giữa chừng ⇒ phòng có cả gốc lẫn bản sao — thông báo, admin gỡ tay. Chấp nhận (thao tác hiếm).
- Bỏ tab Phòng ban ở màn Role: role phòng chỉ thấy trong phòng ban.
