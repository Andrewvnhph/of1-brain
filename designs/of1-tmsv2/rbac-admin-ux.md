# rbac-admin-ux — Phân quyền dễ dùng: gom thao tác theo mô hình "công ty định nghĩa role, phòng ban chọn nhiều role"

> TODO: `brainstorms/of1-tmsv2/rbac.md` — "Phân quyền đang khó sử dụng" (dev 2026-12-14).
> Phụ thuộc: `rbac`, `rbac-builtin-admin`, `rbac-access-ui`, `rbac-access-hardening`, `security-catalog-entity`
> (nhánh `ai/rbac-builtin-admin` — đã gồm tất cả).

## 1. Vấn đề / Problem

Mô hình đã đúng ý dev — công ty định nghĩa role (dùng chung cây chi nhánh); phòng ban / tổ chọn role công ty hoặc có role
riêng; user nhận role của phòng. Cái khó là **UI tách rời**:

| # | Hiện tại | Hệ quả |
|---|---|---|
| U1 | Role phòng ban **tạo** ở *Role › tab Phòng ban* (dropdown chọn phòng), **gán** ở *Công ty & Phòng ban › phòng › tab Role* | 1 việc, 2 màn |
| U2 | Màn Role 3 tab (Hệ thống / Công ty / Phòng ban) | Admin công ty chỉ cần role công ty |
| U3 | Tab "Quyền theo phòng ban" chỉ có quyền gộp, **không biết role nào cấp** | Khó trả lời "vì sao phòng có quyền X" khi phòng có nhiều role |
| U4 | Role cá nhân / quyền ngoại lệ ngang hàng luồng chính | Dễ dùng sai thay cho gán qua phòng ban |

EN: the model is right; the UI splits one job over several screens, the Role screen shows tiers a company admin does not
need, merged department access has no sources, and exceptions sit beside the main flow.

## 2. Nghiên cứu / Research

