# Research — Department (phòng ban) cho Company · of1-tmsv2

> TODO: `brainstorms/of1-tmsv2/company.md` — "Thêm Department quản lý phòng ban cho company. Nghiên cứu các hệ thống xem thông tin department gồm những gì" (dev 2026-12-08).
> Status: **research done → chờ dev chốt các câu hỏi §6 trước khi lên spec** (`openspec/changes/company-department/`).
> Depends on: `openspec/changes/company-hierarchy/` (cây `ORGANIZATION → COMPANY → BRANCH`, `parent_path`).

## 1. Hiện trạng / Current state

| Nơi | Có gì |
|---|---|
| **of1-tmsv2** (`of1-tms-platform/of1-tms`) | Chưa có department. Có `core_company` (cây 3 tầng), `core_account` (user Keycloak, id `String`), `core_account_company` (account ↔ company, `status`, `joined_at`). Không có bảng Employee. |
| **of1-platform cũ** (read-only) `module/hrm/service/.../employee/entity/` | `HRDepartment` (`of1_hrm_department`): `company_id`, `parent_id`, `parent_id_path`, `name` (unique theo company), `label`, `localized_label`, `normalized_label`, `description`, `type`. `HRDepartmentMembership` (`of1_hrm_department_employee_rel`): `department_id`, `employee_id`, `role` = `Manager / Leader / Employee`, unique (department, employee). Dùng trong KPI, workflow `TaskRequest`. |

Nhận xét platform cũ: có cây + membership có vai trò, nhưng **không có** mã ngắn ổn định, trạng thái active, trưởng phòng riêng, liên hệ, phòng ban chính của nhân viên.
EN: the old platform has a tree and role-based membership, but no stable code, status, explicit head, contact, or primary department.

## 2. Các hệ thống lớn / Major systems

| Hệ thống | Đối tượng | Trường chính | Cây | Gắn với pháp nhân | Người & trưởng |
|---|---|---|---|---|---|
| **Odoo** `hr.department` | Department | `name`, `complete_name` (Cha / Con), `active`, `color`, `note` | `parent_id` + `parent_path` | `company_id` (1 công ty) | `manager_id` (1 nhân viên); nhân viên có **1** `department_id` |
| **ERPNext** `Department` | Department | `department_name`, `disabled`, `is_group` | `parent_department` (nested set) | `company` (bắt buộc); tên tự thêm hậu tố viết tắt công ty | Approver theo loại: nghỉ phép / chi phí / ca; `payroll_cost_center` |
| **SAP SuccessFactors** `FODepartment` | Department | `externalCode`, `name` (đa ngữ), `description`, `status`, **`startDate` (effective-dated)** | `parent` | gắn Legal Entity / Business Unit / Division | `headOfUnit`; `costCenter` |
| **SAP S/4 HCM** | Org Unit (O) | mã 8 số, tên ngắn/dài, hiệu lực từ–đến | quan hệ O–O | Company code qua cost center | Position "chief" (S) → người giữ vị trí |
| **Oracle Fusion HCM** | Organization, classification = *Department* | name, code, **location**, effective dates, status | Department Tree (cây riêng, có version) | Company/Legal Employer, reference data set | `manager`; cost center (GL) |
| **Workday** | Supervisory Organization | name, code, location, availability date, type (Team/Department…) | cây supervisory | Company riêng (không cha–con với org) | **bắt buộc 1 manager**; mỗi worker thuộc **1** supervisory org; Cost Center là org riêng |
| **Dynamics 365 F&O** | Operating unit, type = *Department* | `OMOperatingUnitNumber`, name, search name, address & contact | Organization hierarchy theo mục đích (reporting, approval…) | Legal entity qua hierarchy | `Manager` (worker); liên kết financial dimension |
| **MISA AMIS / Base.vn** (VN) | Cơ cấu tổ chức | mã đơn vị, tên, cấp tổ chức (Công ty / Chi nhánh / Phòng / Tổ), địa chỉ, ĐT, email, ngừng theo dõi | đơn vị cấp trên | công ty / chi nhánh là cấp trên của phòng | trưởng đơn vị; nhân viên có 1 đơn vị chính |
| **Microsoft Entra / Google Workspace** | thuộc tính user | `department` (chuỗi), `costCenter` | không (chỉ chuỗi) | — | `manager` trên user |

