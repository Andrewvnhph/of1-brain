# Design — Partner master: Khách hàng / Thầu phụ / Carrier cho of1-tms

> Brainstorm: `brainstorms/of1-tmsv2/partner.md`. Date: 2026-12-01.
> Target repo: `/c/OF1/forgejo/of1-tms-platform/of1-tms/` (module `core` + `webui`). Branch dự kiến: `ai/partner` (từ `develop`).
> Reference (legacy TMS): `of1-platform/of1-tms/module/tms/core/.../core/partner/` (3 578 dòng: `TMSPartner`, `TMSCustomer`,
> `TMSCarrier`, `TMSAgent`, `TMSPartnerAddress(+Rel)`, `TMSPartnerPermission`, `TMSCustomerMembership`) +
> `of1-tms/module/tms/fleet/.../vehicle/entity/VehicleFleet.java` + `fleet/vendor/entity/TMSVendorProfile.java`.

## 1. Mục tiêu / Goal

Một cấu trúc lưu trữ thống nhất cho mọi đối tác của TMS: **Khách hàng** (người thuê vận chuyển), **Thầu phụ** (nhà xe
ngoài nhận chạy chuyến), **Carrier** (hãng tàu / hãng vận chuyển chủ container). Các nghiệp vụ sau (đơn hàng, chuyến,
chi phí, đối soát) chỉ tham chiếu **một** khoá `partner_id`.
EN: One storage model for all TMS counterparties — customers, trucking subcontractors and carriers (shipping lines) — so
downstream modules (orders, trips, costs, reconciliation) reference a single `partner_id`.

## 2. Phân tích legacy / Legacy analysis

| Legacy | Nội dung | Vấn đề | Quyết định tms |
|---|---|---|---|
| `lgc_tms_partner` | header chung: code, label, tax_code, address, invoice_*, emails, webhook, `type` enum `Customer/Vendor/Carrier` | **1 `type` duy nhất** ⇒ đối tác vừa là KH vừa là thầu phụ phải tạo 2 record, trùng MST; 6 cột `//TODO: drop` (partner_type, partner_id, parent_*, ref_account_*) | Giữ header, **bỏ `type`**, bỏ cột chết → `core_partner` |
| `lgc_tms_customer` / `lgc_tms_carrier` / `lgc_tms_agent` | bảng mở rộng 1-1 qua `tms_partner_id` (unique) | pattern tốt; nhưng `salesman`, `job_tracking_rule` trùng ở cả partner lẫn customer | Giữ pattern 1-1 (`partner_id` UNIQUE), mỗi field chỉ ở 1 chỗ |
| Thầu phụ: `type=Vendor` **và** `lgc_fleet_vehicle_fleet` (EXTERNAL_COMPANY) + `lgc_fleet_vendor_profile` | tax_code, bfs_one_code, emails, webhook, address **lặp ở 2 bảng**; `TMSBillCostItem.tmsPartnerId = vendorId` | 2 nguồn sự thật cho cùng 1 nhà xe | Thầu phụ = `core_partner` + `core_partner_subcontractor`; đội xe → `tms_fleet` (INTERNAL/EXTERNAL, FK `subcontractor_partner_id`); xe/tài xế (module sau) FK `fleet_id` |
| `lgc_tms_partner_address` + `lgc_tms_partner_address_rel` (đang migrate n-n, Phase 0-5, `merged_into_id` deprecated) | địa chỉ lấy/trả hàng dùng chung giữa nhiều partner | tms đã có `core_location` (kho/bãi/cảng/địa chỉ) | **Tái dùng `core_location`**, chỉ thêm bảng nối `core_partner_location` (= `_rel`) |
| `emails` = `Set<String>` convert thành 1 cột text | không có tên/SĐT/chức vụ người liên hệ | không query được | `core_partner_contact` 1-n |
| `TMSPartnerPermission` (CUSTOMER_SERVICE / SALE_MAN / SALE_MANAGER) | ai phụ trách KH | giữ | `core_partner_owner` (đổi tên cho rõ nghĩa) |
| `TMSCustomerMembership` (customer_code × logistics_hub_code) | KH thuộc hub nào | chưa có hub ở tms | **Ngoài scope v1** |
| `genCode`: `CS/VD/CR + 6 số` theo `type` | | multi-role ⇒ prefix theo type không còn đúng | `code` = `P` + 6 số theo sequence/company; dev nhập tay được |

