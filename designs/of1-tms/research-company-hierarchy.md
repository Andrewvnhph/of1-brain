# Research — Mô hình tổ chức Company (Organization → Company → Branch) trong các phần mềm lớn

> TODO: `brainstorms/of1-tms/mchien.md` — `[overview]` phân tích sơ tổ chức các phần mềm (pm) lớn có theo mô hình
> `Organization (root) → Company (child) → Branch` không.
> Loại: **research only** (không code). Ngày: 2026-12-04.
> Nguồn: tài liệu công khai của từng vendor (kiến thức tổng hợp, chưa đối chiếu bản mới nhất từng sản phẩm).

## 0. Mô hình dev đề xuất / Proposed model

```
Company(root)   id=1  parentCompanyId=null  type=ORGANIZATION
  Company       id=2  parentCompanyId=1     type=COMPANY
    Company     id=3  parentCompanyId=2     type=BRANCH
```

= **1 bảng tự tham chiếu (self-referencing tree) + cột `type`**.
EN: = **one self-referencing table + a `type` discriminator**.

### Hiện trạng OF1 / Current state in OF1

`of1-platform/module/company/api/.../entity/Company.java` (read-only) đã có:
`parent_id`, `parent_label`, `parent_path_id` (materialized path `1/2/3`), `registration_code`, `tax_code`, `admin_account_id`.
→ **Đã là cây tự tham chiếu, chỉ thiếu `type`.** Mô hình đề xuất là bước mở rộng nhỏ, không phải thiết kế lại.
EN: The platform `Company` is already a self-referencing tree with a materialized path; the proposal only adds a `type`.

`of1-tmsv2` (`of1-tms-platform/of1-tms`) hiện chưa có entity Company/Organization riêng.
EN: `of1-tmsv2` has no Company/Organization entity yet.

---

## 1. Các phần mềm lớn tổ chức thế nào / How the big systems do it

| Hệ thống | Cấu trúc | Kiểu | Giống mô hình đề xuất? |
|---|---|---|---|
| **SAP S/4HANA** | `Client` → `Company` (consolidation) → `Company Code` (pháp nhân, sổ sách) → `Plant` / `Sales Org` / `Purchasing Org` / `Profit Center` | **Nhiều bảng, mỗi cấp 1 loại cố định**, gán n-n (1 Plant thuộc 1 Company Code; Sales Org ↔ Plant n-n) | ❌ Khác — level cố định, không cây tự do |
| **Oracle Fusion / EBS** | `Enterprise` → `Legal Entity` → `Ledger` / `Business Unit` → `Inventory Org` | Tách **pháp lý** (Legal Entity) và **vận hành** (Business Unit); level cố định | ❌ Khác — nhưng cùng ý "root → pháp nhân → đơn vị" |
| **Oracle NetSuite OneWorld** | `Subsidiary` tree (parent subsidiary, sâu tùy ý, có root "Parent Company") + segment `Department` / `Class` / `Location` (Location cũng phân cấp) | **Cây tự tham chiếu** cho pháp nhân; Branch thường mô hình bằng **Location** chứ không phải Subsidiary | ⚠️ Gần — cây Subsidiary giống; Branch tách ra chiều khác |
| **Microsoft Dynamics 365 F&O** | `Legal entity` (DataAreaId) + `Operating unit` (Business unit, Department, Cost center, Value stream) + **nhiều Organization hierarchy theo mục đích** (reporting, procurement, security…) | Party model; node có **type**; 1 node nằm trong nhiều hierarchy | ⚠️ Gần về ý (node có type) nhưng nhiều cây song song |
| **Dynamics 365 CE (CRM)** | `Business Unit` tree, có root BU = organization | Cây tự tham chiếu, không type | ✅ Giống (không có type) |
| **Odoo 17+** | `res.company` với `parent_id`, `parent_path`, `root_id`; **Branch = child company** (dùng chung fiscal/chart of accounts với root, có VAT riêng nếu cần) | **1 bảng tự tham chiếu**; branch suy ra từ việc có parent | ✅ **Giống nhất** (chỉ khác: Odoo không có cột `type`) |
| **Workday** | `Company` (pháp nhân) + `Company Hierarchy` (gom nhóm) + `Supervisory Org` / `Cost Center` / `Region` | Nhiều loại organization có type, mỗi loại 1 hierarchy | ⚠️ Gần — có type, nhưng nhiều cây |
| **Salesforce** | 1 Org = 1 tenant; nội bộ dùng `Role hierarchy`; `Account.ParentId` cho cây khách hàng | Không có cây company nội bộ | ❌ Không áp dụng |
| **Keycloak 26 Organizations** (OF1 đang dùng) | Organization **phẳng** (không lồng nhau); phân cấp phải làm bằng Group | Flat | ❌ — Keycloak không gánh được cây, cây phải nằm ở DB OF1 |