## 3. Tổng hợp trường / Field synthesis

| Nhóm | Trường | Mức độ phổ biến | Đề xuất cho tmsv2 |
|---|---|---|---|
| **Định danh** | `code` (mã ngắn ổn định), `name` | 7/8 có code | ✅ `code` unique trong 1 company + `name` |
| | tên đầy đủ theo cây (`Vận hành / Điều xe`) | Odoo, ERPNext | ✅ tính khi hiển thị (không lưu) |
| **Cây** | `parent_id` + path | 8/8 | ✅ `parent_id` + `parent_path` (giống `core_company`) |
| **Thuộc** | company / legal entity | 8/8 | ✅ `company_id` → `core_company` |
| **Trạng thái** | active / status | 8/8 | ✅ `status` ACTIVE / INACTIVE |
| **Trưởng phòng** | manager / head of unit | 8/8 (Workday bắt buộc) | ✅ `manager_account_id` (tùy chọn) |
| **Thành viên** | nhân viên ↔ phòng ban | 8/8; phần lớn **1 phòng chính / người** | ✅ bảng membership + cờ `is_primary` |
| **Liên hệ** | phone, email (hộp thư chung `ops@…`) | D365, MISA | ✅ `phone`, `email` (cùng validate với company) |
| **Mô tả** | description / note | 6/8 | ✅ `description` |
| **Địa điểm** | location / address | Oracle, Workday, D365, MISA | ⏸ bỏ — phòng ban ngồi tại địa chỉ của company/branch |
| **Kế toán** | cost center / financial dimension | SAP, Oracle, Workday, ERPNext, D365 | ⏸ phase sau (khi có công nợ/chi phí) |
| **Hiệu lực** | effective dates, lịch sử thay đổi | SAP, Oracle, Workday | ⏸ bỏ — quá nặng cho TMS |
| **Phê duyệt** | approver theo loại việc | ERPNext, D365 | ⏸ phase sau (workflow) |
| **Phân loại** | type / cấp (Phòng / Tổ / Nhóm) | Workday, MISA, platform cũ (`type`) | ❓ hỏi dev (Q4) |
| **Khác** | color, headcount, sort order | Odoo (color) | ⏸ bỏ |

## 4. Mẫu chung rút ra / Common patterns

1. **Department ≠ Company.** Mọi hệ thống tách phòng ban khỏi pháp nhân: company có MST, hóa đơn; phòng ban chỉ là đơn vị nội bộ. → Không thêm `type = DEPARTMENT` vào `core_company`, dùng bảng riêng.
   EN: departments are internal units, never legal entities → separate table, not a 4th company type.
2. **Phòng ban thuộc đúng 1 company node**, cây con không vượt company. → `parent` phải cùng `company_id`.
   EN: one owning company; sub-departments stay inside it.
3. **1 trưởng phòng** (người, không phải chức danh) là chuẩn cho hệ thống không có Position. → `manager_account_id`.
   EN: one head per department.
4. **Mỗi người 1 phòng chính**, có thể kiêm nhiệm thêm (Oracle/SAP qua assignment, platform cũ qua membership). → membership nhiều-nhiều + `is_primary`.
   EN: one primary department per person, extra memberships allowed.
5. **Mã ổn định** để import/tích hợp; tên có thể đổi. → `code` không đổi khi đổi tên.
   EN: stable code for integrations.

## 5. Đề xuất mô hình / Proposed model (draft, chờ §6)

