# Design — Partner master: Customer / Subcontractor / Carrier / Agent cho of1-tms (rev 2)

> Brainstorm: `brainstorms/of1-tmsv2/partner.md`. Rev 1: 2026-12-01 · **Rev 2: 2026-12-10** (viết lại theo các quyết định 2026-12-10).
> Target repo: `/c/OF1/of1-tms-platform/of1-tms/` (module `core` + `webui`). Branch: `ai/partner` (từ `ai/entity-base`, D11).
> Legacy tham chiếu: `of1-platform/of1-tms/module/tms/core/.../core/partner/` (`TMSPartner`, `TMSCustomer`, `TMSCarrier`, `TMSAgent`,
> `TMSPartnerAddress(+Rel)`, `TMSPartnerPermission`) + `fleet/.../VehicleFleet.java` + `fleet/vendor/entity/TMSVendorProfile.java`.
> Sơ đồ ER: `partner-er-diagram.html` (cùng thư mục).
> Openspec `openspec/changes/partner-master/` còn theo rev 1 — sinh lại sau khi dev duyệt rev 2.

## 0. Trạng thái quyết định / Decision status

| # | Nội dung | Trạng thái |
|---|---|---|
| D1 | Party + Role: 1 `core_partner` + bảng role 1-1, Java composition (không `@Inheritance`) | ✅ dev 2026-12-01 |
| D2 | Tiền tố `core_partner*`; header không `@OneToMany`; bỏ `bfs_one_code` | ✅ dev 2026-12-01 |
| D3 | 4 role: `CUSTOMER` / `SUBCONTRACTOR` / `CARRIER` / `AGENT` — dev 2026-12-10 đổi lại `VENDOR` → `SUBCONTRACTOR`; tên `VENDOR` để dành cho nhà cung cấp chung (depot, hải quan…) sau này | ✅ dev 2026-12-10 |
| D4 | Agent = forwarder (đại lý giao nhận, thường ở nước ngoài) | ✅ dev 2026-12-10 |
| D5 | MST xuất hoá đơn khác ⇒ `core_partner_bill_to` (bỏ 3 cột `invoice_*`) | ✅ dev 2026-12-10 |
| D6 | Thanh toán ở phần mềm kế toán ⇒ **không** có `core_partner_bank_account` ở v1 | ✅ dev 2026-12-10 |
| D7 | TMS vẫn lưu chi phí ⇒ module chi phí **riêng** (change sau) | ✅ dev 2026-12-10 |
| D8 | Carrier chỉ `SHIPPING_LINE` / `AIRLINE` / `RAIL` — bỏ `TRUCKING` (trùng thầu phụ) | ✅ dev 2026-12-10 |
| D9 | Chưa làm kế toán ⇒ **không** có `accounting_code` ở v1 (thêm khi có change kế toán / chi phí) | ✅ dev 2026-12-10 |
| P1 | Đăng nhập Subcontractor/Customer gắn vào **contact** (`account_id`, `portal_access`) | 🟡 đề xuất (theo nghiên cứu §2) |
| D10 | Giữ `core_account.user_type` = `INTERNAL` / `PARTNER` / `DRIVER` (ranh giới bảo mật, như Odoo) | ✅ dev 2026-12-10 |
| P3 | Cột `core_partner_agent` | 🟡 giữ tạm (dev 2026-12-10), `unverified`, chờ nghiệp vụ |
| D11 | Branch `ai/partner` tách từ `ai/entity-base` | ✅ dev 2026-12-10 |
| D12 | Bỏ `disable_push_fee` / `disable_push_trip` (cờ đẩy sang BFS One — `BFSOneApiLogic`, `TMSBillReportSql`); hoãn `job_tracking_rule_id`, `allow_tracking_app` sang module bill / app | ✅ dev 2026-12-10 |
| D13 | Carrier: `iata_code` → `iata_designator` (2 ký tự, vd `VN`) + `awb_prefix` (3 số, vd `738`); `scac_code` VARCHAR(4) | ✅ dev 2026-12-10 |
| D14 | DEM/DET free time và cược container đi theo **từng container** ⇒ bỏ `free_time_days`, `deposit_recipient_type` khỏi carrier; để ở module container / chi phí sau (legacy chỉ lưu + hiển thị, không nghiệp vụ nào đọc) | ✅ dev 2026-12-10 |
| D15 | Partner **dùng chung theo cây công ty**: `company_id` = node sở hữu, thấy ở node đó + mọi node con (`parent_path`); 1 bộ role / điều khoản cho cả cây ở v1. Unique `code`, `tax_code`, SCAC, AWB prefix xét **trong cùng nhánh** (tổ tiên + hậu duệ), không chỉ 1 company. Như Odoo contacts / D365 global address book / SAP BP | ✅ dev 2026-12-10 |
| D16 | `core_external_system` + `core_partner_ext_ref` (P6), danh mục kế thừa xuống công ty con; bỏ `third_party_code` trên header | ✅ dev 2026-12-10 |
| D17 | Địa chỉ theo chi nhánh lưu **thẳng trên `core_partner_location`**: `branch_name`, `short_address` (luôn dùng trên HĐ; sau này có thể dùng cho thông tin chuyến gửi khách); đơn lấy địa chỉ HĐ từ điểm giao nhận của khách (khi khách tự trả) → header bill-to partner. Chi nhánh MST riêng = partner con + bill-to. Bỏ bảng riêng (P8) | ✅ dev 2026-12-10 |
| D18 | **Bill-to theo công ty**: `core_partner_bill_to` `extends CompanyEntity`. `company_id` là **công ty tạo liên kết**, do `AuditEntityListener` gán từ công ty đang đăng nhập; trước đây code gán bằng công ty của khách hàng. Một công ty thấy liên kết của mình + của công ty cha; chỉ công ty tạo được sửa/xoá. Mặc định: công ty gần nhất thắng. Partner bill-to phải thấy được từ công ty tạo liên kết. Như SAP (partner function theo sales area), D365 (customer account theo legal entity) | ✅ dev 2026-12-11 |

EN: D-rows are decided by the dev; P-rows are proposals still awaiting a decision.

## 1. Mục tiêu / Goal

Một cấu trúc lưu trữ cho mọi đối tác của TMS: **Customer** (khách thuê vận chuyển), **Subcontractor** (nhà xe thầu phụ),
**Carrier** (hãng tàu / hãng bay / hãng vận chuyển), **Agent** (forwarder đại lý). Nghiệp vụ sau (đơn, chuyến, chi phí, hoá đơn)
chỉ tham chiếu **một** khoá `partner_id`. Subcontractor và Customer được cấp tài khoản đăng nhập portal.
EN: one store for all counterparties — customers, trucking subcontractors, carriers, agents — referenced by a single `partner_id`; subcontractors and customers can log in to a portal.

## 2. Nghiên cứu / Research

