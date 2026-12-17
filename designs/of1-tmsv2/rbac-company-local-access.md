# rbac-company-local-access — bỏ "Áp dụng cả chi nhánh con" + làm gọn bảng phân quyền

> TODO `brainstorms/of1-tmsv2/rbac.md` (dev 2026-12-15) — trả lời S2–S5 của lần rà StaticVGrid:
> S2 ok, S3 ok, **S4: "có thể bỏ cơ chế đó. company nào phân quyền ở company đó"**, S5 như đề xuất.
> Repo of1-tms, nhánh `ai/rbac-builtin-admin` (sửa nối tiếp — memory fix-directly-on-current-ai-branch).

## 1. Hiện trạng / Today
- `security_account_role.include_children`: role cá nhân gán ở công ty mẹ, tích "Áp dụng cả chi nhánh con" ⇒ có hiệu lực ở
  mọi công ty con (`PersonalRolesSql`: `ar.include_children AND target.parent_path LIKE owner.parent_path || '%'`).
- Nhưng muốn có quyền ở công ty con, user **vẫn phải là user ACTIVE của công ty con** (placement — `AccessLoader`), và user
  nội bộ phải có phòng ban ở đó. Tức cờ chỉ có tác dụng với người đã được thêm vào công ty con — admin công ty con không
  nhìn thấy nguồn quyền này ở màn của mình (gán ở công ty mẹ).

