# rbac-access-hardening — sửa sau review `rbac-access-ui` / fixes after the `rbac-access-ui` review

> TODO: `brainstorms/of1-tmsv2/rbac.md` (dev 2026-12-12). Nhánh `ai/rbac-access-hardening` (từ `ai/rbac-access-ui`).
> Nguồn phát hiện: review độc lập `rbac-access-ui` (M2, M3, M4, L5, L6). M1 đã sửa trong `rbac-access-ui` (`6c2fd9a`).

## 1. Hiện trạng / Current state (đã đọc code)

| # | Vấn đề / Issue | Chỗ / Where |
|---|---|---|
| M2 | Grid favorites `SELF` nhưng `saveFavorite(id)`, `deleteFavorite`, `markLastUsed` tìm theo `id` không lọc chủ ⇒ sửa / xoá favorite của người khác (IDOR). `loadFavorites` đã lọc `created_by_account_id`. | `module/core/.../ui/UIGridFavoriteService.java:31,53,62` |
| M3 | `CoreCompanyService` chỉ kiểm tra app `core.company` ở công ty đang làm việc, không kiểm tra công ty đích ⇒ tenant X đọc / sửa / chuyển / khoá công ty của tenant Y. | `CoreCompanyService.java` `getById`, `search`, `getTree`, `save`, `move`, `changeStatus` |
| M4 | Picker tài khoản (Thêm user công ty) gọi `CoreAccountService.search` ⇒ cần `core.account` VIEW và **liệt kê tài khoản mọi tenant** (500 dòng). | `webui/tms/src/settings/security/CompanyUserPage.tsx:205` `AccountPickPlugin` |
| M4b | Picker tài xế (form Xe) gọi `TransporterService.searchTransporters` ⇒ cần `fleet.transporter` VIEW. | `webui/tms/src/fleet/BBRefTransporter.tsx:16` |
| L5 | Nút lưới tính quyền 1 lần lúc dựng. | `DbEntityList`, `FleetEditableList.tsx:126` |
| L6 | Mỗi lần cache miss: `isActiveMember` chạy tới 3 lần (`compute` → `isUnplaced` → `loadSources`), `categoryOf` 2 lần. | `AccessLoader.java:61,62,108,142` |

## 2. Nghiên cứu / Research