| Chủ đề | Hệ thống / nguồn | Cách làm | Áp dụng |
|---|---|---|---|
| 1 đối tác nhiều vai trò | [SAP BP in TM](https://learning.sap.com/courses/business-processes-in-sap-s-4hana-transportation-management/using-business-partner-for-transportation-management_f49ecf0b-ff7b-474c-ba5b-8cc8ad969ce8), [SAP CVI](https://blogs.sap.com/2017/02/22/business-partner-customer-vendor-integration-s4-hana) | 1 BP nhiều role (FLCU01 khách, FLVN01 NCC, Carrier CRM010) | D1, D3 |
| | [Oracle TCA](https://docs.oracle.com/cd/E18727_01/doc.121/e13662/T358453T358474.htm) | `HZ_PARTIES` trung lập vai trò; contact = quan hệ "contact of" | D1 |
| Đăng nhập portal | [D365 vendor collaboration users](https://learn.microsoft.com/en-us/dynamics365/supply-chain/procurement/manage-vendor-collaboration-users), [D365 setup](https://learn.microsoft.com/en-us/dynamics365/supply-chain/procurement/set-up-maintain-vendor-collaboration) | cấp user cho **contact person** của vendor; vendor bật *Collaboration activation*; role external admin / user; 1 người là contact của nhiều vendor | P1 |
| | [Odoo portal access](https://www.odoo.com/documentation/18.0/applications/general/users/portal.html) | "Grant portal access" trên **contact**; record rule lọc theo `commercial_partner_id` | P1 |
| | [Salesforce account roles](https://trailhead.salesforce.com/content/learn/projects/communities_share_crm_data/account_roles_hierarchy) | **Contact** → "Enable Customer User"; account role User/Manager/Executive | P1 |
| Loại user | [Odoo users](https://www.odoo.com/documentation/latest/applications/general/users.html) | Internal / Portal / Public; portal có quyền cố định, không vào group nội bộ | D10 |
| Agent | [Oracle OTM Shipping Agent](https://docs.oracle.com/en/cloud/saas/transportation/25c/otmol/job/shipping_agent/shipping_agent_contact.htm), [Magaya CRM-I-44](https://magaya.ideas.aha.io/ideas/CRM-I-44), [Magaya FAQ](https://www.magaya.com/faq/) | Agent là đối tượng / danh sách riêng; agent xem lô qua LiveTrack | D4, `core_partner_agent` |
| | [TT Club agency agreement](https://www.ttclub.com/news-and-resources/news/article/tt-talk-tt-club-international-freight-forwarding-agency-agreement/) | quan hệ agent dựa trên agency agreement | P3 |
| Bill-to | [NĐ 123/2020 Đ10 k5](https://thuvienphapluat.vn/hoi-dap-phap-luat/noi-dung-nao-bat-buoc-tren-hoa-don-dien-tu-theo-nghi-dinh-123-138008656.html) | hoá đơn ghi tên, địa chỉ, **MST người mua** (NĐ 70/2025 sửa Đ10 — chi tiết `unverified`) | D5 |
| | [SAP partner functions](https://learning.sap.com/courses/fundamental-customizing-in-sap-s-4hana-sales/applying-the-partner-function-concept) | sold-to / ship-to / **bill-to** / payer; 1 sold-to nhiều bill-to | D5 |
| | [SAP customer master — partner functions per sales area](https://help.sap.com/saphelp_470/helpdata/en/7f/f63420ac6111d2b44c006094b9ea37/content.htm), [SAP sold-to master](https://help.sap.com/saphelp_erp2005/helpdata/EN/12/084d03470311d1894a0000e8323352/content.htm) | bill-to / payer khai **theo sales area** ⇒ cùng khách, mỗi sales org một bill-to | D18 |
| | [D365 customers per legal entity](https://learn.microsoft.com/en-us/training/modules/configure-accounts-receivable-dyn365-finance/8-customers), [D365 centralized payments](https://github.com/MicrosoftDocs/Dynamics-365-Unified-Operations-Public/blob/main/articles/finance/accounts-receivable/centralized-payments-accounts-receivable.md) | customer account (gồm invoice account) riêng từng legal entity, chung ID qua global address book | D18 |
| | [OCA sale_invoice_to_partner](https://apps.odoo.com/apps/modules/19.0/sale_invoice_to_partner) | "Invoice To" = partner độc lập khác khách đặt | D5 |
| Ngân hàng | [Luật GTGT 48/2024 — 5 triệu](https://lsvn.vn/giao-dich-tu-5-trieu-dong-tro-len-phai-chuyen-khoan-moi-duoc-khau-tru-thue-gtgt-a159903.html), [Odoo batch payments](https://www.odoo.com/documentation/master/applications/finance/accounting/payments/batch.html) | cần STK khi hệ thống tự lập chuyển khoản | D6 (kế toán làm ⇒ bỏ) |
| Chi phí | [SAP TM FSD](https://help.sap.com/saphelp_tm90/helpdata/en/2f/90ba3c7a8540e59f5ca0959d82e994/content.htm), [OTM → Payables](https://docs.oracle.com/cd/E58077_01/doc.116/e50313/processintepayinvo.htm) | TMS tính + đối chiếu chi phí → chuyển sang kế toán → nhận lại số hoá đơn / trạng thái | D7 |
| — | CargoWise | `unverified` — không có doc công khai | — |

**Phương án đã loại / Rejected**
- 1 bảng mỗi loại (A) hoặc 1 bảng + `type` (B, như legacy): công ty vừa khách vừa nhà xe bị trùng record / trùng MST. EN: duplicates multi-role companies.
- Bảng nối `core_partner_account` (account ↔ partner): D365/Odoo/Salesforce đều cấp login cho **người** (contact), không cho pháp nhân. EN: logins belong to people, not companies.
- 3 cột `invoice_*` trên header: chỉ chứa được 1 phương án, không có MST độc lập. EN: only one alternative, no independent tax code.

### 2.4 Mã liên kết phần mềm đối tác / External system codes (proposal P6, 2026-12-10, chờ dev chốt)

Bài toán: một partner có mã riêng ở **nhiều** phần mềm khác (ERP/WMS của khách gửi đơn qua API, phần mềm nhà xe, sau này MISA / BFS One). Cột `third_party_code` duy nhất chỉ chứa được 1 hệ thống.
EN: a partner has its own code in several external systems; one `third_party_code` column holds only one.

| Hệ thống | Cách làm | Nguồn |
|---|---|---|
| SAP BP | bảng `BUT0ID` (partner, **ID type**, ID number); ID type tự khai báo; kiểm tra trùng theo từng type | [SAP Help — 0BP_ID](https://help.sap.com/saphelp_crm700_ehp03/helpdata/en/6d/7ce8539b0e424de10000000a174cb4/content.htm), [SAP blog BUT0ID](https://blogs.sap.com/2022/02/09/extending-and-exposing-but0id-for-the-fiori-app-manage-business-partner-master-data/) |
| Oracle OTM | **refnum** = (qualifier, value) nhiều dòng; tích hợp tra location theo `LOCATION_REFNUM`; service provider alias qualifier (vd `VENDOR_NUM`) | [OTM reference numbers](https://docs.oracle.com/en/cloud/saas/transportation/25a/otmol/general/reference_numbers.htm), [OTM location alias](https://docs.oracle.com/en/cloud/saas/transportation/26a/otmol/field_definitions/location_alias.htm) |
| Salesforce | trường **External ID** unique cho từng hệ thống nguồn; upsert khớp theo nó; trùng giá trị ⇒ lỗi | [Salesforce upsert](https://developer.salesforce.com/docs/atlas.en-us.api.meta/api/sforce_api_calls_upsert.htm) |

⇒ Đề xuất:
```
core_external_system (company-scoped)            core_partner_ext_ref
  id, code UQ (vd ERP_SAMSUNG, MISA, BFS_ONE)  ◄── external_system_id FK
  name                                              partner_id FK → core_partner
  owner_partner_id FK → core_partner (nullable)     external_code  VARCHAR(100)
  note                                              external_name, note
                                                    UNIQUE (external_system_id, external_code)   ← tra ngược khi nhận dữ liệu
                                                    UNIQUE (partner_id, external_system_id)       ← 1 mã / hệ thống
```
- `external_system` = "ID type" của SAP / "qualifier" của OTM; `owner_partner_id` cho biết phần mềm đó của đối tác nào (ERP của khách A).
- Bỏ cột `core_partner.third_party_code`. `accounting_code` sau này = 1 dòng với hệ thống `MISA` ⇒ không cần cột riêng.
- `core_partner_location.third_party_code` (mã địa chỉ trong hệ thống khách) giữ ở v1; tổng quát hoá sang bảng tương tự khi làm tích hợp đơn hàng.
- `getByExternalCode(systemCode, externalCode)` cho API nhận đơn.
- **Dev 2026-12-10: P6 OK; danh mục theo company, công ty con đi theo công ty mẹ.** Cách làm: `core_external_system.company_id` = node sở hữu; hiển thị cho node đó **và mọi node con** (theo `parent_path` của change `company-hierarchy`, cùng cơ chế `include_children` của `rbac`). Node con thêm được hệ thống riêng; `code` không được trùng với tổ tiên / hậu duệ trong cùng nhánh (service check `EXTERNAL_SYSTEM_CODE_DUPLICATED`). Như Odoo (bản ghi không gắn chi nhánh dùng chung cho công ty mẹ + chi nhánh — [Odoo companies](https://www.odoo.com/documentation/master/applications/general/companies.html)) và D365 cross-company sharing cho dữ liệu tham chiếu ([D365](https://learn.microsoft.com/en-us/dynamics365/fin-ops-core/dev-itpro/sysadmin/cross-company-data-sharing)).
  EN: catalog owned by a company node, visible to its descendants; codes unique along the lineage.
EN: a per-company external-system catalog plus a partner ↔ (system, code) table, as SAP BUT0ID / OTM refnums; replaces `third_party_code` and later `accounting_code`.

### 2.5 Hệ thống ngoài trong form Đối tác / External systems in the Partner form (P9 — ✅ dev chọn C, 2026-12-18; openspec `partner-external-tab`)

TODO dev: "Kiểm tra App Danh Mục: có thể đưa App hệ thống ngoài vào form Đối Tác để control theo đối tác Khách Hàng, Thầu,…"

**Hiện trạng (develop `c230b83`)** / Current state
- App **Danh mục** (`webui/tms/src/partner/partnerMenu.ts`, `CATALOG_APP_ENTRY`): Đối tác · Khách hàng · Thầu phụ · Carrier · Agent (5 lối tắt cùng `PartnerPage`, app `core.partner`) · **Hệ thống ngoài** (`ExternalSystemPage`, app RBAC riêng `core.external_system`).
- `core_external_system(code, name, owner_partner_id?, note)` theo company, kế thừa xuống công ty con (D16).
- Form Đối tác đã có tab **"Mã hệ thống ngoài"** (`PartnerExtRefListEditor` → `core_partner_ext_ref`: mã của đối tác này trong hệ thống X). Picker `BBRefExternalSystem` chỉ chọn, không tạo mới.
- Vấn đề: khai "ERP của khách A" phải rời form → màn Hệ thống ngoài → chọn chủ sở hữu A → quay lại. Form đối tác không cho thấy đối tác này có những phần mềm nào.
EN: the catalog is a separate screen with its own RBAC app; the partner form holds codes only, not the partner's own systems.

**Nghiên cứu / Research**

| Hệ thống | Danh mục hệ thống / loại mã | Gắn theo đối tác | Nguồn |
|---|---|---|---|
| SAP BP | ID type / category khai ở Customizing (tập trung) | tab **Identification** trên BP: (ID type, số); kiểm tra trùng theo type | [SAP Help — Identification Numbers](https://help.sap.com/saphelp_470/helpdata/EN/89/dc3d3a1bc32619e10000000a114084/content.htm), [KBA 3780554](https://userapps.support.sap.com/sap/support/knowledge/en/3780554) |
| CargoWise | EDI Client khai ở Maintain › EDI Messaging › EDI Client Details | gắn EDI Client vào tab **EDI Communications** của Organization | [Chain.io guide](https://chain-help.freshdesk.com/support/solutions/articles/206000047118-setting-up-a-cargowise-eadaptor-next-edi-client-host-system), [Logixboard guide](https://help.logixboard.com/en/articles/15888871-cargowise-eadaptor-next-migration) |
| Odoo | định dạng e-invoice / đăng ký Peppol ở Accounting › Settings | tab **Accounting** của partner: format + Peppol EAS / Endpoint, nút Verify | [Odoo EDI docs](https://www.odoo.com/documentation/19.0/applications/finance/accounting/customer_invoices/electronic_invoicing.html) |
| Oracle OTM | refnum qualifier (danh mục) | refnum trên location / service provider | §2.4 |

⇒ Các hệ thống đều **tách 2 tầng**: danh mục cấu hình tập trung, còn **liên kết + bật theo đối tác** nằm ngay trên form đối tác. Không hệ thống nào bỏ danh mục tập trung. Chi tiết từng trường tab EDI Communications của CargoWise: `unverified` (doc công khai không mô tả).
EN: all compared systems keep a central catalog and put the per-partner link/activation on the partner form.

**Phương án / Options**

| | Mô tả | Ưu | Nhược |
|---|---|---|---|
| A | Giữ nguyên | không đổi code | vẫn phải rời form để khai phần mềm của đối tác |
| B | Bỏ màn Hệ thống ngoài; chỉ quản lý trong form; `owner_partner_id` bắt buộc; MISA / BFS One gắn vào partner "Đội nhà" | 1 nơi duy nhất | khác SAP / CW / Odoo; mất danh sách tổng; self partner theo company còn danh mục kế thừa nhánh ⇒ lẫn; gộp app RBAC `core.external_system` vào `core.partner` (migration quyền) |
| **C (khuyến nghị)** | Form đối tác: tab **"Hệ thống ngoài"** 2 phần — (1) *Phần mềm của đối tác này* = `core_external_system` có `owner_partner_id = partner`, thêm / sửa / lưu trữ ngay (owner điền sẵn, `CoreExternalSystemService.save`); (2) *Mã của đối tác ở hệ thống khác* = `PartnerExtRefListEditor` hiện có. Màn Hệ thống ngoài **giữ** làm danh mục tổng (lọc theo "Đơn vị sở hữu"), đưa xuống cuối menu Danh mục | khớp mô hình 2 tầng; không đổi schema; quyền giữ nguyên | thêm 1 khối UI; phần (1) cần quyền `core.external_system` WRITE (không có ⇒ chỉ xem) |

- Quyền (C): phần (1) kiểm `can(WRITE, APPS.EXTERNAL_SYSTEM)` — server đã chặn qua `@RpcMethod(app = EXTERNAL_SYSTEM)`; phần (2) theo `core.partner` như hiện tại. Hệ thống kế thừa từ công ty mẹ chỉ đọc (cờ `inherited`).
- Lưu (assumption): phần (1) lưu riêng từng dòng, **không** gộp vào `PartnerSaveRequest` ⇒ đối tác mới phải lưu trước mới thêm hệ thống.
- Không đổi DB. "Control" bật / tắt tích hợp theo đối tác (kiểu CargoWise EDI Communications: active, loại message, endpoint) **để sang change tích hợp đơn hàng sau** — nhu cầu v1 `unverified`.
EN: recommend C — a per-partner systems section in the form, the existing code list kept, the central catalog kept as overview; no schema change; per-partner integration switches deferred.

## 3. Data model

Schema `tms`. Mọi bảng extends `CompanyEntity` (id BIGINT, version, audit, `storage_state`, `company_id`) theo `entity-base`, trừ khi ghi chú.
EN: all tables are company-scoped `CompanyEntity` unless noted.

```
                              core_partner  (1 pháp nhân / legal entity)
                              is_customer · is_subcontractor · is_carrier · is_agent
     1-1 role (partner_id UQ)          │                         1-n children
 ┌────────────┬────────────┬───────────┼───────────┬───────────────┬──────────────┬───────────────┐
 _customer    _subcontr.   _carrier    _agent      _contact        _location      _owner          _bill_to
 portal_      portal_                              portal_access   → core_location (nội bộ         (customer →
 enabled      enabled                              account_id ──┐                  phụ trách)      partner khác)
                 │                                              │
                 │ n-1 subcontractor_partner_id (EXTERNAL)      └──► core_account (user_type = PARTNER)
             tms_fleet (INTERNAL | EXTERNAL) ──1-n──► tms_fleet_vehicle (đã có, thêm fleet_id)
```

### 3.1 `core_partner` — header

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `code` | VARCHAR(30) NOT NULL | `P000123` tự sinh hoặc nhập tay; UNIQUE (company_id, UPPER(code)) |
| `name` | VARCHAR(300) NOT NULL | tên pháp nhân đầy đủ |
| `short_name` | VARCHAR(100) | tên tắt hiển thị |
| `legal_type` | VARCHAR(20) NOT NULL | `COMPANY` / `INDIVIDUAL` |
| `tax_code` | VARCHAR(20) | UNIQUE partial (company_id, tax_code) WHERE NOT NULL AND storage_state <> 'DELETED' |
| `parent_partner_id` | BIGINT FK → core_partner | chi nhánh (MST `-001`) → công ty mẹ |
| `address` | VARCHAR(500) | địa chỉ đăng ký kinh doanh (= địa chỉ trên hoá đơn) |
| `country_id`, `province_id`, `ward_id` | BIGINT FK | |
| `phone`, `email`, `website` | VARCHAR | liên hệ chung |
| `source` | VARCHAR(20) | `MANUAL` / `IMPORT` / `LEGACY` |
| `note` | VARCHAR(2000) | |
| `ref_legacy_id` | BIGINT | `lgc_tms_partner.id`; index |
| `is_customer`, `is_subcontractor`, `is_carrier`, `is_agent` | BOOLEAN NOT NULL DEFAULT false | cờ denormalize để lọc nhanh, service đồng bộ |

Bỏ so với rev 1: `invoice_name / invoice_tax_code / invoice_address` (D5), `is_subcontractor` (D3).
EN: the invoice_* columns and the subcontractor flag are gone.

### 3.2 Role tables (1-1: `partner_id` FK UNIQUE, ON DELETE CASCADE)

**`core_partner_customer`** — Customer

| Cột | Ghi chú |
|---|---|
| `customer_group` VARCHAR(50) | VIP, FDI… |
| `salesman_account_id` VARCHAR(36), `salesman_name` | sale chính |
| `payment_term_days` INT, `credit_limit` NUMERIC(18,2), `currency` VARCHAR(3) DEFAULT `VND` | công nợ / hạn mức |
| `vat_rate` NUMERIC(5,2) | |
| `status` VARCHAR(20) | `ACTIVE` / `ON_HOLD` |
| `portal_enabled` BOOLEAN DEFAULT false | **P1** — cho phép cấp login cho contact |

**`core_partner_subcontractor`** — Subcontractor (nhà xe thầu phụ)

| Cột | Ghi chú |
|---|---|
| `onboarding_status` VARCHAR(20) | `DRAFT` / `APPROVED` / `SUSPENDED` / `BLACKLISTED` |
| `level` VARCHAR(20) | hạng A/B/C |
| `operating_area`, `key_route` VARCHAR(1000) | khu vực / tuyến thế mạnh |
| `vat_rate` NUMERIC(5,2), `payment_term_days` INT | |
| `contract_no` VARCHAR(50), `contract_expiry` DATE | hợp đồng khung |
| `portal_enabled` BOOLEAN DEFAULT false | **P1** |

**`core_partner_carrier`** — Carrier

| Cột | Ghi chú |
|---|---|
| `carrier_type` VARCHAR(20) | `SHIPPING_LINE` / `AIRLINE` / `RAIL` (nhà xe là SUBCONTRACTOR, không phải carrier) |
| `scac_code` VARCHAR(4) | mã SCAC 2–4 chữ (NMFTA), vd `MAEU`; UNIQUE (company_id, scac_code) partial |
| `iata_designator` VARCHAR(2) | mã hãng bay IATA 2 ký tự, vd `VN` (có thể trùng giữa hãng khách / cargo) |
| `awb_prefix` VARCHAR(3) | mã 3 số của hãng = 3 số đầu số AWB, vd `738`; UNIQUE (company_id, awb_prefix) partial |

Không có ở carrier (D14): DEM/DET free time, cược container — theo từng container ở module sau.
EN: free time and container deposits are per container, not carrier master data.

**`core_partner_agent`** — Agent (forwarder) — **P3, `unverified`**

| Cột | Ghi chú |
|---|---|
| `agreement_no` VARCHAR(50), `agreement_valid_from`, `agreement_valid_to` DATE | agency agreement |
| `settlement_currency` VARCHAR(3) | |
| `profit_share_percent` NUMERIC(5,2) | |
| `network` VARCHAR(50) | WCA / FIATA / … |
| `iata_code` VARCHAR(20) | |

Vai trò origin / destination agent trên từng lô → module shipment sau. EN: per-shipment agent roles come later.

### 3.3 Bảng con / child tables (giữ `partner_id`, header không có collection)

**`core_partner_contact`**: `full_name` NOT NULL, `position`, `phone`, `email`,
`purpose` (`GENERAL`/`BILLING`/`OPERATION`/`DISPATCH`/`CONTAINER_HANDLER`/`TRUCK_HANDLER`), `is_primary`, `note`,
**`portal_access` BOOLEAN DEFAULT false**, **`account_id` BIGINT FK → core_account** (nullable). UNIQUE (partner_id, account_id).
Một người làm việc cho nhiều partner ⇒ nhiều dòng contact cùng `account_id` (như D365). EN: one person, many partners → many contact rows sharing one account.

**`core_partner_location`**: `location_id` FK → `core_location`, `usage` (`PICKUP`/`DELIVERY`/`BOTH`/`OFFICE`/`DEPOT`),
`contact_name`, `contact_phone`, `third_party_code`, `is_default`, **`branch_name`**, **`short_address`** (D17). UNIQUE (partner_id, location_id, usage).

**`core_partner_owner`** (nội bộ phụ trách): `account_id`, `full_name`, `role` (`SALE_MAN`/`SALE_MANAGER`/`CUSTOMER_SERVICE`/`PURCHASING`),
`capability` (`READ`/`WRITE`). UNIQUE (partner_id, account_id, role).

**`core_partner_bill_to`** (D5): `customer_partner_id` FK, `bill_to_partner_id` FK → core_partner (phải có role CUSTOMER), `is_default`, `note`.
UNIQUE (customer_partner_id, bill_to_partner_id, company_id). Đơn / bill lưu `bill_to_partner_id` (mặc định: bill-to `is_default`, không có ⇒ chính khách)
và **snapshot** tên / MST / địa chỉ lúc xuất hoá đơn. Payer tách khỏi bill-to: ngoài v1.
EN: bill-to links a customer to another partner with its own tax code; orders snapshot invoice data.

**Bill-to theo công ty (D18, dev 2026-12-11)**: entity `extends CompanyEntity`; `company_id` = công ty **tạo liên kết**.
Ví dụ OF1 Holding (cha) → OF1 Hà Nội, OF1 HCM (con); khách Vinamilk thuộc Holding.
1. **Thấy**: liên kết của công ty mình + của các công ty cha (`CompanyLineage.lineage`, chiều lên). Holding tạo `Vinamilk → Vinamilk Tổng` ⇒ cả 3 công ty thấy; Hà Nội tạo `Vinamilk → Vinamilk CN HN` ⇒ chỉ Hà Nội thấy.
2. **Kiểm tra khi lưu**: partner bill-to phải thấy được từ **công ty tạo liên kết** (`visibleOwners(company hiện tại)`), có role CUSTOMER, không ARCHIVED. Picker bill-to tìm theo công ty đang đăng nhập (đúng như hiện nay).
3. **Mặc định**: công ty gần nhất thắng — Hà Nội dùng default của Hà Nội, không có ⇒ của Holding; HCM ⇒ của Holding; không có ở đâu ⇒ chính khách.
4. **Sửa / xoá**: `saveBillTos` chỉ thay danh sách của công ty hiện tại (upsert + xoá phần còn lại **trong công ty đó**); id của công ty khác trong payload ⇒ `NOT_FOUND`. `getById` trả liên kết thấy được kèm `companyId` + `inherited` (liên kết của công ty cha, chỉ đọc).
5. **DB**: bỏ `core_partner_bill_to_uq_pair`; thêm unique `(customer_partner_id, bill_to_partner_id, company_id)` + partial unique `(customer_partner_id, company_id) WHERE is_default`. Không cần backfill (dữ liệu dev đang có `company_id` = công ty của khách, vẫn hợp lệ).
6. `PARTNER_IS_BILL_TO` xét liên kết ở **mọi** công ty. Bỏ role CUSTOMER của A ⇒ xoá mọi liên kết bill-to **của A** ở mọi công ty (review L1).
7. Thứ tự lấy địa chỉ HĐ (D17): location → bill-to mặc định của công ty gần nhất → header.
EN: bill-to links are per company (the creator). A company sees its own and its ancestors' links; only the creator edits; the nearest company's default wins; the bill-to partner must be visible from the creating company. Same idea as SAP's per-sales-area partner functions and D365's per-legal-entity customer accounts.

**Địa chỉ hoá đơn theo chi nhánh** (D17, dev 2026-12-10 — lưu thẳng trên `core_partner_location` cho đơn giản):
| Cột thêm vào `core_partner_location` | Kiểu | Ý nghĩa |
|---|---|---|
| `branch_name` | VARCHAR(255) | tên chi nhánh của điểm giao nhận, vd "CN Bình Dương" |
| `short_address` | VARCHAR(500) | địa chỉ rút gọn theo yêu cầu khách; **luôn dùng trên HĐ** khi có (không có ⇒ địa chỉ đầy đủ của `core_location`) |

- Chi nhánh **dùng MST công ty mẹ** ⇒ điền `branch_name` + `short_address` trên địa chỉ giao nhận của partner. Chi nhánh **có MST 13 số riêng** (tự kê khai) ⇒ là pháp nhân xuất HĐ riêng ⇒ `core_partner` con (`parent_partner_id`) + `core_partner_bill_to` (D5).
- **Thứ tự lấy địa chỉ HĐ cho đơn / bill**: (1) `short_address` của location của khách trên đơn (giao hàng với hàng nhập, lấy hàng với hàng xuất; nhiều điểm ⇒ điểm đầu tiên có giá trị), chỉ khi bill-to partner = chính khách → (2) địa chỉ header của bill-to partner. Đơn lưu snapshot (tên, MST, địa chỉ, `branch_name`); người dùng sửa được trước khi xuất HĐ.
- **Lý do để cùng địa chỉ giao nhận (dev 2026-12-10)**: 1 địa chỉ rút gọn / điểm phục vụ hoá đơn và (sau này) thông tin chuyến gửi khách — nhập 1 lần. Lựa chọn hiện đầy đủ hay rút gọn trên thông tin chuyến: **tạm chưa có cột** (dev 2026-12-10), thêm khi có yêu cầu thật; v1 thông tin chuyến hiện địa chỉ đầy đủ.
  EN: one short address per location serves the invoice and, later, customer trip info; the full-vs-short display option is deferred (no column in v1, trips show the full address).
- Đánh đổi (chấp nhận): nhiều kho của cùng 1 chi nhánh ⇒ nhập lại địa chỉ HĐ trên từng dòng; không có email HĐĐT / tên HĐ riêng theo chi nhánh (thêm cột sau nếu cần). Bỏ phương án bảng riêng `core_partner_invoice_address` (P8).
- Pháp lý: NĐ 123/2020 Đ10 k5 (sửa bởi NĐ 70/2025) cho viết tắt danh từ thông dụng (P, Q, TP, VN…) khi tên / địa chỉ người mua dài, nhưng vẫn phải đúng ĐKKD ⇒ TMS chỉ lưu & xuất, kế toán chịu trách nhiệm tính hợp lệ. Bảng viết tắt sau NĐ 70: `unverified`.
- Nghiên cứu: Odoo `res.partner` con type **Invoice Address**; forum Odoo khuyên chi nhánh xuất HĐ như pháp nhân riêng ⇒ company contact riêng; SAP BP nhiều địa chỉ theo **address usage** (BILL_TO). TMS chọn mức đơn giản hơn: gắn thẳng vào địa chỉ giao nhận.
EN: branch name and invoice address live directly on the partner's pickup/delivery address; branches with their own tax code stay child partners via bill-to; order resolution = location's invoice address (when the customer pays) → bill-to partner's header address.

### 3.4 `tms_fleet` — đội xe / fleet

Đội xe nhà (`INTERNAL`) + đội xe của thầu phụ (`EXTERNAL`) chung 1 bảng; đội xe nhà không phải partner.

| Cột | Ghi chú |
|---|---|
| `code` NOT NULL, `name` NOT NULL | UNIQUE (company_id, UPPER(code)) |
| `ownership` | `INTERNAL` / `EXTERNAL` |
| `subcontractor_partner_id` FK → core_partner | CHECK: EXTERNAL ⇒ NOT NULL, INTERNAL ⇒ NULL; partner phải có role SUBCONTRACTOR |
| `fleet_type` | `TRUCK` / `MOTORBIKE` |
| `region_code`, `coordinator_account_id`, `coordinator_name`, `sort_index`, `note`, `ref_legacy_id` | |

**Thay đổi so với rev 1**: bỏ cờ năng lực xe + `has_gps` — nhánh của nclam (`5e94cb2`, 2026-12-08) đã có `tms_fleet_vehicle`
(`vehicle_type`, `category`, kích thước, tải trọng), `tms_fleet_transporter` (tài xế) và GPS config. Năng lực đội xe suy ra từ xe.
Cần thêm `fleet_id` vào `tms_fleet_vehicle` — **phối hợp với nclam**.
EN: capability flags and GPS removed — the existing vehicle/driver/GPS tables cover them; vehicles get a `fleet_id` (coordinate with nclam).

> **Cập nhật 2026-12-14 (dev chốt, từ `tms-bill-trip`) — BỎ bảng `tms_fleet`.** Đội nhà chưa chia nhóm / chưa có điều phối viên riêng
> ⇒ mỗi partner đúng 1 đội ⇒ `tms_fleet` trùng partner. Thay bằng:
> - `tms_fleet_vehicle.owner_partner_id` và `tms_fleet_transporter.owner_partner_id` BIGINT NOT NULL → `core_partner` (role SUBCONTRACTOR;
>   đội nhà ⇒ partner tự thân §3.4.1). Thay cho `tms_fleet_vehicle.fleet_id` (changeset `20261211090000`).
> - Cột của `tms_fleet` còn giá trị chuyển lên `core_partner_subcontractor`: `region_code`, `coordinator_account_id`, `fleet_type`
>   (TRUCK / MOTORBIKE), `ref_legacy_id` của `VehicleFleet` (qua `core_partner_ext_ref` nếu cần nhiều mã). Bỏ `ownership` (suy từ `own_company`).
> - `tms_trip` chỉ có `subcontractor_partner_id` (không có `fleet_id`); mặc định = `owner_partner_id` của xe.
> - Sau này cần chia nhóm (vùng, đội cont / đội tải) ⇒ thêm bảng nhóm + `team_id` trên xe (migration cộng thêm).
> - Code đã có trên `ai/partner` phải sửa (~12 file: `TmsFleet`, `TmsFleetRepository`, `CoreFleetService`, `FleetRoleGuard`, `Vehicle.fleetId`,
>   `FleetSearchSql.groovy`, 5 IT, 2 changeset) — **chưa code**, chờ dev cho phép.
>
> EN: `tms_fleet` is dropped; vehicles and drivers point to their owner partner, fleet settings move to the subcontractor role, trips keep only
> the partner. Teams can be added later. Code on `ai/partner` not changed yet.

#### 3.4.1 Đội xe nhà = partner tự thân / Own fleet = self partner (quyết định dev 2026-12-14, từ `tms-bill-trip`)

**Thay đổi so với trên / Supersedes**: "đội xe nhà không phải partner" và CHECK `INTERNAL ⇒ subcontractor_partner_id IS NULL`.

- Mỗi công ty có **đúng 1 partner tự thân**: `core_partner.own_company BOOLEAN NOT NULL DEFAULT false`,
  partial unique index `(company_id) WHERE own_company`; tên = tên công ty; role SUBCONTRACTOR; tự tạo khi tạo công ty
  + migration backfill cho công ty đã có.
- *(đã thay bằng `owner_partner_id` — xem cập nhật ở trên)* `tms_fleet.subcontractor_partner_id` **luôn NOT NULL**. `INTERNAL` ⇒ partner tự thân của công ty; `EXTERNAL` ⇒ partner
  khác có role SUBCONTRACTOR. CHECK chỉ còn `subcontractor_partner_id IS NOT NULL`; ràng buộc khớp `ownership` ↔ `own_company`
  kiểm ở service (khác bảng nên CHECK không biểu diễn được).
- Partner tự thân: không xoá / không lưu trữ được, ẩn khỏi picker khách hàng / bill-to / người nhận hoá đơn, chỉ hiện ở picker thầu
  với nhãn "Đội nhà".
- Hệ quả cho `tms-bill-trip`: thầu dự kiến (`planned_subcontractor_partner_id`) và thầu của chuyến (`tms_trip.subcontractor_partner_id`)
  luôn là partner, kể cả đội nhà; chi phí trả cho partner tự thân = chi phí nội bộ, không tạo hoá đơn mua, không đẩy BFS One.
- Migrate legacy: `VehicleFleet` `INTERNAL_COMPANY` ⇒ `tms_fleet` INTERNAL trỏ partner tự thân.

Nghiên cứu / Research: SAP TM — đơn vị tổ chức là business partner, chủ resource mang role carrier, xe nhà ⇒ thanh toán nội bộ
([help.sap.com](https://help.sap.com/saphelp_tm93/helpdata/en/53/d66e42cf6f4da9a1e040c6e65eef85/content.htm),
[KBA 3480975](https://userapps.support.sap.com/sap/support/knowledge/en/3480975)); Odoo — mỗi công ty có `res.company.partner_id`
([source](https://sources.debian.org/src/odoo/18.0.0%2Bdfsg-2/addons/partner_autocomplete/models/res_company.py)); D365 — pháp nhân logistics nội bộ
khai như shipping carrier ([overview](https://learn.microsoft.com/uk-ua/dynamics365/supply-chain/transportation/transportation-management-overview)).
Oracle OTM: rate offering bắt buộc có service provider ⇒ xe nhà là 1 service provider (`unverified`).

EN: every company gets exactly one self partner (subcontractor role, hidden from customer pickers). Internal fleets point to it, so every
fleet, planned subcontractor and trip payee is a partner; payments to the self partner are internal costs. Same pattern as SAP TM, Odoo, D365.
**Chưa code / Not coded yet** — cần changeset trên `ai/partner` (chưa merge vào develop).

### 3.5 Đăng nhập portal / Portal login (P1, D10)

```
Keycloak user ─1:1─ core_account (user_type = PARTNER)
                       └─1-n─ core_partner_contact (portal_access = true) ─n-1─ core_partner
```
- Cấp login khi: partner có role CUSTOMER hoặc SUBCONTRACTOR với `portal_enabled = true` **và** contact `portal_access = true`.
- Role external (RBAC, `user_type = PARTNER`): `CUSTOMER_ADMIN`, `CUSTOMER_USER`, `SUBCONTRACTOR_ADMIN`, `SUBCONTRACTOR_USER`. Admin của partner mời thêm contact.
- Account `PARTNER` **không** được gán role nội bộ; 1 account không vừa INTERNAL vừa PARTNER (như Odoo).
- Phạm vi dữ liệu: mọi RPC portal lọc `partner_id IN (partner của các contact có portal_access gắn account)`; customer thấy bill/lô của mình, thầu phụ thấy chuyến được giao.
- **Công ty nào portal vào được (D15)**: login portal = role external gán qua RBAC `security_account_role(account, role, company, include_children)` — **không** bảng mới. Mặc định gán tại node sở hữu partner với `include_children = true` ⇒ vào được mọi công ty con nơi partner được dùng. Muốn giới hạn ⇒ gán tại từng công ty con cụ thể (`include_children = false`), như D365 bật "Vendor collaboration access allowed" theo từng pháp nhân. Dù vào công ty nào, dữ liệu luôn chỉ là bản ghi của chính partner đó (dòng dưới).
  EN: portal companies come from the RBAC assignment: default at the partner's owner node with children, or restricted to chosen subsidiaries as D365 does per legal entity; data is always limited to the partner's own records.
- Tắt `portal_enabled` / bỏ role / tắt `portal_access` ⇒ khoá account nếu không còn contact hợp lệ nào.
- Agent portal (như Magaya LiveTrack): ngoài v1.
- Đồng bộ `rbac.md` §9 G5: `user_type` `INTERNAL/DRIVER/CARRIER` → `INTERNAL/DRIVER/PARTNER`.

EN: logins hang on contacts; partner role + contact must both be enabled; external admin/user roles; partner accounts never get internal roles; portal data filtered to the user's partners; agent portal later.

### 3.6 Chi phí / Costs (D7 — change riêng, không thuộc partner master)

Dòng chi phí theo chuyến / bill FK `subcontractor_partner_id` hoặc `carrier_partner_id` (thay legacy `TMSBillCostItem.tmsPartnerId`)
→ đối chiếu hoá đơn NCC → (khi có tích hợp kế toán) xuất sang kế toán kèm mã đối tượng `accounting_code` → nhận lại số hoá đơn / trạng thái thanh toán. Partner master chỉ cần `partner_id` ổn định.
EN: costs are a separate change; partner master only provides a stable id; `accounting_code` comes with the accounting change.

### 3.7 Quy tắc nghiệp vụ / Business rules

1. Partner `ACTIVE` phải có ≥ 1 role. EN: an active partner holds at least one role.
2. `addRole/removeRole` cập nhật cờ `is_*` cùng transaction; remove role = xoá dòng role.
3. `removeRole(SUBCONTRACTOR)` khi còn `tms_fleet` ACTIVE ⇒ `PARTNER_HAS_ACTIVE_FLEET`.
4. `removeRole(CUSTOMER)` khi đang là bill-to của khách khác (ở bất kỳ công ty nào) ⇒ `PARTNER_IS_BILL_TO`. Bỏ CUSTOMER thành công ⇒ xoá mọi bill-to của chính partner đó (L1).
5. `code` tự sinh `P%06d` từ `core_partner_code_seq(company_id PK, next_value)` khoá dòng; `company_id` của bộ đếm = **công ty gốc của nhánh** (review M1) ⇒ P và X không cùng ra `P000001`.
5b. **Chống trùng khi tạo đồng thời (M1)**: trước khi kiểm tra trùng `tax_code` / `code` / SCAC / AWB prefix / mã hệ thống ngoài, lấy `pg_advisory_xact_lock(hashtext(root_company_id || ':' || field || ':' || value))` — khoá tự nhả khi transaction xong, chỉ chặn đúng giá trị đó. `DataIntegrityViolationException` còn lại ⇒ đổi sang mã lỗi nghiệp vụ.
5c. **Khoá partner được trỏ tới (M2)**: lưu bill-to / fleet EXTERNAL khoá partner đích `FOR SHARE` (`PESSIMISTIC_READ`) trước khi kiểm tra role; `removeRole` khoá `FOR UPDATE` ⇒ hai thao tác chạy lần lượt.
6. `tax_code` chuẩn hoá (trim, bỏ khoảng trắng); VN + COMPANY ⇒ 10 hoặc 10-3 chữ số.
7. Chỉ 1 contact `is_primary`; 1 location `is_default` mỗi usage; 1 bill-to `is_default` mỗi (khách, công ty) — D18.
9. `getById` trả nhãn qua join (review L3): `parentPartnerLabel`, `countryLabel`, `provinceLabel`, `wardLabel`. **Không** lưu tên vào `core_partner` (tên hành chính đổi — sắp xếp tỉnh 2025; SAP `ADRC` / Odoo `res.partner` cũng chỉ lưu mã / id). Chứng từ mới snapshot tên.
10. Picker hệ thống ngoài trong editor tìm theo **công ty sở hữu partner** (review L2), vì mã ngoài thuộc partner chứ không thuộc công ty đang đăng nhập.
8. Archive partner = `storage_state = ARCHIVED`.

## 4. Backend (module `core`, package `com.of1.tms.core.partner`)

| File | Vai trò |
|---|---|
| `entity/CorePartner.java` | header, không `@OneToMany` |
| `entity/CorePartnerCustomer`, `CorePartnerSubcontractor`, `CorePartnerCarrier`, `CorePartnerAgent` | role, `partner_id` UNIQUE |
| `entity/CorePartnerContact`, `CorePartnerLocation`, `CorePartnerOwner`, `CorePartnerBillTo` | con |
| `entity/PartnerRole.java` | enum `CUSTOMER/SUBCONTRACTOR/CARRIER/AGENT` (API only) |
| `repository/CorePartner*Repository.java` | `findByPartnerId`, `deleteByPartnerIdAndIdNotIn`, counter `FOR UPDATE` |
| `partner/CorePartnerService.java` | RPC dưới; search nhận **`SqlQueryParams`** (không còn `PartnerSearchRequest`) |
| `resources/sql/partner/PartnerSearchSql.groovy` | search name/short_name/code/tax_code + lọc cờ role |
| `entity/TmsFleet.java`, `repository/TmsFleetRepository.java`, `fleet/CoreFleetService.java` | đội xe |
| `db/changelog/changes/<ts>-core-partner-tables.yaml` | DDL + partial unique + CHECK |

| RPC `CorePartnerService` | Ghi chú |
|---|---|
| `search(SqlQueryParams)` | grid + picker (`roles`) |
| `getById(id)` | header + role + con |
| `getByTaxCode(taxCode)` | check trùng |
| `getByExternalCode(systemCode, externalCode)` | D16 — API nhận dữ liệu từ phần mềm đối tác |
| `save(model)` | header + con + role payload |
| `addRole` / `removeRole` | đồng bộ `is_*` |
| `getBillTos(customerId)` | picker bill-to khi tạo đơn |
| `grantPortalAccess(contactId)` / `revokePortalAccess(contactId)` | P1 — tạo/khoá `core_account` + Keycloak |
| `changeStorageState(ids, state)` | bulk |

## 5. Frontend (`webui/tms/src/partner/`, menu Danh mục › Đối tác)

| File | Vai trò |
|---|---|
| `PartnerList.tsx` + plugin | 1 grid, filter: Tất cả · Customer · Subcontractor · Carrier · Agent; cột code, short_name, name, tax_code, role badges |
| `PartnerEditor.tsx` | header + checkbox bật role → tab theo role; tab Liên hệ (nút cấp portal) / Địa chỉ / Bill-to / Phụ trách |
| `BBRefPartner.tsx` | autocomplete prop `roles` (đơn: `['CUSTOMER']`, chi phí: `['SUBCONTRACTOR','CARRIER']`) |
| menu | 4 shortcut mở `PartnerList` với filter preset |

Backend call qua `pageContext.createHttpBackendCall()` / `AppGridBackend` (theo change `page-context-backend`).

## 6. Task plan (TDD)

1. Branch `ai/partner` từ `ai/entity-base` (D11).
2. Liquibase: `core_partner`, 4 role, contact, location, owner, bill_to, code_seq, `tms_fleet` + `fleet_id` trên `tms_fleet_vehicle`.
3. RED `PartnerTaxCodeTest`; `CorePartnerServiceIT` (1 MST nhiều role, trùng MST/code, company isolation, bill-to, rules §3.7); `CoreFleetServiceIT`.
4. GREEN entities → repos → SQL → service.
5. Portal (P1, D10) — sau khi dev duyệt, phụ thuộc change `rbac`.
6. FE: RED vitest → GREEN list / editor / BBRefPartner / menu.
7. Review: `/code-review` + `./gradlew :core:test` + `pnpm test`.

### 6.1 Work breakdown — agents (rule "Task lớn", 2026-12-10)

Repo `/c/OF1/of1-tms-platform/of1-tms` (working tree chính đang dở `ai/rbac` ⇒ **không đụng**). Nhánh tích hợp `ai/partner` (từ `ai/entity-base`). Mỗi WP: nhánh `ai/partner-wp<n>`, worktree tạm trong scratchpad của session, gỡ sau khi merge. Worktree tích hợp đã gỡ 2026-12-11 (rule B + C); nhánh `ai/partner` chỉ còn trong git.
Package: `com.of1.tms.core.partner` (+ `.entity`, `.repository`), fleet ở `module/tms` `com.of1.tms.fleet.fleet`. FE `webui/tms/src/partner/`.

| WP | Đợt | Nội dung | File sở hữu | Task |
|---|---|---|---|---|
| WP0 Foundation | 1 | Liquibase (12 bảng + `tms_fleet` + `tms_fleet_vehicle.fleet_id` + mọi index), entity, repository, enum (`PartnerRole`, …), `CompanyLineage` (+IT), SPI `PartnerRoleGuard` (core, tms implement), hợp đồng `PartnerContracts.md` (RPC, DTO, mã lỗi) + stub service ném `NOT_IMPLEMENTED` | `db/changelog/changes/<ts>-core-partner-*.yaml`, `core/partner/entity/**`, `core/partner/repository/**`, `core/partner/CompanyLineage.java`, `core/partner/spi/**`, `tms/fleet/fleet/entity/**`, `tms/fleet/fleet/repository/**`, `Vehicle.java` (cột `fleetId`), `docs/partner-contracts.md` | 1.1, 2.x, 3.5, 3.6 |
| WP1 Partner core | 2 | `CorePartnerService`: search (`PartnerSearchSql.groovy`), getById, getByTaxCode, save header + roles + contacts/locations/owners, addRole/removeRole (gọi `PartnerRoleGuard`), changeStorageState; validator MST / SCAC / AWB; lineage visibility + uniqueness | `core/partner/CorePartnerService.java`, `core/partner/PartnerSaveRequest*.java`, `core/partner/validate/**`, `resources/sql/partner/**`, test tương ứng | 3.1, 3.2, 3.2b, 3.7, 3.8 (trừ phần WP2) |
| WP2 Bill-to · HĐ · mã ngoài | 2 | `PartnerBillToLogic` (getBillTos, rule `PARTNER_BILL_TO_NOT_CUSTOMER`, `PARTNER_IS_BILL_TO` qua `PartnerRoleGuard` impl trong core), `InvoiceAddressResolver`, `CoreExternalSystemService`, `PartnerExternalCodeLogic` (getByExternalCode) | `core/partner/billto/**`, `core/partner/invoice/**`, `core/partner/external/**`, test tương ứng | 3.2c, 3.3, 3.3b, 3.8b |
| WP3 Fleet | 2 | `CoreFleetService` (tms), impl `PartnerRoleGuard` (`PARTNER_HAS_ACTIVE_FLEET`), vehicle ↔ fleet | `module/tms/.../fleet/fleet/**` (trừ entity/repo của WP0) | 3.4, 3.9 |
| WP4 Frontend | 2 | `partnerBackend.ts`, `PartnerListPlugin`, `PartnerList`, `PartnerEditor` (tab role, contact, location + `branch_name`/`short_address`, bill-to, mã ngoài, owner), `BBRefPartner`, danh mục hệ thống ngoài, menu — code theo `docs/partner-contracts.md` | `webui/tms/src/partner/**`, dòng menu | 5.x |
| WP5 Tích hợp + review | 3 | merge WP1–4 vào `ai/partner`, wiring `CorePartnerService` → logic WP2, chạy `:core:test :tms:test` + `pnpm test`, `/code-review`, sửa CRITICAL/HIGH | — | 6.1 |
| (WP6 Portal) | sau `rbac` | nhóm task 4 | — | 4.x |

**Ước lượng: 6 agent** (WP0 → 4 song song → 1 review), 3 đợt. Rủi ro: ITs dùng chung Postgres local `of1_tms` (Liquibase áp bảng partner vào DB dev; test rollback) ⇒ chỉ WP0 tạo migration; WP1 ↔ WP2 gặp nhau ở `CorePartnerService` ⇒ WP1 chỉ gọi interface do WP0 định nghĩa, WP5 nối dây. Docker không chạy ⇒ không dùng Testcontainers.
EN: 6 agents in 3 waves: foundation, four parallel packages (partner core, bill-to/invoice/external codes, fleet, frontend), then integration + independent review.

### 6.2 Vòng sửa sau review + D18 (dev 2026-12-11)

| WP | Đợt | Nội dung | File sở hữu | Task |
|---|---|---|---|---|
| WP7 Backend | 1 | changeset mới `20261211100000-partner-bill-to-company.sql` (index D18); D18 trong `PartnerBillToLogic` + `InvoiceAddressResolver`; M1 (advisory lock + bộ đếm theo công ty gốc + map lỗi DB); M2 (`FOR SHARE` partner đích ở bill-to + `CoreFleetService`); L1; L3 (nhãn trong `getById`); cập nhật `docs/partner-contracts.md` | `module/core/**/partner/**`, `module/core/src/main/resources/db/changelog/**` (chỉ thêm file + dòng master), `module/tms/**/fleet/fleet/**`, `docs/partner-contracts.md` | 7.1–7.7 |
| WP8 Frontend | 1 | tab Bill-to: liên kết `inherited` chỉ đọc + nhãn công ty; picker hệ thống ngoài theo công ty sở hữu partner (L2); dùng nhãn từ `getById` (L3) | `webui/tms/src/partner/**` | 7.8–7.9 |
| Review | 2 | merge WP7 → WP8 vào `ai/partner`, chạy toàn bộ test, review độc lập, sửa CRITICAL/HIGH | — | 7.10 |

**3 agent**, 2 đợt. Hợp đồng chung (WP8 code theo, không chờ WP7): `PartnerBillToItem` thêm `companyId: number`, `inherited: boolean`; `getById` thêm `parentPartnerLabel`, `countryLabel`, `provinceLabel`, `wardLabel` (string | null). Worktree tạm trong scratchpad, gỡ sau khi merge (rule B + C).
EN: 3 agents in 2 waves: backend and frontend in parallel against a shared DTO contract, then merge + independent review.

### 6.3 Vòng "theo rule" + rev 2.1 (dev 2026-12-15) / Rules round + rev 2.1

Lý do: `ai/partner` viết trước `rules/backend.md` / `frontend.md`; merge develop vào thì app không khởi động (19 `@RpcMethod` thiếu `app` + `op`, sai chữ ký). Gộp luôn rev 2.1 (§3.4, §3.4.1).
EN: the branch predates the rules and would not start after merging develop; rev 2.1 is folded into the same round.

| WP | Đợt | Nội dung | File sở hữu |
|---|---|---|---|
| WP0 (AI) | 0 | merge develop (xung đột `Init.tsx`); changeset `20261215160000-partner-self-and-vehicle-owner.sql` (`own_company` + backfill partner tự thân `SELF-<mã công ty>`, cột đội lên `core_partner_subcontractor`, `owner_partner_id` NOT NULL cho xe / tài xế, bỏ `fleet_id` + `tms_fleet`); entity; `CoreApps.PARTNER` (`core.partner`, 840) + `EXTERNAL_SYSTEM` (`core.external_system`, 850), `APPS` FE; mã lỗi `PARTNER_SELF_READONLY`, `PARTNER_HAS_VEHICLES`, `VEHICLE_OWNER_NOT_SUBCONTRACTOR` (bỏ `FLEET_*`, `PARTNER_HAS_ACTIVE_FLEET`); xoá `CoreFleetService` / `TmsFleet` / `FleetRoleGuard` | changelog, entity, catalog |
| WP-A BE core | 1 | partner + external system theo rule BE (app/op, `ClientContext, ICompany`, bỏ ThreadLocal, SQL `CompanyLineage` sang Groovy); partner tự thân: tạo cùng công ty, `PARTNER_SELF_READONLY` (archive / bỏ SUBCONTRACTOR / đổi mã / thêm role khác), ẩn khỏi picker khách / bill-to / carrier, đứng đầu list thầu; field đội trên role thầu | `module/core/**/partner/**`, `sql/partner`, `sql/external`, `CoreCompanyService` |
| WP-B BE tms | 1 | xe / tài xế: `ownerPartnerId` (null ⇒ partner tự thân; phải là SUBCONTRACTOR thấy được ⇒ `VEHICLE_OWNER_NOT_SUBCONTRACTOR`); search trả `ownerPartnerName`, `ownerIsSelf`, lọc `ownerPartnerId`; `VehicleOwnerRoleGuard` ⇒ `PARTNER_HAS_VEHICLES` | `module/tms/**/fleet/**`, `sql/fleet` |
| WP-C FE | 1 | partner theo 13 rule FE (BB*, `withNotify`, `app: APPS.PARTNER`…); `errorMessages.ts` cho mọi mã partner; badge "Đội nhà", khoá mã / role / archive; tab thầu: khu vực, điều phối viên, loại đội; cột + BBRef "Chủ xe / Thầu" ở xe / tài xế | `webui/tms/src/partner/**`, `fleet/**`, `errorMessages.ts` |
| Review | 2 | merge A → B → C vào `ai/partner-rules`, toàn bộ test core + tms + vitest + tsc, review độc lập, sửa CRITICAL / HIGH, push `origin/ai/partner` | — |

Nhánh làm việc `ai/partner-rules` (vì `ai/partner` đang checkout ở worktree cũ của session partner); kết quả push lên `origin/ai/partner`.

## 7. Assumptions / Open questions

- Partner dùng chung theo cây công ty (D15); `core_location` global ⇒ địa chỉ kho KH có thể hiện ở tenant khác — chấp nhận v1.
- Không migrate legacy ở v1 (chừa `ref_legacy_id`, `source = LEGACY`).
- Ngoài v1: hub membership, webhook, payer ≠ bill-to, agent portal, shipment-level agent, module chi phí, DEM/DET + cược theo container (D14), job tracking rule / tracking app (D12), tích hợp BFS One / kế toán.
- Cột Agent giữ tạm (P3) đến khi nghiệp vụ xác nhận.
- Open: P3 (cột agent) ở §0.