```
core_department
  id                  VARCHAR PK
  company_id          VARCHAR NOT NULL  FK core_company(id)   -- COMPANY hoặc BRANCH (Q1)
  code                VARCHAR(20) NOT NULL  ^[A-Z0-9_]{1,20}$  -- unique (company_id, code)
  name                VARCHAR(255) NOT NULL
  -- (bỏ parent_id / parent_path: không có phòng ban con — Q2 dev 2026-12-09; cấp dưới là security_group)
  manager_account_id  VARCHAR NULL  FK core_account(id)        -- phải là thành viên của company
  phone, email        VARCHAR NULL
  description         TEXT NULL
  status              VARCHAR NOT NULL DEFAULT 'ACTIVE'        -- ACTIVE / INACTIVE
  created_at, updated_at, created_by, updated_by

core_department_member
  department_id       VARCHAR FK core_department(id)
  account_id          VARCHAR FK core_account(id)
  is_primary          BOOLEAN NOT NULL DEFAULT false
  joined_at           TIMESTAMPTZ
  PK (department_id, account_id)
  -- mỗi account tối đa 1 phòng chính trong 1 company (partial unique index qua company_id lưu kèm)
```

Quy tắc dự kiến / Draft rules:
- Account chỉ vào được phòng ban của company mà account đã có trong `core_account_company`.
- ~~Không ngừng phòng ban còn phòng con ACTIVE~~ — không áp dụng (không có phòng con, Q2).
- Không xóa cứng; ngừng = INACTIVE. Ngừng công ty → phòng ban không tự ngừng (chỉ ẩn khi lọc).

UI dự kiến (theo rule `rules/frontend.md` §1 popup → breadcrumb):
- Editor **Công ty** và **Chi nhánh** thêm tab/khối **Phòng ban**: danh sách phẳng phòng ban + nút `+ Phòng ban` (chỉ khi company đã có id).
- Click phòng ban → **breadcrumb** `Công ty BEE-HPH › Phòng Vận hành` (không popup chồng); trong đó: thông tin + danh sách thành viên (thêm / bỏ / đặt phòng chính / chọn trưởng phòng).

## 6. Câu hỏi cho dev / Questions for the dev

| # | Câu hỏi | Đề xuất |
|---|---|---|
| Q1 | Phòng ban được tạo ở node nào: chỉ **BRANCH**, **COMPANY + BRANCH**, hay cả **ORGANIZATION** (phòng ban dùng chung cấp tập đoàn)? | COMPANY + BRANCH (công ty không có chi nhánh vẫn có phòng ban) — ✅ **dev 2026-12-09**: Department thuộc 1 node `core_company` (chi nhánh và công ty đều là company) |
| Q2 | Có cần phòng ban **con** (Phòng Vận hành → Tổ Điều xe) không? | ~~Có, tối đa 3 cấp~~ — ✅ **dev 2026-12-09: Không**, dưới phòng ban là group |
| Q3 | "Thành viên" là **account đăng nhập** (`core_account`) hay cần bảng **nhân viên** riêng (tài xế không có tài khoản)? | Account — tài xế để module Fleet |
| Q4 | Có cần **loại** phòng ban (Vận hành / Kinh doanh / Kế toán / CSKH…) để TMS lọc theo nghiệp vụ không? | Có, danh mục cố định trong code (enum), tùy chọn |
| Q5 | Vai trò trong phòng ban: chỉ **trưởng phòng** (1 người) hay giữ 3 vai `Manager / Leader / Employee` như platform cũ? | 1 trưởng phòng + thành viên thường |
| Q6 | Phòng ban có ảnh hưởng **quyền xem dữ liệu** (nhân viên chỉ thấy đơn của phòng mình) không, hay phase sau cùng data-scope của `rbac`? | Phase sau (ghi out of scope) |

## 7. Ngoài phạm vi / Out of scope

Cost center / kế toán, effective dating + lịch sử, quy trình phê duyệt, chức danh/vị trí (Position), headcount/biên chế, data-scope theo phòng ban, đồng bộ Keycloak group.
EN: cost centers, effective dating, approvals, positions, headcount, department data scope, Keycloak group sync.