| Hệ thống / nguồn | Cách làm | Áp dụng |
|---|---|---|
| OWASP — [IDOR Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Insecure_Direct_Object_Reference_Prevention_Cheat_Sheet.html), [WSTG-ATHZ-04](https://owasp.org/www-project-web-security-testing-guide/v42/4-Web_Application_Security_Testing/05-Authorization_Testing/04-Testing_for_Insecure_Direct_Object_References.html); IDOR thuộc Broken Access Control (A01) | Mọi truy cập theo id phải kiểm tra quyền trên **đối tượng đó**; id khó đoán chỉ là lớp phụ | M2: tra theo `(id, owner)`; M3: kiểm tra công ty đích |
| Odoo — [Multi-company Guidelines](https://www.odoo.com/documentation/18.0/developer/howtos/company.html) | Record rule `[('company_id', 'in', company_ids)]`; bản ghi dùng chung `company_id = False`; `check_company` chặn liên kết chéo công ty | M3: lọc theo cây công ty đang làm việc; master data dùng chung theo RBAC như app khác (dev 2026-12-12) |
| Salesforce — [Lookup filters](https://trailhead.salesforce.com/content/learn/projects/customize-a-salesforce-object/create-lookup-filters), [Restriction rules](https://developer.salesforce.com/docs/atlas.en-us.restriction_rules.meta/restriction_rules/restriction_rules_considerations.htm) | Lookup filter chỉ thu hẹp danh sách, không thay mô hình quyền; quyền đối tượng đích vẫn áp | M4b: picker tài xế dùng quyền `fleet.transporter` (không tạo RPC lách quyền). Việc picker có bỏ qua sharing hay không: `unverified` |
| OF1 hiện có — `RbacGuard.memberOptions / departmentOptions` | RPC "options" của màn chủ, ít cột, đã lọc công ty | M4: `CompanyUserService.accountOptions` cùng mẫu |

## 3. Phương án và quyết định / Options and decisions

- **M2** — (a) tra `findByIdAndCreatedByAccountId(id, caller)`, lệch chủ ⇒ `NOT_FOUND` (không lộ sự tồn tại). (b) kiểm tra sau `findById` ⇒ `PERMISSION_DENIED` (lộ id tồn tại). **Chọn (a)** (dev 2026-12-12). Không đổi bảng: `created_by_account_id` có sẵn (`PersistableEntity`).
- **M3** — (A) công ty đang làm việc + công ty con, cho cả xem lẫn sửa (`RbacGuard.checkCompanyInScope`). (B) xem cả cây tập đoàn, sửa từ nút của mình. **Dev chọn (A)** 2026-12-12. Platform admin bỏ qua (như `checkCompanyInScope` hiện tại).
- **M4 tài khoản** — RPC `CompanyUserService.accountOptions` (`core.member` WRITE). **Đã chốt.**
- **M4b tài xế** — (1) giữ `searchTransporters`, role mẫu cấp `fleet.transporter` VIEW; che dữ liệu cá nhân sau bằng `rbac-field` (backend). (2) RPC `VehicleService.transporterOptions`. **Dev chọn (1)** 2026-12-12 ⇒ **không code**, ghi vào ghi chú rollout + role mẫu.
- **L5** — `AppShell.tsx:129` đã `key={sessionKey}` (tăng sau mỗi `loadSession`) ⇒ trang, `PageContext`, `DbEntityList` được dựng lại khi đổi công ty. **Không code** (đã đọc code, xác minh).
- **L6** — tính membership + category **một lần** trong `compute()` / `loadSources()` bằng 1 query, truyền xuống.
- **Master data** (đơn vị / địa điểm / địa lý) — theo RBAC như app khác, cấp WRITE thì sửa được dữ liệu dùng chung (dev 2026-12-12). Không code.

## 4. Thiết kế / Design

### 4.1 Grid favorites (M2)
- `UIGridFavoriteRepository.findByIdAndCreatedByAccountId(Long id, Long accountId)`.
- `saveFavorite` (có id), `deleteFavorite`, `markLastUsed`: dùng hàm trên với `ClientContext.current().getAccountId()`; không thấy ⇒ `RpcException("NOT_FOUND")` (`markLastUsed`: bỏ qua im lặng như hiện tại).
- Dữ liệu cũ có `created_by_account_id` NULL: kiểm tra khi code; nếu có ⇒ ghi chú (không tự backfill — `unverified`).

### 4.2 Phạm vi công ty (M3, phương án A)
- `getById(id)`, `changeStatus(id)`, `save` sửa (`req.id`) → `guard.checkCompanyInScope(id)`.
- `save` tạo mới: `parentId` có ⇒ `checkCompanyInScope(parentId)`; không có (tạo gốc mới) ⇒ chỉ platform admin (`PERMISSION_DENIED` nếu không).
- `move(id, parentId)`: kiểm tra `id`; `parentId` có ⇒ kiểm tra; `null` (tách thành gốc) ⇒ chỉ platform admin.
- `getTree(rootId)`: `rootId` phải trong phạm vi; kết quả chỉ gồm các nút trong nhánh công ty đang làm việc (lọc `parent_path LIKE :workingPath || '%'`).
- `search`: thêm điều kiện `parent_path LIKE :workingPath || '%'` (bỏ qua khi platform admin).
- `RbacGuard` đã có `checkCompanyInScope`, `isInTree`; thêm `workingPath()` (đường dẫn công ty đang làm việc) nếu cần.

### 4.3 Picker tài khoản (M4)
- `@RpcMethod(app = CoreApps.MEMBER, op = AppOp.WRITE, access = INTERNAL) List<Map<String,Object>> accountOptions(SqlQueryParams params)` trong `CompanyUserService`.
- Bắt buộc `params.search` (sau trim) ≥ 2 ký tự, không thì trả `[]`; tối đa 50 dòng (`min(maxReturn, 50)`).
- Cột: `id, username, fullName, email, category, createdTime`. Bỏ các tài khoản đã là thành viên ACTIVE của công ty đang làm việc.
- FE: `AccountPickPlugin` đổi sang `COMPANY_USER_SERVICE.accountOptions`; ô tìm mặc định chế độ `search` (gửi server), gợi ý "Nhập ít nhất 2 ký tự".
- `CoreAccountService.search` giữ nguyên (màn Cài đặt › Tài khoản, `core.account`).

### 4.4 AccessLoader (L6)
- Một query `SELECT a.category, EXISTS(ACTIVE membership), department_id ...` trả record `Placement(member, category, unplaced)`; `compute` và `loadSources` dùng chung. Hành vi không đổi (test hiện có giữ xanh).

## 5. Work breakdown

| WP | Nội dung | File sở hữu | Agent |
|---|---|---|---|
| WP1 | BE: 4.1, 4.2, 4.3 (RPC), 4.4 + test | `UIGridFavoriteService/Repository`, `CoreCompanyService`, `CompanySearchSql` (nếu lọc trong SQL), `RbacGuard`, `CompanyUserService`, `AccessLoader` + test | 1 agent (worktree `-wp1`) |
| WP2 | FE: 4.3 picker | `webui/tms/src/settings/security/CompanyUserPage.tsx` + test | AI (worktree tích hợp) |
| R | Tích hợp + test toàn bộ + review độc lập | — | 1 agent review |

- Hợp đồng giữa WP: tên RPC `CompanyUserService.accountOptions(params: SqlQueryParams)`, tham số `params.search`, cột trả về như 4.3.
- Rủi ro: DB local dùng chung — chỉ WP1 chạy IT.

## 6. Giả định / Assumptions
- A1: picker tài khoản cần ≥ 2 ký tự tìm kiếm (giảm liệt kê tài khoản chéo tenant); tài khoản là danh tính toàn hệ thống (Keycloak) nên vẫn tìm được tài khoản chưa thuộc công ty nào.
- A2: tạo công ty gốc mới / tách nút thành gốc = chỉ platform admin.
- A3: không tự backfill favorite cũ thiếu `created_by_account_id`.