EN summary: keep the legacy header + 1-1 role-extension pattern, drop the single `type` enum (one legal entity may hold
several roles), merge the duplicated vendor data from `VehicleFleet`, reuse `core_location` for addresses, and normalise
contacts into their own table. Hub membership is out of scope for v1.

### 2.1 Chọn mô hình / Model choice (dev 2026-12-01: phương án C)

| | A. 3 bảng riêng | B. 1 bảng + `type` | **C. Party + Role (chọn)** |
|---|---|---|---|
| 1 công ty vừa KH vừa thầu phụ | trùng record | 1 type / bảng rộng nhiều null | 1 record + nhiều role |
| FK từ đơn/chi phí/đối soát | 3 bảng | 1 `partner_id` | 1 `partner_id` |
| Cột riêng từng vai trò | gọn | bảng rộng | bảng role gọn |

Cùng hướng SAP S/4HANA Business Partner (role FLCU/FLVN), Oracle TCA (`HZ_PARTIES`), Dynamics 365 (`DirPartyTable` +
`CustTable/VendTable`), Oracle OTM (location tách riêng). Java: composition (role class có `id` riêng từ `CompanyEntity` + `partner_id` UNIQUE), **không**
`@Inheritance(JOINED)` vì kế thừa ép 1 record chỉ thuộc 1 subclass.
EN: option C (party + role), as in SAP BP, Oracle TCA and Dynamics 365; implemented with composition, not JPA inheritance,
because inheritance would force one subclass per row.

## 3. Data model

Schema `tms`. Tất cả extends `CompanyEntity` (id, version, audit, `storage_state`, `company_id` String) trừ khi ghi chú.
EN: all tables are company-scoped (`CompanyEntity`) unless noted.

```
                   ┌──────────────────────────────┐
                   │ core_partner  (1 pháp nhân)    │
                   └──────────────┬───────────────┘
      1-1 (role, partner_id UQ)   │   1-n
 ┌──────────────┬─────────────────┼──────────────┬────────────────┬───────────────┐
 core_partner_   core_partner_      core_partner_   core_partner_     core_partner_    core_partner_
 customer       subcontractor     carrier        contact          location ──► core_location
                      ▲                          core_partner_bank_account   core_partner_owner
                      │ n-1 subcontractor_partner_id (EXTERNAL)
                 tms_fleet  (đội xe INTERNAL | EXTERNAL)  ──1-n──► (sau) tms_vehicle, tms_driver
```

