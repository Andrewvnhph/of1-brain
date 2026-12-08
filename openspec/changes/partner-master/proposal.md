## Why

of1-tms chưa có nơi lưu đối tác. Legacy TMS lưu Khách hàng / Thầu phụ / Carrier trong `lgc_tms_partner` với **một** cột `type`, nên một pháp nhân vừa là khách vừa là thầu phụ phải tạo 2 record trùng MST; dữ liệu thầu phụ còn lặp ở `lgc_fleet_vehicle_fleet`; địa chỉ đang migrate dở sang n-n; email lưu dạng chuỗi gộp. Các module tiếp theo (đơn hàng, chuyến, chi phí, đối soát) cần một khoá `partner_id` duy nhất.
EN: of1-tms has no partner storage. Legacy keeps customers/subcontractors/carriers in one table with a single `type`, duplicating legal entities and vendor data across tables. Downstream modules need one `partner_id`.

## What Changes

- 8 bảng mới (company-scoped): `core_partner` (header pháp nhân, cờ `is_customer/is_subcontractor/is_carrier`), 3 bảng role 1-1 `core_partner_customer` / `core_partner_subcontractor` / `core_partner_carrier`, và 4 bảng con `core_partner_contact`, `core_partner_location` (→ `core_location`), `core_partner_bank_account`, `core_partner_owner`.
- Bảng `tms_fleet` (đội xe `INTERNAL` / `EXTERNAL`, thay `lgc_fleet_vehicle_fleet`): đội thầu phụ trỏ `subcontractor_partner_id`; năng lực xe + GPS nằm ở fleet. `CoreFleetService` RPC: `search`, `getById`, `save`, `changeStorageState`.
- Mô hình Party + Role (dev chọn phương án C 2026-12-01), như SAP Business Partner / Oracle TCA / Dynamics 365.
- Unique theo company: `code` (không phân biệt hoa thường), `tax_code` (khi có), `scac_code` của carrier.
- `CorePartnerService` RPC: `search` (lọc role/tỉnh/text), `getById`, `getByTaxCode`, `save`, `addRole`, `removeRole`, `changeStorageState`.
- UI `webui/tms/src/partner/`: `PartnerList` (lọc theo role), `PartnerEditor` (tab theo role + liên hệ/địa chỉ/ngân hàng/phụ trách), `BBRefPartner` (prop `roles`); 3 menu tắt Khách hàng / Thầu phụ / Carrier.
- Không migrate dữ liệu legacy ở change này (chừa `ref_legacy_id`, `source`).

## Capabilities

### New Capabilities
- `partner-master`: danh bạ đối tác theo company, một pháp nhân nhiều vai trò (khách hàng, thầu phụ, carrier), kèm liên hệ, địa chỉ, tài khoản ngân hàng, người phụ trách.

### Modified Capabilities
(none)

## Impact

- Code: `module/core` (package `partner/`, entities, repositories, `sql/partner/*.groovy`, 1 changelog mới), `webui/tms/src/partner/*`, đăng ký menu trong `Init.tsx`.
- DB: 9 bảng mới (8 partner + `tms_fleet`) + sequence mã; FK tới `core_location`, `core_country/province/ward`; không đổi bảng cũ.
- Không breaking change. EN: no breaking change.