| Hệ thống | Cách làm | Lấy / bỏ | Nguồn |
|---|---|---|---|
| Dynamics 365 (Dataverse) | Team / business unit gán **nhiều** security role; thành viên nhận quyền gộp; role phải thuộc BU của team; gán ngay tại màn team (*Manage security roles*) | Lấy: nhiều role / đơn vị, gán tại đơn vị | [Manage teams](https://learn.microsoft.com/power-platform/admin/manage-teams), [Associate role to team](https://docs.microsoft.com/en-us/dynamics365/customer-engagement/developer/sample-associate-security-role-team) |
| Workday | Role gắn **vị trí**; người thay vị trí tự nhận; 1 vị trí có thể nhiều role | Lấy: quyền theo đơn vị / vị trí, không theo người | [Role-based security](https://doc.workday.com/workday-education/en-us/course-manuals/security-for-administrators/role-based-security.html), [Clemson](https://www.clemson.edu/workday/understanding-workday/security-roles.html) |
| NetSuite / Salesforce | Role chuẩn → "Customize" / clone thành bản riêng | Lấy: nút "Tuỳ chỉnh" = clone role công ty thành role của phòng | `designs/of1-tmsv2/rbac.md` §1 |
| Thực hành RBAC | Ít role theo **chức năng công việc**; ngoại lệ cá nhân cấp riêng có hạn; tránh "role explosion" | Lấy: role = khối chức năng, ghép nhiều role / phòng; ngoại lệ vào mục Nâng cao | [Role explosion FAQ](https://nhimg.org/faq/how-should-organisations-implement-rbac-without-creating-role-explosion/), [RBAC — Wikipedia](https://wikipedia.com/wiki/RBAC) |

Không tìm thấy hệ thống lớn **bắt buộc** 1 role / đơn vị (`unverified`). Bố cục màn hình chi tiết từng hệ thống: `unverified`.

### Phương án 1 phòng : 1 role vs nhiều role (dev 2026-12-14)

| | 1 role / phòng | **Nhiều role / phòng (chọn)** |
|---|---|---|
| Số role khi nhiều phòng | Tăng theo số tổ hợp (role trùng nhau) | Giữ ít role "khối chức năng" |
| Thêm app vào 1 chức năng | Sửa mọi role chứa chức năng đó | Sửa 1 role |
| "Phòng được làm gì?" | Nhìn 1 role | Xem quyền gộp **kèm nguồn** (U3 → D3) |

Dev chọn **nhiều role** (scale). Không đổi DB / mô hình — đúng hiện trạng `core_department_role` N:N, merge mức cao nhất.

## 3. Thiết kế / Design

### D1 — Màn **Role** = role của công ty
- Tab **Công ty** (mặc định): role CUSTOM của công ty đang làm việc (không gồm role phòng ban); + Role; **Sao chép role hệ
  thống** (đã có, `c3698aa`).
- Tab **Hệ thống**: chỉ hiện cho platform admin (`AccessStore.get().platformAdmin`).
- **Bỏ tab Phòng ban** (role phòng ban quản lý trong màn phòng ban — D2). Còn 1 tab ⇒ không hiện thanh tab.
- Cột "Phòng dùng" giữ nguyên (biết role công ty đang gán cho bao nhiêu phòng).

### D2 — **Phòng ban › tab Role**: mọi thao tác role của phòng ở một chỗ
Danh sách role của phòng (StaticVGrid) gồm cả role công ty và role riêng (cột *Loại*: Công ty / Riêng của phòng). Nút:
- **+ Chọn role công ty** → popup list `select` (role công ty dùng được, chưa gán; chọn nhiều) → `addRole` từng role, 1
  thông báo tổng. Thay dropdown + nút Thêm hiện tại.
- **+ Role riêng của phòng** → mở `RoleEditor` với `newRole('DEPARTMENT', companyId, departmentId)` → lưu xong **tự
  `addRole`** vào phòng.
- Trên dòng role công ty: **Tuỳ chỉnh** → `RoleService.copy(roleId, companyId, departmentId, null, null)` (mã giữ nguyên
  — unique theo (công ty, phòng)) → thành công: `addRole(copy)` rồi `removeRole(gốc)` → mở `RoleEditor` của bản sao.
  Bản sao giữ `source_role_id` ⇒ "So sánh với gốc".
- Trên dòng role riêng: **Sửa** → `RoleEditor`.
- **Gỡ** như hiện tại.
- Quyền: thao tác gán / gỡ cần `core.company` WRITE (như backend); tạo / sửa / tuỳ chỉnh role cần thêm `core.role` WRITE
  (nút ẩn nếu thiếu — backend vẫn kiểm tra).

### D3 — **Phòng ban › tab Quyền theo phòng ban** kèm nguồn
- RPC mới `DepartmentService.departmentAccessDetail(departmentId)` (`core.company` VIEW): list `{ appId, appLabel, access,
  roles: [roleCode…] }` — `access` = gộp như `departmentAccess`, `roles` = các role ACTIVE của phòng có app đó.
- Lưới: App · Quyền (gộp) · **Từ role**.

### D4 — **User công ty**: phòng ban là luồng chính, ngoại lệ vào "Nâng cao"
- Panel user: thông tin + **Phòng ban** + Quyền thực tế (đã có).
- User **nội bộ**: "Role cá nhân" và **quyền ngoại lệ** gom vào khối **Nâng cao** (thu gọn mặc định; tự mở nếu user đã có
  role cá nhân / ngoại lệ đang hiệu lực). Ghi chú: "Chỉ dùng cho trường hợp đặc biệt — ưu tiên gán role cho phòng ban".
- User **bên ngoài**: không có phòng ban ⇒ role cá nhân là luồng chính, không thu gọn.
- Trong Nâng cao: danh sách quyền ngoại lệ ACTIVE của user tại công ty + nút **Cấp quyền ngoại lệ** mở `OverrideEditor`
  với user điền sẵn (prop mới `accountId`, khoá chọn user). Màn *Quyền ngoại lệ* giữ nguyên (xem toàn công ty).

### D5 — Quyền thực tế
Đã có trong panel user ("Quyền thực tế tại công ty này") và tab quyền phòng ban (D3). Không đổi.

## 4. Assumptions
- A1 Tab Role công ty không liệt kê role của công ty mẹ (chi nhánh vẫn dùng / gán được — `assignableRoles` đã gồm).
- A2 "Tuỳ chỉnh" thay role gốc bằng bản sao trong phòng đó (không ảnh hưởng phòng khác).
- A3 Không đổi DB; không đổi spec backend ngoài RPC D3.

## 5. Work breakdown

≥ 2 tầng (BE + FE) ⇒ chia WP. Nhánh `ai/rbac-admin-ux` từ `ai/rbac-builtin-admin`.

| WP | Mục tiêu | File sở hữu | Test | Phụ thuộc | Agent |
|---|---|---|---|---|---|
| WP0 | RPC `departmentAccessDetail` + hợp đồng FE (`securityApi.ts` type `DepartmentAccessRow`) | `DepartmentService.java`, `SecurityRoleService.java` (helper), `DepartmentServiceIT.java`, `securityApi.ts` | `./gradlew :of1-tms-module-core:test --tests '*DepartmentServiceIT'` | — | AI (session) |
| WP1 | D1 + D2 + D3 (UI) | `RolePage.tsx`, `DepartmentPage.tsx`, `roleForm.ts`, `__tests__/roleCopySystem.test.tsx`, `__tests__/departmentRoles.test.tsx` (mới) | `npx vitest run src/settings/security` (tms) | WP0 | agent 1 |
| WP2 | D4 (UI) | `CompanyUserPage.tsx`, `OverridePage.tsx`, `memberForm.ts`, `__tests__/companyUserAdvanced.test.tsx` (mới) | như trên | WP0 | agent 2 |
| WP3 | Tích hợp + review độc lập + docs (`docs/rbac-guide.md`) | — | toàn bộ vitest tms/ui, tsc, core security IT | WP1, WP2 | agent review |

Đợt: WP0 → (WP1 ∥ WP2) → WP3. **Số agent: 3** (2 code + 1 review). Rủi ro: `securityScreenCalls.test.tsx` dùng chung
(WP1 / WP2 không sửa — test mới để file riêng); DB local dùng chung khi chạy IT.

## 6. Review (2026-12-14)
Review độc lập: 0 CRITICAL / HIGH. Đã sửa: M1 "Tuỳ chỉnh" thành 1 RPC có transaction `DepartmentService.customiseRole` (idempotent, cần thêm `core.role` WRITE qua `RbacGuard.requireApp`); M2 / L3 không tuỳ chỉnh role INACTIVE / builtin; L4 "Nâng cao" quyết định mở / đóng 1 lần sau lần tải đầu. Còn lại (chấp nhận): L5 "Từ role" có thể trùng mã khi cả gốc lẫn bản sao cùng gán; L6 OverrideEditor với user INACTIVE hiển thị "— User —".
