## Context
Chi tiết: `designs/of1-tmsv2/service-context-params.md` (hiện trạng, research of1-core / Spring argument resolver / Dynamics 365, D1–D5, WP).

## Goals / Non-Goals
- Goals: chữ ký service tường minh; dispatcher inject; phòng ban của user có sẵn trong `ICompany`; SELECT qua Groovy.
- Non-Goals: lọc dữ liệu theo scope (`rbac-data-scope`); đổi FE; đổi câu ghi SQL.

## Decisions
- Inject theo **kiểu** (như Spring `HandlerMethodArgumentResolver`), không theo tên — body không giả được công ty.
- `ICompany` mang phòng ban của user (suy ra từ `core_company_user`), nạp mỗi request, không cache (review).
- Platform admin chưa chọn công ty ⇒ `null` (bootstrap).
- Kiểm tra khởi động bắt buộc thứ tự tham số.

## Risks / Trade-offs
- Đổi ~92 chữ ký + IT cùng lúc — chia WP theo module, test khởi động trên class thật chỉ xanh sau tích hợp.
- Thêm 1 query có index / request (chấp nhận, đổi lại dữ liệu luôn mới).
