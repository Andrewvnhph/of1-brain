## TODO (dev)
- [ ] Dựng cây Company `ORGANIZATION → COMPANY → BRANCH` trên `core_company` (BE + FE Cài đặt › Công ty) theo spec `openspec/changes/company-hierarchy/`
    - [ ] DB — changeset `core_company`: `local_code`, `type`, `parent_id`, `root_id`, `parent_path`, `full_name`, `tax_code`, địa chỉ (`address`, `country_id`, `province_id`, `ward_id`), liên hệ (`phone`, `email`, `website`); nới `code` VARCHAR(255); backfill company cũ thành `COMPANY` độc lập
    - [ ] BE — `CoreCompanyService` (`getById`, `search`, `getTree`, `save`, `move`, `changeStatus`): ma trận cha–con 3 tầng, `type` không đổi sau khi tạo, code `<code cha>-<local_code>`, MST VN + MST chi nhánh, email + geo hợp lệ, chặn ngừng node còn con active
    - [ ] FE — màn danh sách cây (chỉ + Tổ chức / + Công ty) + 3 editor:
        - Tổ chức: cây công ty con + chi nhánh; + Công ty; + Chi nhánh chỉ khi đã chọn 1 công ty con đã có id
        - Công ty: danh sách chi nhánh; chỉ + Chi nhánh (sau khi công ty đã lưu)
        - Chi nhánh: chỉ sửa thông tin
    - [ ] Review — `./gradlew :core:test` + `pnpm test` + `/code-review`; chạy thử luồng BEE → HPH → HN; kiểm tra login partner/internal vẫn chạy sau migrate
- [ ] Thêm Department quản lý phòng ban cho company. Nghiên cứu các hệ thống xem thông tin department gồm những gì

## Summary (AI)
<!-- AI điền ngay dưới TODO sau khi chạy pipeline. Dev không sửa tay. -->

| TODO | design | openspecs | code | review | status |
|---|---|---|---|---|---|
| Cây Company `ORGANIZATION → COMPANY → BRANCH` (BE + FE) | `../../designs/of1-tms/research-company-hierarchy.md` ✓ (research) + `openspec/changes/company-hierarchy/design.md` ✓ | `openspec/changes/company-hierarchy/` ✓ (proposal / spec 16 requirements / design / tasks) | of1-tmsv2 worktree `of1-tms-platform/of1-tms-company`, branch `ai/company-hierarchy` (chưa commit): changeset `20261207100000-core-company-hierarchy.yaml`; `core/company/` (`CoreCompanyService`, `CompanyHierarchyRules`, `CompanyTaxCode`, `CompanyContact`, DTOs), `CoreCompany` + repo, `sql/company/CompanySearchSql.groovy`; FE `webui/tms/src/settings/company/` (`CompanyPage`, `CompanyEditor`, `CompanyTreeList`, `CompanyListPlugin`, `companyTree`, `companyForm`, `companyEditorRules`) + `Init.tsx` | full core 172 tests: chỉ 3 fail có sẵn (geo/location) · vitest 44/44 · tsc 0 lỗi mới (30 có sẵn) · host build ✓ · `/code-review`: 5 important + 3 nit → sửa 4 important + 2 nit (lock hàng khi ghi cây, MST chi nhánh khi move/đổi MST công ty, toggle status giữ form, cây không bị cắt 1000 dòng, geo country, limit ≤ 0); 1 important chờ dev (resolver bỏ qua `status`) · **chưa chạy UI thật, chưa test backfill với dữ liệu cũ** | in-progress (tasks 19/22) |
| Department (phòng ban) cho company — research | `../../designs/of1-tmsv2/research-department.md` ✓ (platform cũ + 8 hệ thống, mô hình nháp, 6 câu hỏi) | ⏸ tạm dừng — dev chuyển sang phân tích lại Account (`rbac.md`); Department sẽ chốt cùng mô hình Account | — | — | paused (research done) |