### Nhận xét / Observations

1. **Hai trường phái / Two schools**
   - **Typed levels (SAP, Oracle EBS/Fusion)**: mỗi cấp là 1 entity riêng, ngữ nghĩa cứng (Company Code ≠ Plant). Mạnh cho kế toán/hợp nhất, nhưng cứng, khó cho SME.
     EN: each level is its own entity with fixed semantics — strong for accounting/consolidation, rigid for SMEs.
   - **Self-referencing tree (Odoo, NetSuite Subsidiary, D365 CE BU)**: 1 bảng, sâu tùy ý. Linh hoạt, đơn giản — **chính là mô hình dev đề xuất**.
     EN: one table, arbitrary depth, flexible — **this is the proposed model**.
2. **Điểm chung của mọi hệ lớn**: tách rõ **pháp nhân (legal entity — có MST, sổ sách, hóa đơn)** khỏi **đơn vị vận hành (branch/BU/department/location)**. Trong mô hình 1 bảng, sự phân biệt này phải nằm ở `type` + rule.
   EN: every major system separates **legal entity** (tax code, books, invoices) from **operational unit**; in a single-table model this distinction must live in `type` + validation rules.
3. **Hệ lớn hỗ trợ nhiều cây song song** (D365, Workday: cây pháp lý ≠ cây quản lý ≠ cây báo cáo). OF1 hiện chưa cần — 1 cây là đủ cho phase đầu.
   EN: large systems support multiple parallel hierarchies; OF1 does not need that yet — one tree is enough for now.

---

## 2. Đánh giá mô hình đề xuất / Assessment

**Kết luận: Hợp lý, cùng trường phái với Odoo / NetSuite.** Không cần chuyển sang kiểu SAP (nhiều bảng) vì OF1 không làm kế toán hợp nhất.
EN: **Sound — same school as Odoo / NetSuite.** No need for SAP-style typed tables since OF1 does not do consolidated accounting.

### Cần bổ sung để chắc chắn / Gaps to close

