## Why

of1-tms chưa có nơi lưu đối tác. Legacy TMS lưu đối tác trong `lgc_tms_partner` với **một** cột `type`, nên một pháp nhân vừa là khách vừa là thầu phụ phải tạo 2 record trùng MST; dữ liệu thầu phụ còn lặp ở `tms_fleet_vehicle_fleet`; email lưu dạng chuỗi gộp; MST xuất hoá đơn chỉ có 1 phương án. Các module tiếp theo (đơn hàng, chuyến, chi phí, hoá đơn) cần một khoá `partner_id` duy nhất, và khách hàng / nhà xe thầu phụ cần đăng nhập portal.
EN: of1-tms has no partner storage. Legacy keeps all partners in one table with a single `type`, duplicating legal entities and subcontractor data. Downstream modules need one `partner_id`, and customers and subcontractors need portal logins.

## What Changes

- Mô hình Party + Role (SAP BP / Oracle TCA / D365): `core_partner` (header pháp nhân, cờ `is_customer / is_subcontractor / is_carrier / is_agent`) + 4 bảng role 1-1: `core_partner_customer`, `core_partner_subcontractor` (nhà xe thầu phụ), `core_partner_carrier` (hãng tàu / bay / đường sắt — không có trucking), `core_partner_agent` (forwarder đại lý).
- Bảng con: `core_partner_contact` (thêm `portal_access`, `account_id`), `core_partner_location` (→ `core_location`), `core_partner_owner`, **`core_partner_bill_to`** (khách ↔ pháp nhân nhận hoá đơn có MST riêng; **theo công ty tạo liên kết**, D18).
- **Đăng nhập portal** cho contact của Customer / Subcontractor: cờ `portal_enabled` trên role + `portal_access` trên contact, account `user_type = PARTNER`, role external `CUSTOMER_ADMIN/USER`, `SUBCONTRACTOR_ADMIN/USER`, dữ liệu portal lọc theo partner của contact.
- **Dùng chung theo cây công ty**: partner (và danh mục hệ thống ngoài) thuộc 1 node công ty, thấy ở node đó + mọi công ty con; mã / MST / SCAC / AWB prefix không trùng trong cùng nhánh. Portal vào công ty nào do role external gán ở **từng công ty** qua RBAC (bỏ `include_children` 2026-12-15; màn cấp có thao tác gán hàng loạt cho nhiều công ty con).
- **Địa chỉ hoá đơn theo chi nhánh**: `core_partner_location` thêm `branch_name`, `short_address` (rút gọn theo yêu cầu khách, luôn dùng trên HĐ); đơn lấy địa chỉ HĐ từ điểm giao nhận của khách; chi nhánh MST 13 số riêng = partner con + bill-to.
- **Mã liên kết phần mềm đối tác**: `core_external_system` (danh mục, kế thừa xuống công ty con) + `core_partner_ext_ref` (partner, hệ thống, mã); bỏ `third_party_code` trên header; RPC `getByExternalCode`.
- `tms_fleet` (đội xe INTERNAL / EXTERNAL) trỏ `subcontractor_partner_id`; thêm `fleet_id` vào `tms_fleet_vehicle` (bảng đã có). Năng lực xe / GPS lấy từ bảng xe + GPS config đã có.
- `CorePartnerService` RPC: `search(SqlQueryParams)`, `getById`, `getByTaxCode`, `save`, `addRole`, `removeRole`, `getBillTos`, `grantPortalAccess`, `revokePortalAccess`, `changeStorageState`. `CoreFleetService`: `search`, `getById`, `save`, `changeStorageState`.
- UI `webui/tms/src/partner/`: `PartnerList` (lọc 4 role), `PartnerEditor` (tab role + Liên hệ / Địa chỉ / Bill-to / Phụ trách), `BBRefPartner` (prop `roles`), 4 menu tắt.
- **Không** có: tài khoản ngân hàng, `accounting_code`, cờ đẩy BFS One, DEM/DET + cược container (theo container, module sau), migrate legacy.

## Capabilities

### New Capabilities
- `partner-master`: danh bạ đối tác theo company, một pháp nhân nhiều vai trò (customer, subcontractor, carrier, agent), liên hệ (kèm đăng nhập portal), địa chỉ, người phụ trách, bill-to.

### Modified Capabilities
(none)

## Impact

- Code: `module/core` (package `partner/`, `fleet/`, entities, repositories, `sql/partner/*.groovy`, 1 changelog), `webui/tms/src/partner/*`, menu.
- DB: 12 bảng mới (`core_partner`, 4 role, contact, location, owner, bill_to, `core_partner_code_seq`, `core_external_system`, `core_partner_ext_ref`) + `tms_fleet`; thêm cột `fleet_id` vào `tms_fleet_vehicle` (bảng của nclam, `5e94cb2` — cần phối hợp).
- Phụ thuộc: change `company-hierarchy` (`parent_path` để dùng chung theo cây), `entity-base` (`CompanyEntity`, branch gốc), `sql-query-params` (`SqlQueryParams`), `page-context-backend` (FE backend call), `rbac` (`user_type`, role external — chỉ cho nhóm task portal).
- Repo: `/c/OF1/of1-tms-platform/of1-tms/`, branch `ai/partner` từ `ai/entity-base`.
- Không breaking change. EN: no breaking change.
