## Why

`core_company` của of1-tmsv2 hiện là danh sách phẳng (`id`, `code`, `name`, `status`, `keycloak_org_id`): không biểu diễn được tập đoàn → công ty con → chi nhánh, không có mã số thuế. Research (`designs/of1-tms/research-company-hierarchy.md`) kết luận mô hình **1 bảng tự tham chiếu + `type`** (giống Odoo 17 / NetSuite Subsidiary) là đủ cho OF1 mà không phải đổi `company_id` của các bảng nghiệp vụ.
EN: tmsv2's `core_company` is flat — no group → subsidiary → branch structure and no tax code. Research concluded that a single self-referencing table with a `type` (Odoo/NetSuite style) is enough, without touching business tables' `company_id`.

## What Changes

- `core_company` thêm cột: `local_code`, `type` (`ORGANIZATION` / `COMPANY` / `BRANCH`, default `COMPANY`), `parent_id` (self FK), `root_id`, `parent_path`, `full_name`, `tax_code`, địa chỉ (`address`, `country_id`, `province_id`, `ward_id`) và liên hệ (`phone`, `email`, `website`) — cùng cách đặt tên với `core_partner`.
- Mã phân cấp: user nhập `local_code` ngắn (`HCM`); hệ thống lưu `code` = `<code cha>-<local_code>` (vd `BEE-HPH-HN`), root giữ nguyên `local_code`. `code` vẫn unique toàn hệ thống; đổi cha / đổi `local_code` tính lại `code` cả cây con.
- Ma trận cha–con: `ORGANIZATION` không có cha; `COMPANY` dưới `ORGANIZATION` hoặc độc lập (không cha); `BRANCH` chỉ dưới `COMPANY` → tối đa 3 tầng. `type` không đổi được sau khi tạo.
- `root_id` + `parent_path` (materialized path) tự tính khi lưu; đổi cha cập nhật cả cây con trong 1 transaction (RPC `move`, UI chưa dùng).
- Mã số thuế VN: 10 số hoặc `10 số-3 số`; MST chi nhánh phải bắt đầu bằng MST công ty cha; MST unique toàn hệ thống.
- Không cho ngừng hoạt động node còn con `ACTIVE`.
- `CoreCompanyService` RPC (`INTERNAL`): `getById`, `search`, `getTree`, `save`, `move`, `changeStatus`.
- UI **Cài đặt › Công ty**: danh sách cây (chỉ tạo Tổ chức / Công ty độc lập) + 3 editor theo loại:
  - **Tổ chức**: cây công ty con + chi nhánh; tạo Công ty; tạo Chi nhánh khi đã chọn 1 công ty con đã lưu.
  - **Công ty**: danh sách chi nhánh; chỉ tạo Chi nhánh (sau khi công ty đã lưu).
  - **Chi nhánh**: chỉ sửa thông tin.
- Dữ liệu cũ: mọi company hiện có → `type = COMPANY`, không cha, `root_id = id`. **Không breaking.**

## Capabilities

### New Capabilities
- `company-hierarchy`: cây tổ chức Organization → Company → Branch trên `core_company`, kèm mã số thuế và quy tắc cha–con.

### Modified Capabilities
(none — `CompanyResolver` / `CompanyEntity` giữ nguyên hành vi)

## Impact

- Repo: `/c/OF1/forgejo/of1-tms-platform/of1-tms/` (of1-tmsv2, writable), `module/core`.
- Code BE: `entity/CoreCompany`, `repository/CoreCompanyRepository`, package mới `company/` (`CoreCompanyService`, `CompanyType`, `CompanyTaxCode`, request DTO), `sql/company/CompanySearchSql.groovy`, 1 Liquibase changeset.
- Code FE: `webui/tms/src/settings/company/*` + đăng ký child `company` trong `Init.tsx`.
- DB: thêm cột + FK + index + CHECK trên `tms.core_company`; nới `code` lên VARCHAR(255); backfill dữ liệu cũ.
- `code` của node có thể đổi khi đổi cha / đổi `local_code` — mọi tham chiếu phải dùng `id`.
- Không đổi: `CompanyResolver`, `ClientContextFilter`, `core_account_company`, Keycloak mapping (`keycloak_org_id`).
- Ngoài phạm vi: quyền xem dữ liệu theo cây (công ty thấy data chi nhánh), mapping Keycloak org của partner theo loại node, thay đổi `of1-platform` (read-only).