| # | Vấn đề | Đề xuất |
|---|---|---|
| G1 | `type` chưa có ở `Company` platform | Thêm `type` enum `ORGANIZATION / COMPANY / BRANCH` (VARCHAR, không dùng ordinal). Record cũ default `COMPANY`. |
| G2 | Ràng buộc cha-con | Matrix hợp lệ: `ORGANIZATION` → parent `null`; `COMPANY` → parent `ORGANIZATION` hoặc `COMPANY` (công ty con của công ty con); `BRANCH` → parent `COMPANY` (không cho Branch dưới Branch, không cho Branch trực tiếp dưới Organization). Validate ở Logic, không chỉ FE. |
| G3 | Truy vấn "mọi company thuộc tổ chức X" | Đã có `parent_path_id` (materialized path) → `LIKE '1/%'`. Thêm `root_id` (organization id) denormalized để filter tenant nhanh + index. |
| G4 | Pháp lý VN: chi nhánh | Chi nhánh có **MST đơn vị phụ thuộc** = MST công ty mẹ + `-xxx` (13 số). Chi nhánh **hạch toán độc lập** có thể xuất hóa đơn riêng. → Branch giữ `tax_code` riêng; thêm cờ `independent_accounting` nếu nghiệp vụ hóa đơn cần. |
| G5 | Organization có phải pháp nhân? | Có 2 case: (a) tập đoàn/holding thật (có MST) hoặc (b) chỉ là nhóm logic (tenant). Cho phép `tax_code` null với `ORGANIZATION`. |
| G6 | Phạm vi dữ liệu (data visibility) | `CompanyEntity` hiện scope theo `company_id`. Cần quy tắc: user ở Company thấy data Branch con? (Odoo: user chọn tập company được phép; NetSuite: subsidiary restriction). Gợi ý: quyền theo node + tùy chọn "include descendants" — dùng `parent_path_id`. `ShareableCompanyEntity` / `ShareableScope` hiện có thể tái dùng. |
| G7 | Keycloak Organization phẳng | Map: 1 Keycloak Organization ↔ 1 node `ORGANIZATION` (root). Company/Branch nằm trong DB OF1 (hoặc Keycloak Group nếu cần claim). Không ép cây vào Keycloak. |
| G8 | Đổi cha (re-parent) | Cập nhật `parent_path_id` cho cả subtree (Company.java đã tính path khi set parent, nhưng cần update cascade cho con cháu). Chặn vòng lặp (cha không được là con cháu của chính nó). |
| G9 | Hard-code `id=1` | Không dựa vào id cố định; xác định root bằng `type=ORGANIZATION AND parent_id IS NULL`. |

### Phương án thay thế (không khuyến nghị lúc này) / Alternative (not recommended now)

Tách 3 bảng `organization` / `company` / `branch` (kiểu SAP/Oracle): FK rõ ràng, constraint ở DB, nhưng mọi `CompanyEntity` hiện trỏ 1 `company_id` → phải refactor lớn toàn platform. **Không đáng** với nhu cầu hiện tại.
EN: three separate tables give DB-level constraints but would force a platform-wide refactor of every `CompanyEntity.company_id` — not worth it now.

---

## 3. Khuyến nghị / Recommendation

1. Giữ **1 bảng `company` tự tham chiếu** + thêm `type` (G1) + matrix cha-con (G2) + `root_id` (G3).
2. Branch là **company con có `type=BRANCH`**, vẫn là 1 `company_id` hợp lệ cho `CompanyEntity` → data TMS gắn được ở cấp chi nhánh mà không đổi schema các bảng nghiệp vụ.
3. Quy tắc visibility theo cây (G6) là phần khó nhất — nên tách thành TODO riêng khi triển khai.
4. Thay đổi nằm ở **`of1-platform` (READ-ONLY với AI)** → nếu triển khai, dev mở PR riêng ở platform; hoặc làm trong `of1-tmsv2` nếu tmsv2 tự quản lý company.

EN:
1. Keep a single self-referencing `company` table + add `type`, parent/child matrix, `root_id`.
2. A Branch is a child company with `type=BRANCH` and remains a valid `company_id`, so TMS data can attach at branch level without touching business tables.
3. Tree-based data visibility is the hard part — split into its own TODO.
4. The change belongs to `of1-platform` (read-only for AI) → dev-owned PR there, or implement in `of1-tmsv2` if it will own its company model.

## Open questions (cho dev)

- Q1: Áp dụng cho `of1-platform` (dùng chung) hay `of1-tmsv2` (tự quản lý company)?
- Q2: User ở cấp Company có tự động thấy dữ liệu của Branch con không? Ngược lại?
- Q3: Có cần Company con nhiều tầng (Company dưới Company) hay chỉ đúng 3 tầng?