## 2. Nghiên cứu / Research
| Hệ thống | Cách làm | Nguồn |
|---|---|---|
| Dynamics 365 / Power Platform | Security role gán cho user **theo business unit**; muốn quyền ở BU khác thì gán role ở BU đó (hoặc qua team của BU) | [Assign security roles](https://learn.microsoft.com/power-platform/admin/assign-security-roles), [Business units](https://learn.microsoft.com/power-platform/admin/create-edit-business-units) |
| Odoo | Access groups gắn với user, công ty được phép chọn riêng trên user; quyền thực tế theo công ty đang làm việc | [Odoo — Users](https://www.odoo.com/documentation/latest/applications/general/users.html) |

Chi tiết Dynamics "role được thừa hưởng xuống BU con" theo access level (Parent: Child BU) là **phạm vi dữ liệu**, không phải
gán role — ở ta tương ứng scope `ORGANIZATION`/`COMPANY` (giữ nguyên). Kết luận "gán theo từng BU" — `unverified` cho mọi biến thể.

## 3. Quyết định / Decisions
- D1 Bỏ cột `include_children` (Liquibase drop column). Role cá nhân chỉ có hiệu lực **ở đúng công ty được gán**. Dòng cũ
  có cờ `true` vẫn giữ, chỉ còn hiệu lực ở công ty của nó (DB dev, không cần drop DB).
- D2 Bỏ `inherited` của nguồn quyền (`AccessSource`), API `assignRole` không nhận `includeChildren`, màn User công ty bỏ ô
  tích + cột "Cây con"; nhãn "(kế thừa từ công ty cha)" bỏ.
- D3 Giữ nguyên: **role dùng chung xuống cây công ty** (định nghĩa role của công ty mẹ được công ty con chọn để gán) và
  phạm vi dữ liệu (`COMPANY`/`ORGANIZATION`).
- D4 (S2) Bảng rỗng: không vẽ bảng, một dòng chữ xám. (S3) `statusLabel`: ACTIVE → Đang hoạt động, INACTIVE → Ngừng hoạt
  động; ngoại lệ: Đang hiệu lực / Đã thu hồi / Hết hạn. (S4b) popup 🔗: Thuộc tính | Giá trị. (S5) cột Nguồn chỉ tên nguồn,
  chi tiết từng nguồn trong `customTooltip`.

## 4. Kết quả / Outcome — `ac21e89` (ai/rbac-builtin-admin)
- Liquibase `20261215100000-security-account-role-company-local.sql` drop `include_children` (DB dev không cần drop).
- Backend: `PersonalRolesSql` chỉ `ar.company_id = :companyId`; bỏ `AccessSource.inherited`, `AccountRoleRequest.includeChildren`.
  IT mới `AccessLoaderIT.personalRole_onlyAtItsCompany_neverAtChildren` (RED trước). Core 457 test, chỉ 3 lỗi cũ Geo/Location.
- Frontend: bỏ ô tích / cột; S2 dòng chữ khi rỗng; S3 `statusLabel` / `overrideStatusLabel`; S4b "Thuộc tính | Giá trị";
  S5 `sourcesText` + `customTooltip` (`sourcesTooltip`). tms 255, ui 484 (+ EntityListEditor chập chờn có sẵn).

## 5. Hệ quả: portal đối tác (partner-master) và xem chéo công ty (tms-bill-trip) — dev 2026-12-15

### Nghiên cứu / Research — các hệ thống khác cho quyền trên nhiều công ty thế nào
| Hệ thống | Cơ chế | Kế thừa xuống công ty con? | Nguồn |
|---|---|---|---|
| Dynamics 365 / Power Platform | Role gán theo **business unit**; phạm vi dữ liệu của role: User · Business Unit · **Parent: Child BU (Deep)** · Organization. BU anh em / họ hàng: phải có role **từ BU đó**. Modernized BU: user giữ role từ nhiều BU | Không kế thừa *role*; "Parent: Child BU" là **phạm vi dữ liệu** của role gán ở BU cha | [Security roles & privileges](https://learn.microsoft.com/power-platform/admin/security-roles-privileges), [Business units](https://learn.microsoft.com/power-platform/admin/create-edit-business-units), [Modernized BU](https://learn.microsoft.com/power-platform/admin/wp-security-cds) |
| Odoo | User có **Allowed companies**, chọn nhiều công ty đang làm việc cùng lúc; record rule lọc `company_id in company_ids` | Không; công ty con phải nằm trong allowed companies | [Multi-company guidelines](https://www.odoo.com/documentation/17.0/developer/howtos/company.html) |
| NetSuite OneWorld | Role giới hạn **subsidiary**: All / Active / User Subsidiary / **Selected**; "Allow Cross-Subsidiary Record Viewing" = xem (không sửa) subsidiary khác | Không ghi rõ có kế thừa con — `unverified` | [Restricting role access to subsidiaries](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/bridgehead_N286421.html) |
| Salesforce Experience Cloud (portal đối tác) | Partner user thuộc **partner account**; quyền qua account role (User → Manager → Executive) / sharing set | Sharing set không tự cấp quyền tài khoản cha (bài cộng đồng, `unverified`) | [Trailhead — account roles](https://trailhead.salesforce.com/content/learn/projects/communities_share_crm_data/account_roles_hierarchy) |

Điểm chung: **gán quyền theo từng đơn vị** (BU / company / subsidiary); muốn "thấy nhiều đơn vị" thì dùng **phạm vi dữ liệu của role**
(D365 Deep / Organization) hoặc **chọn nhiều đơn vị được phép** (Odoo, NetSuite Selected) — không ai dùng cờ "role ở cha tự có ở con".

### Quyết định (hướng a)
- **D3 Portal đối tác**: role EXTERNAL gán **ở từng công ty** đối tác làm việc. Màn cấp portal có thao tác hàng loạt
  "Cấp cho cả các công ty con" ⇒ ghi **một dòng cho mỗi công ty** (thấy & thu hồi được ở từng công ty) — như NetSuite *Selected*.
- **D4 Xem chéo công ty**: `companyIds` chỉ gồm công ty user **có quyền xem tại chính công ty đó**, hoặc thuộc phạm vi dữ liệu
  `COMPANY` / `ORGANIZATION` của role ở công ty đang làm việc — như D365 *Parent: Child BU* / *Organization*, Odoo nhiều allowed companies.
  Ghi / gán vẫn chỉ trong công ty hiện tại.
- Đã sửa: `openspec/changes/partner-master` (proposal, design 7b, spec 2 scenario), `openspec/changes/tms-bill-trip/design.md` §8,
  `openspec/changes/rbac` (proposal, design A5, spec), `openspec/changes/rbac-access-ui/spec` (Access always enforced).
