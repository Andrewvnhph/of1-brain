## Context
Thiết kế, nghiên cứu (Dataverse column security + masking, Salesforce FLS, Odoo field `groups`) và quyết định R1–R7: `designs/of1-tmsv2/rbac-field.md`.
## Goals / Non-Goals
- Goals: thực thi 4 mức trên dữ liệu, list, form, lưu. Non-Goals: "xem không che" theo bản ghi; nhóm cho tms.bill / tms.trip (chưa có app).
## Decisions
- Thực thi tập trung trong `RpcDispatcher` (đọc: sau kết quả; ghi: trước khi gọi, đọc bản cũ bằng search SQL theo ids).
- Client xoá cột HIDDEN khỏi config (không chỉ ẩn).
## Risks / Trade-offs
- Masked trả chuỗi cho cột số — FE hiện text. Search SQL phải nhận `ids`.