- origin: research TODO trong `../of1-tms/mchien.md` (2026-12-04) → spec 2026-12-07. / EN: started as a research TODO in `of1-tms/mchien.md`.
- decision: target = of1-tmsv2 `core_company` (`/c/OF1/forgejo/of1-tms-platform/of1-tms/`), không sửa `of1-platform` (read-only, đã có cây). / EN: tmsv2 only; platform untouched.
- decision: 1 bảng tự tham chiếu + `type` (kiểu Odoo / NetSuite), mọi node vẫn là `company_id` hợp lệ. / EN: one self-referencing table; every node is a valid `company_id`.
- decision (dev 2026-12-07): có UI trong change này. / EN: UI included.
- decision (dev 2026-12-07): `code` không trùng, dạng `<code cha>-<local_code>` (vd `BEE-HPH-HN`); `code` có thể đổi khi đổi cha → tham chiếu luôn dùng `id`. / EN: hierarchical unique code; references use `id`.
- decision (dev 2026-12-07): mapping Keycloak org của partner theo loại node — chưa cần. / EN: partner Keycloak mapping deferred.
- decision (dev 2026-12-07): thêm địa chỉ + liên hệ trên `core_company` (cùng tên cột `core_partner`); không dùng `core_location`. / EN: address + contact columns added.
- decision (dev 2026-12-07): bỏ `independent_accounting` — thêm lại khi làm hóa đơn/công nợ theo pháp nhân. / EN: flag dropped until invoicing needs it.
- decision (dev 2026-12-07): editor theo loại — Tổ chức (cây con, + Công ty, + Chi nhánh khi chọn công ty đã có id) / Công ty (chỉ + Chi nhánh) / Chi nhánh (chỉ sửa). / EN: per-type editors.
- assumption A3 (chờ dev xác nhận): tối đa 3 tầng — `COMPANY` chỉ dưới `ORGANIZATION` hoặc độc lập, không có Công ty dưới Công ty. / EN: max 3 levels, pending confirmation.
- assumption A7: `type` cố định sau khi tạo (`COMPANY_TYPE_IMMUTABLE`). / EN: type immutable.
- assumption A8 (chờ dev xác nhận): UI không có chức năng chuyển cha; RPC `move` vẫn giữ ở BE. / EN: no move UI, pending confirmation.
- related: phân quyền theo cây company → `rbac.md` / `openspec/changes/rbac/` (gán role có `include_children`). / EN: tree-scoped role assignment lives in the rbac change.
- out of scope: quyền xem dữ liệu theo cây (công ty mẹ thấy data chi nhánh); danh sách người liên hệ; thông tin xuất hóa đơn riêng. / EN: tree-based visibility, contact list, invoice fields.
- open question (code-review 2026-12-07): `CompanyResolver` không kiểm tra `core_company.status` → công ty/chi nhánh INACTIVE vẫn đăng nhập & làm việc được. Spec giữ resolver nguyên trạng → chờ dev quyết: chặn truy cập khi INACTIVE, hay INACTIVE chỉ để hiển thị. / EN: deactivated companies still resolve; dev to decide.
- decision (dev 2026-12-07): toolbar màn Công ty giống `DbEntityListV2` của of1-platform/of1-tms — `[Filter n | Search] [ô tìm ✕ | ⟳]` + trạng thái ở giữa, nút + Tổ chức / + Công ty bên phải (`common/vgrid/SearchFilter`, commit `4569b6d`); chưa port panel tìm nâng cao (cần `sql.UISearchParams` platform cũ). Nhánh gộp chạy thử: `ai/vgrid-company` (= ai/vgrid-sync + ai/company-hierarchy). / EN: company toolbar ported from DbEntityListV2; advanced panel not ported.
- decision (dev 2026-12-07): **rule mới** `designs/of1-tmsv2/rules/frontend.md` §1 — trong popup, mở màn khác = thêm **breadcrumb** của chính popup (`addPageContent`), không mở popup chồng. Áp dụng cho editor Công ty (commit `44058a9`); host `PopupRenderer` hiển thị `Gốc › Cấp 1 › Cấp 2`. / EN: new rule: popup navigation via breadcrumb, applied to company editors.
- research (2026-12-08) Department: Odoo, ERPNext, SAP SuccessFactors / S4, Oracle HCM, Workday, Dynamics 365, MISA AMIS / Base.vn, Entra + `HRDepartment` platform cũ → bảng riêng `core_department` (không thêm type vào `core_company`), cây trong 1 company, 1 trưởng phòng, membership account có `is_primary`. / EN: department = separate table under a company node, one head, primary membership.
- open questions Department (chờ dev): Q1 tạo ở node nào · Q2 phòng ban con · Q3 account hay bảng nhân viên · Q4 loại phòng ban · Q5 vai trò · Q6 quyền xem dữ liệu theo phòng ban. / EN: 6 questions in the research doc §6.
- decision (dev 2026-12-08): dừng Department, quay về TODO Account trong `rbac.md` để phân tích lại — thành viên phòng ban phụ thuộc mô hình account (G4 / §10 `designs/of1-tmsv2/rbac.md`). / EN: department paused until the account model is re-analysed.