### 3.1 `core_partner` — header chung / shared header

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` | BIGINT PK | |
| `company_id` | VARCHAR NOT NULL | tenant |
| `code` | VARCHAR(30) NOT NULL | `P000123`; **UNIQUE (company_id, UPPER(code))** |
| `name` | VARCHAR(300) NOT NULL | tên pháp nhân đầy đủ (legacy `label`) |
| `short_name` | VARCHAR(100) | tên gọi tắt hiển thị trên chuyến |
| `legal_type` | VARCHAR(20) NOT NULL | `COMPANY` / `INDIVIDUAL` (nhà xe cá nhân không có MST) |
| `tax_code` | VARCHAR(20) | MST (chi nhánh có hậu tố `-001`); **UNIQUE partial (company_id, tax_code) WHERE tax_code IS NOT NULL AND storage_state <> 'DELETED'** |
| `parent_partner_id` | BIGINT FK → core_partner | chi nhánh → công ty mẹ (thay `partner_type/parent_*` legacy) |
| `address` | VARCHAR(500) | địa chỉ đăng ký kinh doanh (text) |
| `country_id`, `province_id`, `ward_id` | BIGINT FK → core_country/province/ward | lọc theo tỉnh |
| `phone`, `email`, `website` | VARCHAR | liên hệ chung; người liên hệ chi tiết ở `core_partner_contact` |
| `invoice_name`, `invoice_tax_code`, `invoice_address` | VARCHAR | null ⇒ dùng `name/tax_code/address` |
| `third_party_code` | VARCHAR(50) | mã ở hệ thống KH |
| `source` | VARCHAR(50) | `MANUAL` / `IMPORT` / `BFS_ONE` / `LEGACY` |
| `note` | VARCHAR(2000) | |
| `ref_legacy_id` | BIGINT | `lgc_tms_partner.id` để migrate; index |
| `is_customer`, `is_subcontractor`, `is_carrier` | BOOLEAN NOT NULL DEFAULT false | **cờ denormalize** cho lọc nhanh; service đồng bộ khi thêm/bỏ role |

- Không có `type` enum: vai trò = có/không có dòng ở bảng role. Ba cờ `is_*` chỉ để search/grid không phải JOIN.
  EN: no `type` enum — a role exists iff its extension row exists; `is_*` flags are a denormalised filter kept in sync by the service.
- Unique MST theo company ⇒ chặn trùng pháp nhân (lỗi phổ biến nhất ở legacy). Nhà xe cá nhân để `tax_code` null.
  EN: per-company unique tax code blocks duplicate legal entities; individuals leave it null.

### 3.2 Role tables (1-1: `id` PK riêng + `partner_id` FK **UNIQUE** `ON DELETE CASCADE`)

`PersistableEntity` đã có `@Id @GeneratedValue(IDENTITY) id`, nên role table giữ `id` riêng (extends `CompanyEntity`) và dùng
`partner_id` UNIQUE thay vì `@MapsId` — giống legacy (`lgc_tms_customer.tms_partner_id` unique).
EN: the base class already owns a generated `id`, so role tables keep their own id and enforce 1-1 with a unique `partner_id`.

**`core_partner_customer`** — Khách hàng / Customer

| Cột | Ghi chú |
|---|---|
| `partner_id` FK UNIQUE | |
| `customer_group` VARCHAR(50) | phân nhóm KH (VIP, FDI, …) — legacy `group_name` |
| `salesman_account_id` VARCHAR(36), `salesman_name` | sale phụ trách chính (người khác ở `core_partner_owner`) |
| `payment_term_days` INT | công nợ (ngày) |
| `credit_limit` NUMERIC(18,2), `currency` VARCHAR(3) DEFAULT `VND` | hạn mức |
| `vat_rate` NUMERIC(5,2) | legacy `invoice_vat` |
| `job_tracking_rule_id` BIGINT | legacy `tms_job_tracking_rule_id` (bỏ `_label` denorm) |
| `allow_tracking_app` BOOLEAN | legacy `allow_request_tracking_app` |
| `disable_push_trip` BOOLEAN | legacy |
| `status` VARCHAR(20) | `ACTIVE` / `ON_HOLD` (chặn tạo đơn khi vượt hạn mức) |

**`core_partner_subcontractor`** — Thầu phụ / Subcontractor (nhà xe ngoài)

| Cột | Ghi chú |
|---|---|
| `partner_id` FK UNIQUE | |
| `onboarding_status` VARCHAR(20) | `DRAFT` / `APPROVED` / `SUSPENDED` / `BLACKLISTED` (gộp ý `VendorProfileStatus`) |
| `level` VARCHAR(20) | hạng A/B/C (legacy `vendor_level`) |
| `operating_area` VARCHAR(1000), `key_route` VARCHAR(1000) | khu vực / tuyến thế mạnh |
| `vat_rate` NUMERIC(5,2) | legacy `shipment_fee_vat` |
| `payment_term_days` INT | |
| `disable_push_fee`, `disable_push_trip` BOOLEAN | legacy VehicleFleet |
| `contract_no` VARCHAR(50), `contract_expiry` DATE | hợp đồng khung |

> Năng lực xe (container/truck/sàn/lowbed) và GPS là thuộc tính **đội xe** ⇒ nằm ở `tms_fleet` (§3.4), không ở role.
> Xe / tài xế / hồ sơ đánh giá (steps 2-4 của VendorProfile) thuộc module fleet sau này, FK `fleet_id`.
> EN: vehicle capabilities and GPS describe a fleet, so they live in `tms_fleet`; the role keeps commercial data only.
> Vehicles, drivers and the multi-step vendor assessment belong to a later fleet module.

**`core_partner_carrier`** — Carrier (hãng tàu / hãng vận chuyển)

| Cột | Ghi chú |
|---|---|
| `partner_id` FK UNIQUE | |
| `carrier_type` VARCHAR(20) | `SHIPPING_LINE` / `AIRLINE` / `TRUCKING` / `RAIL` |
| `scac_code` VARCHAR(10) | mã SCAC (ONEY, MAEU…); UNIQUE (company_id, scac_code) partial not null |
| `iata_code` VARCHAR(3) | cho airline |
| `deposit_recipient_type` VARCHAR(30) | `NA` / `BEE` / `BEE_AUTHORIZED` / `CUSTOMER_OR_CONSIGNEE` (giữ enum legacy) |
| `free_time_days` INT | DEM/DET mặc định |

### 3.3 Bảng con 1-n / child tables

Mapping: mỗi entity con có `@Column(name = "partner_id") Long partnerId` (giống role table); `CorePartner` **không** giữ
collection. `CorePartnerService.save` đồng bộ danh sách con: upsert theo `id`, xoá các dòng của partner không còn trong payload
(`deleteByPartnerIdAndIdNotIn`). `getById` load con qua `findByPartnerId`.
EN: no `@OneToMany` on the header; children carry `partnerId`, and the service syncs them explicitly on save.

**`core_partner_contact`**: `id`, `partner_id` FK, `full_name` NOT NULL, `position`, `phone`, `email`, `purpose`
(`GENERAL`/`BILLING`/`OPERATION`/`DISPATCH`/`CONTAINER_HANDLER`/`TRUCK_HANDLER`), `is_primary` BOOLEAN, `note`.
Thay `emails`, `container_handler_emails`, `truck_handler_emails` (`Set<String>`) của legacy.

**`core_partner_location`** (= legacy `lgc_tms_partner_address_rel`): `id`, `partner_id` FK, `location_id` FK → `core_location`,
`usage` (`PICKUP`/`DELIVERY`/`BOTH`/`OFFICE`/`DEPOT` — legacy `Export/Import/None`), `contact_name`, `contact_phone`,
`third_party_code`, `is_default` BOOLEAN. **UNIQUE (partner_id, location_id, usage)**.
- Một kho/bãi dùng chung cho nhiều KH chỉ lưu 1 lần ở `core_location` ⇒ không cần cơ chế merge `merged_into_id` của legacy.
  EN: a shared warehouse lives once in `core_location`, so the legacy merge/dedup machinery is unnecessary.
- `core_location` là global; địa chỉ riêng tư của KH vẫn nằm đó (type `Address`) — chấp nhận cho v1 (xem Assumptions).

**`core_partner_bank_account`**: `id`, `partner_id` FK, `bank_name`, `bank_branch`, `account_no`, `account_name`,
`currency`, `is_default`. Cần để thanh toán thầu phụ / hoàn cược carrier. EN: needed to pay subcontractors and receive deposit refunds.

**`core_partner_owner`** (= legacy `TMSPartnerPermission`): `id`, `partner_id` FK, `account_id` VARCHAR(36) (Keycloak UUID, như `created_by_account_id`), `full_name`,
`role` (`SALE_MAN`/`SALE_MANAGER`/`CUSTOMER_SERVICE`/`PURCHASING`), `capability` (`READ`/`WRITE`). UNIQUE (partner_id, account_id, role).

### 3.4 `tms_fleet` — Đội xe / Fleet (thay `lgc_fleet_vehicle_fleet`)

Đội xe nhà (`INTERNAL`) và đội xe thầu phụ (`EXTERNAL`) chung 1 bảng; đội xe nhà **không** phải partner.
EN: internal and subcontractor fleets share one table; an internal fleet is not a partner.

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `code` | VARCHAR(30) NOT NULL | UNIQUE (company_id, UPPER(code)) |
| `name` | VARCHAR(200) NOT NULL | legacy `label` |
| `localized_name` | VARCHAR(200) | legacy `localized_label` |
| `ownership` | VARCHAR(20) NOT NULL | `INTERNAL` / `EXTERNAL` (legacy `fleet_resource`) |
| `subcontractor_partner_id` | BIGINT FK → core_partner | CHECK: `EXTERNAL` ⇒ NOT NULL, `INTERNAL` ⇒ NULL; partner phải có role SUBCONTRACTOR (service check) |
| `fleet_type` | VARCHAR(20) NOT NULL DEFAULT `TRUCK` | `TRUCK` / `MOTORBIKE` |
| `region_code` | VARCHAR(50) | legacy `region_of_responsibility_code` |
| `coordinator_account_id` VARCHAR(36), `coordinator_name` | | legacy `owner_account_id/owner_full_name` |
| `container_support`, `truck_support`, `floor_trailer_support`, `low_bed_trailer_support` | BOOLEAN | năng lực (legacy VehicleFleet + VendorProfile) |
| `has_gps` | BOOLEAN | legacy `gps` |
| `allow_request_ops` | BOOLEAN | legacy |
| `sort_index` | INT | legacy `index` |
| `note` | VARCHAR(1000) | legacy `description` |
| `ref_legacy_id` | BIGINT | `lgc_fleet_vehicle_fleet.id` |

INDEX (company_id, subcontractor_partner_id). Bỏ khỏi legacy: `tax_code`, `bfs_one_code`, `address`, `shipment_fee_vat`,
`push_*_disabled`, `emails*` (đã nằm ở partner/subcontractor/contact), webhook (ngoài scope v1).
EN: legacy columns that duplicated partner data are dropped; they live on the partner, its subcontractor role or contacts.

### 3.5 Quy tắc nghiệp vụ / Business rules

0. Partner có `is_subcontractor` bị `removeRole(SUBCONTRACTOR)` khi còn `tms_fleet` ACTIVE trỏ tới ⇒ lỗi `PARTNER_HAS_ACTIVE_FLEET`.
   EN: a subcontractor role cannot be removed while an active fleet references it.
1. Partner phải có ≥ 1 role khi `ACTIVE`. EN: an active partner holds at least one role.
2. `addRole/removeRole` cập nhật cờ `is_*` trong cùng transaction. EN: flags updated atomically with role rows.
3. Remove role = xoá dòng role (không soft-delete); archive partner = `storage_state = ARCHIVED`.
4. `code` tự sinh nếu trống: `P` + `%06d` từ bảng đếm `core_partner_code_seq(company_id PK, next_value)` khoá dòng (`SELECT … FOR UPDATE`). EN: per-company row-locked counter.
5. `tax_code` chuẩn hoá: trim, bỏ khoảng trắng; validate 10 hoặc 10+`-`+3 chữ số khi `legal_type = COMPANY` và country = VN.
   EN: VN tax codes validated as 10 digits or 10-3 branch form.
6. Chỉ 1 contact `is_primary`, 1 bank account `is_default`, 1 location `is_default` per usage.

## 4. Backend — file/module boundary (module `core`, package `com.of1.tms.core.partner`)

| File | Vai trò |
|---|---|
| `entity/CorePartner.java` | header — **không** `@OneToMany` (dev 2026-12-01); bảng con tự giữ `partner_id` |
| `entity/CorePartnerCustomer.java`, `CorePartnerSubcontractor.java`, `CorePartnerCarrier.java` | role, extends `CompanyEntity`, `partner_id` UNIQUE |
| `entity/CorePartnerContact.java`, `CorePartnerLocation.java`, `CorePartnerBankAccount.java`, `CorePartnerOwner.java` | con |
| `entity/PartnerRole.java` (enum `CUSTOMER/SUBCONTRACTOR/CARRIER`) | chỉ dùng ở API, không lưu DB |
| `repository/CorePartner*Repository.java` | |
| `partner/PartnerSearchRequest.java` | `search`, `roles: List<PartnerRole>`, `provinceId`, `storageState`, `limit` |
| `partner/CorePartnerService.java` | RPC (bảng dưới) |
| `resources/sql/partner/PartnerSearchSql.groovy` | search name/short_name/code/tax_code + lọc cờ role |
| `entity/TmsFleet.java`, `repository/TmsFleetRepository.java`, `fleet/CoreFleetService.java` | đội xe: `search(ownership, subcontractorPartnerId)`, `getById`, `save`, `changeStorageState` |
| `db/changelog/changes/<ts>-core-partner-tables.yaml` | DDL (9 bảng + `tms_fleet`) + partial unique indexes + CHECK ownership (sql) |

RPC (`CorePartnerService`):

| Method | Access | Ghi chú |
|---|---|---|
| `search(PartnerSearchRequest)` | default | grid + picker (`BBRefPartner` lọc theo `roles`) |
| `getById(Long)` | default | header + role rows + children |
| `getByTaxCode(String)` | default | check trùng trước khi tạo |
| `save(PartnerModel)` | WRITE | lưu header + children; role payload có ⇒ upsert role |
| `addRole(id, role, payload)` / `removeRole(id, role)` | WRITE | đồng bộ `is_*` |
| `changeStorageState(List<Long>, StorageState)` | WRITE | bulk |

RPC (`CoreFleetService`): `search`, `getById`, `save` (EXTERNAL cần partner có role SUBCONTRACTOR ⇒ lỗi `FLEET_SUBCONTRACTOR_REQUIRED`), `changeStorageState`.

## 5. Frontend (`webui/tms/src/partner/`, menu Danh mục › Đối tác)

| File | Vai trò |
|---|---|
| `PartnerListPlugin.ts` | plugin `DbEntityList` (legacy — V2 đã bị gỡ, cùng pattern `UnitListPlugin` + `PageBackend`) → `CorePartnerService.search`, `withRoles([...])` |
| `PartnerList.tsx` | 1 grid, tab/filter: Tất cả · Khách hàng · Thầu phụ · Carrier; cột code, short_name, name, tax_code, role badges, province |
| `PartnerEditor.tsx` | form header + tab theo role đang bật (checkbox bật/tắt role) + tab Liên hệ / Địa chỉ (picker `core_location`) / Ngân hàng / Phụ trách |
| `BBRefPartner.tsx` | autocomplete, prop `roles` (vd đơn hàng: `['CUSTOMER']`, chi phí: `['SUBCONTRACTOR']`) |
| menu: 3 entry tắt (Khách hàng / Thầu phụ / Carrier) mở cùng `PartnerList` với filter preset | |

## 6. Task plan (TDD)

1. Branch `ai/partner` từ `develop` (worktree riêng).
2. Liquibase DDL (8 bảng + partial unique + sequence).
3. RED `CorePartnerServiceIT`: tạo partner + role customer; thêm role subcontractor cho cùng MST (không tạo record mới); trùng MST ⇒ lỗi `PARTNER_TAX_CODE_DUPLICATED`; removeRole cập nhật cờ; search lọc theo role; code tự sinh; MST VN sai định dạng lỗi; contact primary duy nhất; company isolation (company B không thấy partner company A).
4. GREEN: entities, repos, Groovy SQL, service.
5. UI: RED vitest `PartnerListPlugin` → GREEN list/editor/BBRefPartner.
6. (Tuỳ chọn, TODO riêng) script migrate `lgc_tms_partner` + `lgc_tms_customer/carrier` + `lgc_fleet_vehicle_fleet` (EXTERNAL) → tms, merge theo MST.
7. Review: `/code-review` + `./gradlew :core:test` + `pnpm test`.

## 7. Assumptions / Open questions

- "Thầu phụ" = nhà xe ngoài (legacy `Vendor` + `VehicleFleet EXTERNAL_COMPANY`); "Carrier" = hãng tàu/hãng vận chuyển chủ
  container (legacy `TMSCarrier` có `deposit_recipient_type`). `TMSAgent` legacy (đại lý) **không** đưa vào v1 — thêm role sau rất rẻ
  nhờ pattern 1-1. EN: subcontractor = external trucking company; carrier = shipping line; legacy Agent role deferred.
- Partner **company-scoped**: mỗi công ty (tenant) có danh bạ đối tác riêng, khác `core_unit`/`core_location` (global).
  EN: partners are tenant-private, unlike the global unit/location catalogs.
- Địa chỉ dùng `core_location` (global) ⇒ địa chỉ kho của KH công ty A có thể hiện ở picker của công ty B. Nếu không chấp nhận
  ⇒ thêm `company_id` nullable vào `core_location` (TODO riêng). EN: open question about location privacy across tenants.
- Không migrate dữ liệu legacy trong v1 (chừa `ref_legacy_id`, `source = LEGACY`). EN: legacy migration is a follow-up TODO.
- Hub membership (`TMSCustomerMembership`), webhook config, job-tracking-rule entity: ngoài scope v1 (chỉ giữ id).
