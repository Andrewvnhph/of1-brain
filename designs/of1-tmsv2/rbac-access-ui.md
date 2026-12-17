# rbac-access-ui — hiển thị app được phép + quyền write trên form / dòng / show allowed apps + write on form / row

> TODO: `brainstorms/of1-tmsv2/rbac.md` (dev 2026-12-11): "Show các app user có quyền truy cập" · "Quyền write trên Form hoặc row quyết định có sửa hoặc xoá được không".
> Repo đọc: `/c/OF1/of1-tms-platform/of1-tms/` nhánh `ai/rbac`. Trạng thái: **phân tích** (chưa openspec, chưa code) — chờ dev trả lời §5.

## 1. Hiện trạng / Current state (`ai/rbac`)

### 1.1 Hiển thị app
- Catalog BE (`CoreApps`) mới có 8 app `core.*` (`core.department`, `core.member`, `core.role`, `core.override`, `core.company`, `core.account`, `core.unit`, `core.location`). App TMS / fleet chưa khai báo.
- FE: `AppConfig.app?` / `AppChild.app?`; `AppGrid`, `Sidebar` lọc bằng `isAppVisible` → `AccessStore.can(app, 'VIEW')`. Chỉ 4 trang con security có gắn `app` (`registerSecurity.ts`).
- Quy tắc hiện tại: **không gắn `app` = ai cũng thấy**; **trước khi access load xong = thấy hết** (có thể nháy menu rồi ẩn).
- Mở link thẳng không có quyền → trang "không có quyền"; INTERNAL chưa có phòng ban → trang "chưa phân vị trí" (`accessBlock`).
- `getMyAccess` trả `apps: { appId → {view, write, delete, print, export, fields} }` — FE đã có đủ dữ liệu để vẽ.
EN: visibility filtering exists but only for 4 security pages; untagged apps are always visible; everything shows until access loads.

### 1.2 Write / delete
- `AppAccess` BE: `view` / `write` / `delete` là **scope** (`OWN < DEPARTMENT < BRANCH < COMPANY < ORGANIZATION`), null = không có quyền.
- `RpcDispatcher` chỉ kiểm tra **có / không** (`write != null`), **không** kiểm tra dòng cụ thể có nằm trong scope không. Lọc dòng ghi rõ là change sau `rbac-data-scope` (`DataScope.java` javadoc).
- FE: `AccessStore.can(app, 'WRITE' | 'DELETE')` trả boolean; 4 trang security dùng để ẩn nút. Không có kiểm tra theo dòng.
- Entity nghiệp vụ: `PersistableEntity` có `created_by_account_id`; `CompanyEntity` có `company_id`. **Không có** cột phòng ban sở hữu / người phụ trách chung ⇒ scope `OWN` / `DEPARTMENT` chưa tính được trên dữ liệu.
EN: scopes are stored but only checked as yes/no; no per-row check; rows lack an owning department.

## 2. Nghiên cứu / Research

| Hệ thống | Hiển thị app / menu | Quyền sửa / xoá theo dòng | Nguồn |
|---|---|---|---|
| SAP Fiori | User → Role (PFCG) → Business catalog → Tile; chỉ thấy tile của catalog trong role; catalog SAP chuẩn không sửa, phải copy | Authorization object kiểm tra ở backend | [SAP help catalogs](https://help.sap.com/saphelp_uiaddon10/helpdata/en/1f/b206d06c074c068edf1418cf301899/content.htm), [SAP blog roles](https://blogs.sap.com/2020/08/19/sap-fiori-for-sap-s-4hana-adding-custom-content-to-business-roles/) |
| Dynamics 365 / Dataverse | App model-driven gán theo security role (`unverified` — chưa tra) | Mỗi privilege (Read / Write / Delete…) có access level **User < Business Unit < Parent:Child BU < Organization**; record có owner + owning BU (mặc định BU của người tạo) | [Security roles & privileges](https://learn.microsoft.com/en-us/power-platform/admin/security-roles-privileges), [business units](https://learn.microsoft.com/power-platform/admin/create-edit-business-units) |
| Salesforce | App Launcher theo profile / permission set (`unverified`) | Object permission + sharing; `UserRecordAccess.HasEditAccess` / `HasDeleteAccess` trả cờ theo từng record (≤ 200 id / truy vấn) để UI quyết định nút | [UserRecordAccess](https://developer.salesforce.com/docs/atlas.en-us.object_reference.meta/object_reference/sforce_api_objects_userrecordaccess.htm) |
| Odoo | Menu `ir.ui.menu` gắn groups (`unverified`) | Access rights theo model, rồi **record rules** `ir.rule` từng dòng với `perm_read / perm_write / perm_create / perm_unlink` + domain; rule theo group thì hợp (OR) | [Security in Odoo](https://www.odoo.com/documentation/12.0/developer/reference/security.html) |

Nhận xét / Takeaways:
- Mô hình scope của ta **trùng Dynamics 365** (User ≈ `OWN`, BU ≈ `DEPARTMENT`/`BRANCH`, Parent:Child ≈ cây, Org ≈ `ORGANIZATION`) → cần **owner + owning unit trên mỗi dòng** như Dataverse.
- Salesforce: UI không tự suy, mà **hỏi server cờ theo dòng** (`HasEditAccess`). Odoo: kiểm tra theo dòng ở ORM, áp riêng write / unlink.
- SAP / Salesforce / Odoo đều: menu sinh từ role, backend vẫn là nơi quyết định.

## 3. Phân tích 1 — hiển thị app / Show allowed apps

### 3.1 Phương án
| # | Cách | Ưu | Nhược | Kết luận |
|---|---|---|---|---|
| A | Giữ FE registry + tag `app`, lọc bằng `getMyAccess` (hiện tại) | Đã có; code khai báo menu | App không tag = lộ; nháy menu | **Chọn, bổ sung A1–A4** |
| B | BE trả cây menu đã lọc (server-driven, kiểu SAP catalog / Odoo menu) | 1 nguồn sự thật | Phải mô tả menu ở BE, trùng với FE registry | Loại (phase này) |

### 3.2 Bổ sung đề xuất
- ~~**A1 Bắt buộc tag**~~ → **thay bằng thuộc tính `visibility` khi khai báo app (dev V1, xem §7.1)**. Bản cũ: mọi app / trang con nghiệp vụ phải có `app` có trong catalog; test FE quét `AppRegistry` → thiếu `app` thì fail (trừ danh sách trắng: Home, Profile, trang lỗi). Khi gắn thì cần role thật trước (ghi chú `rbac` tasks: tag sẽ khoá mọi người nếu chưa có role) ⇒ bật cùng lúc với triển khai role.
- **A2 Không nháy**: trước khi access load → sidebar / grid hiện skeleton, không hiện app (đổi quy tắc "chưa load = thấy hết").
- **A3 Đồng bộ id FE ↔ BE**: `listApps` (đã có) trả catalog; test so `AppRegistry` app ids ⊆ catalog để tránh gõ sai id (sai id ⇒ app ẩn với mọi người trừ admin).
- ~~**A4**~~ (dev V2: **không** badge "chỉ xem"; bỏ phần badge). Bản cũ: Home / AppGrid chỉ hiện app có VIEW; tooltip hoặc badge nhỏ "chỉ xem" khi không có WRITE (giúp user hiểu vì sao không có nút sửa). `EffectiveAccessPanel` vẫn là nơi xem chi tiết nguồn quyền.
- Cha / con: app cha hiện khi có ≥ 1 con được phép (đã có `isAppVisible`); vào app cha → mở con đầu tiên được phép (đã có `firstVisibleChild`).
EN: keep the client registry, but require tags, avoid flicker, check ids against the catalog, and mark view-only apps.

## 4. Phân tích 2 — write trên form / dòng quyết định sửa / xoá

### 4.1 Công thức / Rule
```
canEdit(row)   = app.write  != null  ∧ inScope(row, app.write)  ∧ businessEditable(row)
canDelete(row) = app.delete != null  ∧ inScope(row, app.delete) ∧ businessDeletable(row)
canCreate      = app.write  != null                     (dòng mới thuộc user + phòng / company hiện tại ⇒ luôn trong scope)
field editable = canEdit(row) ∧ fieldLevel(group) = WRITE
```
- `inScope(row, s)` — **thay bằng bảng §7.2 theo mức dữ liệu (dev V3)**. Bản cũ: `OWN` → `row.owner_account_id = me` (hoặc `created_by_account_id` nếu chưa có owner); `DEPARTMENT` → `row.owner_department_id ∈ cây phòng của tôi`; `BRANCH` → `row.company_id = company làm việc`; `COMPANY` → `row.company_id ∈ cây công ty (cấp COMPANY) chứa company làm việc`; `ORGANIZATION` → cả cây.
- `businessEditable` (trạng thái nghiệp vụ: bill đã chốt, đã khoá…) **tách khỏi** RBAC nhưng FE gộp chung để quyết định nút. Mở khoá = action nghiệp vụ (`WRITE` + quyền riêng, phase sau).
EN: edit / delete = op granted AND row inside that op's scope AND business state allows it; field editing also needs column level WRITE.

### 4.2 Ai tính / Who computes
| # | Cách | Ưu | Nhược | Kết luận |
|---|---|---|---|---|
| F1 | FE tự tính từ `AccessStore` + cột dòng | Không thêm payload | FE phải biết cây phòng / công ty, nhân đôi logic, dễ lệch BE | Loại |
| **F2** | **BE trả cờ theo dòng** `_canEdit`, `_canDelete` trong kết quả search / getById (kiểu Salesforce `UserRecordAccess`) | 1 chỗ tính (BE), FE chỉ đọc cờ | Thêm 2 cột tính trong SQL | **Chọn** |
| F3 | FE hỏi riêng `checkAccess(ids)` khi mở form | Payload list nhẹ | Thêm round-trip, nút nháy | Loại (giữ làm fallback cho form mở từ link) |

- **BE vẫn quyết định**: service save / delete gọi `RowAccess.check(app, op, entity)` → `PERMISSION_DENIED` nếu ngoài scope (không chỉ dựa vào `RpcDispatcher`). Search lọc dòng theo `view` scope (chính là change `rbac-data-scope`).
- **FE**:
  - List: nút Sửa / Xoá / chọn nhiều để xoá theo `_canEdit` / `_canDelete` từng dòng; inline edit ở VGrid tắt với dòng `_canEdit = false`; xoá nhiều → chỉ tính dòng được phép, báo "bỏ qua N dòng không có quyền".
  - Form: `_canEdit = false` → form readonly, ẩn Lưu; `_canDelete = false` → ẩn Xoá; nút Tạo mới theo `can(app,'WRITE')`. Field: theo `fieldLevel` (HIDDEN ẩn, MASKED che, READ readonly, WRITE sửa).
  - Helper chung trong `webui/ui` (vd `rowAccess(row)` + hook form) để mọi màn dùng giống nhau.

### 4.3 Dữ liệu cần thêm / Data needed — ~~bản cũ~~, thay bằng §7.2 (OWN = người tạo ⇒ không cần `owner_account_id`)
- Cột sở hữu trên bảng nghiệp vụ (theo Dataverse owner + owning BU): `owner_account_id` (người phụ trách, mặc định người tạo) + `owner_department_id` (mặc định phòng của owner tại company đó). Đặt trong base entity mới (vd `OwnedEntity extends CompanyEntity`), chỉ cho bảng cần scope `OWN` / `DEPARTMENT`.
- Đổi người phụ trách (assign) → đổi `owner_*` (action nghiệp vụ, cần `WRITE`).
- Bảng danh mục dùng chung (Unit, Location…) = "organization-owned" như Dataverse ⇒ chỉ cần có / không quyền, không owner.

### 4.4 Phạm vi theo phase / Phasing
1. **P1 (nhỏ, làm được ngay)**: bỏ qua scope, chỉ có / không — `_canEdit = can(WRITE) ∧ businessEditable`; helper FE + form readonly + ẩn nút. Đủ cho bảng danh mục.
2. **P2 (`rbac-data-scope`)**: cột owner, `inScope` ở BE (search lọc `view`, cờ `_canEdit/_canDelete` theo `write/delete` scope, `RowAccess.check` khi save / delete).
EN: phase 1 = yes/no permission on form + list buttons; phase 2 = row scope with owner columns in `rbac-data-scope`.

## 5. Câu hỏi cho dev / Questions
- **V1** App không gắn `app`: giữ "ai cũng thấy" hay đổi thành **bắt buộc tag** (A1)? *gợi ý: bắt buộc, bật cùng lúc triển khai role.*
  → **(dev 2026-12-11)** Thêm **thuộc tính khi khai báo app** xác định app được thấy (công khai) hay bắt buộc phải gán → §7.1.
- **V2** "Chỉ xem" có hiện badge trên tile / trang không (A4)? *gợi ý: có, badge nhỏ.*
  → **(dev 2026-12-11)** Không badge; nêu cụ thể cách làm → §7.3.
- **V3** `OWN` = người tạo hay người phụ trách (PIC)? *gợi ý: người phụ trách (`owner_account_id`, mặc định người tạo) — TMS có PIC / salesman.*
  → **(dev 2026-12-11)** `OWN` = **người tạo**. Record có 3 mức: **Toàn hệ thống / Công ty / Owner**; chỉ dữ liệu mức Owner mới có `department_id` → §7.2.
- **V4** Dòng không sửa được trong list: ẩn nút hay hiện mờ + tooltip lý do? *gợi ý: hiện mờ + tooltip ("không có quyền" / "đã chốt").*
- **V5** Xoá nhiều có dòng ngoài quyền: chặn cả lô hay xoá phần được phép? *gợi ý: xoá phần được phép, báo số dòng bỏ qua.*
- **V6** Làm P1 ngay (form + nút theo có / không) trước `rbac-data-scope`? *gợi ý: có.*

## 7. Cách làm cụ thể theo câu trả lời dev / Concrete approach (dev 2026-12-11)

### 7.1 Thuộc tính hiển thị khi khai báo app / App visibility attribute (V1)
- BE khai báo (nguồn duy nhất): `AppDefinition.of(id, label, order).visibility(AppVisibility.PUBLIC | ASSIGNED)`, mặc định `ASSIGNED`.
  - `PUBLIC` = ai đăng nhập (đã có company làm việc) cũng **thấy + xem** app, không cần role. Quyền ghi / xoá / in / export / cột nhạy cảm **vẫn theo role**.
  - `ASSIGNED` = chỉ thấy khi có role / override cho `VIEW`.
- DB: `security_app.visibility VARCHAR(20) NOT NULL DEFAULT 'ASSIGNED'` + CHECK; `AppCatalogSync` upsert.
- `AccessLoader`: sau khi merge, mỗi app `PUBLIC` chưa có trong kết quả → thêm `AppAccess(view = <mức xem mặc định>, write = null, delete = null, print = false, export = false)`; app đã có từ role → giữ (merge MAX).
- FE không thêm thuộc tính riêng: vẫn tag `app` trên `AppConfig` / `AppChild`; `getMyAccess` đã chứa app `PUBLIC` ⇒ `isAppVisible` không đổi. Trang khung (Home, Profile, trang lỗi) không gắn `app` = luôn thấy như hiện tại.
- Test FE: mọi `app` trong `AppRegistry` phải có trong catalog (`listApps`) — gõ sai id ⇒ fail (A3 giữ).
- Màn Role: app `PUBLIC` hiện trong ma trận với VIEW **khoá bật** (chú thích "công khai"), chỉ chỉnh write / delete / print / export / cột.
- Chống nháy (A2 giữ): chưa load access ⇒ sidebar / grid hiện skeleton.
EN: a `visibility` attribute on the backend app declaration (`PUBLIC` / `ASSIGNED`, default `ASSIGNED`); public apps get view access automatically, everything else still comes from roles.

### 7.2 Ba mức dữ liệu và phạm vi / Three data levels and scopes (V3)
Mỗi app khai báo thêm `dataLevel` (mức dữ liệu của bảng chính): `AppDefinition...dataLevel(DataLevel.SYSTEM | COMPANY | OWNER)`. Entity tương ứng:

| Mức / Level | Base entity | Cột dùng để xét | Ví dụ (cần dev xác nhận từng bảng) |
|---|---|---|---|
| `SYSTEM` — toàn hệ thống | `PersistableEntity` (không `company_id`) | — | danh mục dùng chung (Đơn vị tính?, Địa lý?) |
| `COMPANY` — công ty | `CompanyEntity` (`company_id`) | `company_id` | cấu hình / danh mục riêng công ty |
| `OWNER` — người tạo | `OwnedEntity extends CompanyEntity` **mới** (+ `department_id`) | `company_id`, `created_by_account_id`, `department_id` | chứng từ nghiệp vụ (bill, chuyến…) |

Phạm vi hợp lệ theo mức (role save ngoài danh sách ⇒ `ROLE_SCOPE_INVALID`; ma trận chỉ cho chọn các mức hợp lệ):

| Scope | SYSTEM | COMPANY | OWNER — `inScope(row)` |
|---|---|---|---|
| `OWN` | — | — | `row.created_by_account_id = me` |
| `DEPARTMENT` | — | — | `row.department_id` ∈ phòng của tôi + phòng con (tại company làm việc) |
| `BRANCH` | — | `row.company_id = company làm việc` | như COMPANY |
| `COMPANY` | — | `row.company_id` ∈ cây của node cấp COMPANY chứa company làm việc | như COMPANY |
| `ORGANIZATION` | ✓ (chỉ có / không) | `row.company_id` ∈ cả cây tổ chức | như COMPANY |

- `SYSTEM`: không có scope — role chỉ bật / tắt từng op; lưu chuẩn hoá `ORGANIZATION`.
- `department_id` của dòng OWNER: gán **lúc tạo** = phòng ban của người tạo tại company đó (`core_company_user.department_id`); không đổi khi người tạo chuyển phòng (giống Dataverse: owning BU gán lúc tạo). EXTERNAL / platform admin không có phòng ⇒ `NULL` (chỉ khớp `OWN` hoặc scope ≥ `BRANCH`).
- Phù hợp nghiên cứu: Dataverse có bảng organization-owned (chỉ None / Organization) và user-owned (User / BU / Parent:Child / Org) — trùng SYSTEM vs OWNER.
EN: apps declare a data level; system data has no scope, company data uses company scopes only, owner data (with `department_id` stamped at creation) supports the full ladder with OWN = creator.

### 7.3 Form / list quyết định sửa, xoá / Form and list (V2 — cách làm cụ thể)
**Backend**
1. `RowAccess` (core, `security/access`): `canWrite(app, row)`, `canDelete(app, row)` theo §7.2 với `ClientContext.getAccess()`; `check(app, op, row)` ⇒ `PERMISSION_DENIED`.
2. Service `save` / `delete` của entity `COMPANY` / `OWNER` gọi `RowAccess.check` trên dòng **hiện có trong DB** (không tin dữ liệu client gửi lên). `RpcDispatcher` giữ kiểm tra có / không như hiện tại.
3. Search / getById trả thêm 2 cột tính `_canEdit`, `_canDelete` (SQL `CASE WHEN …` sinh từ scope của user → không thêm truy vấn). SYSTEM: theo có / không.
4. Trạng thái nghiệp vụ (đã chốt, khoá…) là điều kiện riêng của từng service, AND vào 2 cờ trên khi trả về.

**Frontend** (`webui/ui`, dùng chung)
1. `rowAccess(row)` → `{ canEdit: row._canEdit ?? AccessStore.can(app,'WRITE'), canDelete: row._canDelete ?? AccessStore.can(app,'DELETE') }` (fallback cho API chưa trả cờ).
2. List (`DbEntityList` / VGrid): nút Tạo mới theo `can(app,'WRITE')`; nút Sửa / Xoá trên dòng + inline edit theo cờ dòng; chọn nhiều để xoá → chỉ dòng `canDelete`.
3. Form: `canEdit = false` ⇒ toàn form readonly, ẩn nút Lưu; `canDelete = false` ⇒ ẩn Xoá. Field theo `FieldLevel`: `HIDDEN` ẩn, `MASKED` che, `READ` readonly, `WRITE` sửa được nếu form `canEdit`.
4. Không badge "chỉ xem" (V2). Cách hiện nút bị từ chối: xem V4.
EN: backend `RowAccess` checks the stored row on save / delete and returns `_canEdit` / `_canDelete` per row; the frontend uses a shared helper to lock forms and hide row actions, with field levels on top.

### 7.4 Câu hỏi còn mở / Still open
- V4 · V5 · V6 (§5) chưa trả lời.
- **V7** App `PUBLIC`: mức xem mặc định là gì? *gợi ý:* `SYSTEM` → có / không; `COMPANY` → `BRANCH` (company đang làm việc); `OWNER` → `OWN`.
- **V8** User INTERNAL **chưa phân phòng ban** (`UNPLACED`) có thấy app `PUBLIC` không? *gợi ý: có* (hiện `UNPLACED` chặn mọi app có tag).
- **V9** Phân loại mức dữ liệu từng bảng hiện có (Unit, Location, Company, Account, bảng TMS / fleet) — dev chốt hay AI đề xuất danh sách để duyệt? *gợi ý: AI đề xuất danh sách.*

## 8. Vòng 2 — dev trả lời (2026-12-11) / Round 2 answers

| # | Dev | Hệ quả thiết kế / Design impact |
|---|---|---|
| V1 | App `PUBLIC` phần lớn để test, demo, tài liệu hướng dẫn, tra cứu mã hàng → **chỉ đọc, không sửa** | `PUBLIC` = app **chỉ đọc**: mọi người có VIEW; WRITE / DELETE / PRINT / EXPORT của app `PUBLIC` **không cấp được** qua role (ma trận khoá, save ⇒ `ROLE_APP_INVALID`), kể cả platform admin. Nội dung (tài liệu, mã hàng) được sửa ở một app `ASSIGNED` khác. Thay §7.1 dòng "quyền ghi … vẫn theo role". |
| V2 | "Nói cụ thể cách làm" (câu "No" trước là gõ nhầm) | Mô tả cụ thể badge "Chỉ xem" ở §8.1 — chờ dev chốt có làm hay không. |
| V3 / V9 | Khai báo `dataLevel` phức tạp → **hệ thống tự tính theo base class entity**, không sửa tay | **Bỏ `AppDefinition.dataLevel`.** Mức tính theo class của dòng: `extends OwnedEntity` ⇒ `OWNER`; `extends CompanyEntity` ⇒ `COMPANY`; còn lại (`PersistableEntity`) ⇒ `SYSTEM`. `RowAccess` đọc `instanceof`; SQL cờ dòng sinh theo class entity của repository. Không có cột / màn nào để sửa mức. Xem §8.2. |
| V4 | Dòng không sửa được hiện **như readonly bình thường** | Không mờ / không tooltip riêng: dòng `_canEdit = false` render như ô readonly hiện có; form mở ra ở chế độ xem; không hiện nút Sửa / Xoá của dòng đó. |
| V5 | **Xoá phần được phép, báo dòng không có quyền xoá** | Xoá nhiều: BE xoá các dòng `canDelete`, trả `{ deleted: [ids], denied: [{id, label}] }`; FE thông báo "Đã xoá N dòng. Không có quyền xoá M dòng: …" (liệt kê mã / tên). |
| V6 | "Mô tả lại" | Giải thích lại P1 / P2 ở §8.3 — chờ dev chọn. |
| V7 | App `PUBLIC` xem trong **công ty đang làm việc** | VIEW của `PUBLIC` = `BRANCH` (dữ liệu `SYSTEM` không xét scope). |
| V8 | `UNPLACED` **có thấy** app `PUBLIC` | `accessBlock` không trả `UNPLACED` cho app `PUBLIC`; `AccessLoader` vẫn thêm app `PUBLIC` khi trạng thái `UNPLACED`. |

### 8.0 V1 chốt — mọi app đều khai báo / every app is declared (dev 2026-12-11)
- **Mọi** app / trang con trong `AppRegistry` phải có `app` nằm trong catalog BE — bỏ quy tắc "không gắn `app` = ai cũng thấy" (mở mặc định → đóng mặc định).
- `visibility = PUBLIC` ⇒ mọi người thấy + xem (chỉ đọc, V1 vòng 2); `ASSIGNED` (mặc định) ⇒ phải được gán.
- Trang khung không phải app (Home, Profile, đăng nhập, trang lỗi / không quyền) nằm ngoài `AppRegistry` ⇒ không cần khai báo.
- Kiểm tra tự động: test FE quét `AppRegistry` (thiếu `app` hoặc id không có trong catalog ⇒ fail); BE giữ fail-startup khi `@RpcMethod.app` không có trong catalog.
- Triển khai: khai báo + gắn `app` cho mọi app hiện có, đánh dấu `PUBLIC` các app test / demo / tài liệu / tra mã hàng, tạo role cho phần còn lại **trước khi** bật — tránh khoá người dùng (ghi chú cũ trong `openspec/changes/rbac/tasks.md`).
- Mở rộng cần dev chốt (**V10**): RPC không khai báo `app` hiện vẫn mở cho mọi người — có áp cùng nguyên tắc (mọi `@RpcMethod` phải có `app`, trừ danh sách hệ thống như `getMyAccess`, `getSession`) không? *gợi ý: có, cùng đợt.* → **(dev 2026-12-11) OK.**
- **V2 (dev 2026-12-11) OK** — làm badge theo §8.1.
EN: every app must be declared in the catalog (closed by default); `PUBLIC` apps are visible and read-only to all; shell pages are not apps; automated checks on both sides; roles before switch-on.

### 8.1 Badge "Chỉ xem" — cách làm cụ thể (V2, chờ chốt)
- **Điều kiện**: user có VIEW app nhưng **không** có WRITE và **không** có DELETE (`isViewOnly(app) = can(app,'VIEW') ∧ ¬can(app,'WRITE') ∧ ¬can(app,'DELETE')`). App `PUBLIC` luôn thoả (V1).
- **Vị trí**:
  1. Tile ở Home (`AppGrid.tsx`): nhãn nhỏ màu xám "Chỉ xem" góc dưới phải tile.
  2. Mục con trong Sidebar (`Sidebar.tsx`): icon con mắt nhỏ bên phải tên.
  3. Thanh tiêu đề trang (`AppPage.tsx`): nhãn "Chỉ xem" cạnh tên trang, tooltip "Bạn chỉ có quyền xem. Liên hệ quản trị để được cấp quyền sửa."
  - App cha có nhiều con: tile cha chỉ gắn nhãn khi **mọi** con được thấy đều chỉ xem.
- **Code**: helper `isViewOnly(app)` trong `webui/ui/src/app/access/AccessStore.ts`; component `ViewOnlyBadge` trong `webui/ui`; tự cập nhật khi đổi company (đã có `useAccess` / `subscribe`).
- **Không** áp cho từng dòng (V4: dòng chỉ hiện readonly như thường).
- Test: vitest `isViewOnly` (VIEW only ⇒ true; có WRITE hoặc DELETE ⇒ false; app cha nhiều con).

### 8.2 Mức dữ liệu tự tính / Computed data level (V3, V9)
| Base class | Mức | `inScope(row, s)` |
|---|---|---|
| `PersistableEntity` (không `company_id`) | `SYSTEM` | mọi scope ⇒ true (chỉ xét có / không op) |
| `CompanyEntity` | `COMPANY` | `OWN` ⇒ `created_by_account_id = me`; `DEPARTMENT` ⇒ như `OWN` (bảng không có phòng ban — chọn hẹp hơn cho an toàn, *assumption A-4*); `BRANCH` / `COMPANY` / `ORGANIZATION` ⇒ theo `company_id` |
| `OwnedEntity extends CompanyEntity` (+ `department_id`) | `OWNER` | `OWN` ⇒ người tạo; `DEPARTMENT` ⇒ `department_id` ∈ phòng tôi + phòng con; còn lại theo `company_id` |
- Ma trận role giữ đủ 5 mức cho mọi app (không cần biết mức của app); kết quả tự co theo mức của dòng. Không cần ánh xạ app → entity.
- `department_id` của `OwnedEntity` gán ở `@PrePersist` / service base lúc tạo = phòng của người tạo tại company đó; không sửa được qua API.
EN: the data level comes from the entity base class (`OwnedEntity` / `CompanyEntity` / `PersistableEntity`); nothing is declared or edited by hand; finer scopes collapse safely on company-level rows.

### 8.3 V6 mô tả lại — làm theo 2 bước hay 1 bước / one step or two
Quyền sửa / xoá có 2 lớp:
- **Lớp 1 — theo app (có / không)**: user có WRITE / DELETE trên app hay không → quyết định nút Tạo, form có sửa được không, nút Xoá. **Không** nhìn từng dòng. Backend đã kiểm tra lớp này (`RpcDispatcher`). Làm nhỏ: chỉ FE (helper + form readonly + ẩn nút) — khoảng ½ ngày.
- **Lớp 2 — theo dòng (scope)**: user có WRITE nhưng chỉ phạm vi `OWN` / `DEPARTMENT`… → dòng của người khác / phòng khác phải readonly và không xoá được. Cần `OwnedEntity` + `department_id`, `RowAccess`, cờ `_canEdit` / `_canDelete`, xoá nhiều trả `denied`, lọc search theo VIEW scope (= change `rbac-data-scope`). Việc lớn, nhiều bảng.
- **Câu hỏi V6**: làm **Lớp 1 ngay** (change nhỏ riêng), Lớp 2 sau trong `rbac-data-scope` — hay **gộp cả 2** làm một lần trong `rbac-data-scope`? *gợi ý: Lớp 1 ngay* (màn hiện tại hiện vẫn hiện nút Sửa cho người không có quyền, bấm mới báo `PERMISSION_DENIED`).

### 8.4 Tính quyền ở đâu: cờ trên record hay UI tự kiểm tra / Where to compute: flag on the record or UI check (dev hỏi 2026-12-11)

| Câu hỏi | Ai trả lời được | Đặt ở |
|---|---|---|
| Có quyền WRITE / DELETE trên app không? (Tạo mới, badge, ẩn nút toàn màn) | UI — đã có `AccessStore` (`getMyAccess`), không phụ thuộc dòng | **UI kiểm tra khi render** |
| Mức cột (HIDDEN / MASKED / READ / WRITE) | UI — theo app, không phụ thuộc dòng | **UI** (`AccessStore.apps[app].fields`) |
| Dòng **này** sửa / xoá được không? (scope OWN / DEPARTMENT / company + trạng thái nghiệp vụ) | Chỉ BE — cần `created_by_account_id`, cây phòng ban, cây công ty, trạng thái chốt / khoá | **Cờ trên record do BE tính**: `canEdit`, `canDelete` |

Vì sao không để UI tự tính phần theo dòng / why not compute rows on the UI:
- UI không có cây phòng ban / cây công ty / trạng thái nghiệp vụ ⇒ phải tải thêm và **chép lại logic BE** → dễ lệch.
- BE tính trong cùng câu SQL search (`CASE WHEN <điều kiện scope> AND <trạng thái> THEN TRUE ELSE FALSE END AS "canEdit"`) ⇒ không thêm truy vấn.
- Salesforce cũng trả cờ theo record (`UserRecordAccess.HasEditAccess` / `HasDeleteAccess`) để UI quyết định.

Vì sao **2 cờ** `canEdit` + `canDelete` thay vì 1 `isEditor`: scope write và delete khác nhau (vd sửa `DEPARTMENT`, xoá chỉ `OWN`); V5 xoá nhiều cần biết riêng dòng nào xoá được.

Dù cờ thế nào, **BE vẫn kiểm tra lại khi save / delete** (OWASP A01 Broken Access Control: không dựa vào kiểm tra phía client). Cờ chỉ để UI hiển thị.

Cách dùng ở UI / UI usage:
```ts
// webui/ui — helper chung
rowAccess(row, app) = {
  canEdit:   row.canEdit   ?? AccessStore.can(app, 'WRITE'),   // API chưa trả cờ ⇒ rơi về theo app
  canDelete: row.canDelete ?? AccessStore.can(app, 'DELETE'),
}
// Form:  readOnly = !rowAccess(row, app).canEdit ; field editable = !readOnly && level === 'WRITE'
// List:  dòng canEdit = false ⇒ readonly như thường (V4); chọn xoá ⇒ chỉ dòng canDelete (V5)
// Tạo mới: AccessStore.can(app, 'WRITE')  (dòng mới chưa có cờ)
```
- Đổi company ⇒ list tải lại ⇒ cờ mới. Bảng mức `SYSTEM` (không scope) ⇒ BE có thể không trả cờ, UI rơi về theo app.

**Liên hệ V6**: Lớp 1 = phần "UI kiểm tra" (làm được ngay); Lớp 2 = phần "cờ trên record" (cần `RowAccess` + SQL, thuộc `rbac-data-scope`). Helper `rowAccess` viết một lần, Lớp 1 dùng nhánh fallback, Lớp 2 chỉ cần BE bắt đầu trả cờ — UI không phải sửa lại.
EN: app-level checks and column levels are evaluated by the UI from `AccessStore`; per-row edit / delete is computed by the backend as `canEdit` / `canDelete` flags on each record; the backend re-checks on save / delete; one UI helper serves both phases.

### 8.5 Vị trí trong code / Where it lives (dev hỏi 2026-12-11)
| Phần | File (`webui/ui/src/…`) | Việc |
|---|---|---|
| Helper | `app/access/rowAccess.ts` (**mới**, cạnh `AccessStore.ts`; export qua `app/access/index.ts`) | hàm thuần `rowAccess(row, app)` |
| App của trang | `app/PageContext.ts` + host `layout/AppPage.tsx` | khi mở trang, gán `app` của `AppChild` vào page context → `pageContext.getApp()`; màn không phải khai báo lại |
| Form | `entity/EntityEditor.tsx` (~dòng 272–282, đang có `readOnly` + `{!readOnly && this.renderFooter()}`) | `readOnly = props.readOnly ∨ ¬rowAccess(bean, app).canEdit`; nút Xoá trong footer theo `canDelete` |
| Danh sách | `entity/DbEntityList.tsx` | nút Tạo mới theo `AccessStore.can(app,'WRITE')`; mở dòng → editor nhận cờ dòng; xoá nhiều → lọc `canDelete`, báo dòng bị từ chối (V5) |
| Bảng con trong form | `entity/EntityListEditor.tsx` (`isEditable() = !readOnly`) | không đổi — nhận `readOnly` từ form cha |
| Màn tự viết | vd `tms/src/settings/security/CompanyUserPage.tsx` (`canWrite` = `AccessStore.can(...)`) | màn đặc thù gọi `AccessStore` / `rowAccess` trực tiếp |
Màn thường (kế thừa `DbEntityList` / `EntityEditor`) **không** phải gọi gì — base class lo.
EN: a new helper beside `AccessStore`; the page's app id comes from `PageContext`; `EntityEditor` and `DbEntityList` base classes apply it so ordinary screens need no code.

Nguồn / Sources: [Salesforce UserRecordAccess](https://developer.salesforce.com/docs/atlas.en-us.object_reference.meta/object_reference/sforce_api_objects_userrecordaccess.htm), [OWASP Top 10 A01:2021 Broken Access Control](https://owasp.org/Top10/A01_2021-Broken_Access_Control/).

## 6. Assumption
- A-1 BE vẫn là nơi quyết định; cờ FE chỉ để ẩn / mờ nút.
- A-2 Trạng thái nghiệp vụ (đã chốt / khoá) tách khỏi RBAC, chỉ gộp ở FE khi quyết định nút.
- A-4 (§8.2) Scope `DEPARTMENT` trên dòng mức `COMPANY` (không có phòng ban) co về `OWN` (an toàn, hẹp hơn) — dev có thể đổi thành `BRANCH`.
- A-5 (V1) App `PUBLIC` không cấp WRITE / DELETE / PRINT / EXPORT cho ai (kể cả platform admin); sửa nội dung qua app `ASSIGNED` khác.
- A-3 Platform admin đi qua cùng công thức với role builtin `PLATFORM_ADMIN` (scope `ORGANIZATION`) — xem `rbac-builtin-admin.md`.

## 9. Work breakdown (dev duyệt code 2026-12-11)

Nhánh `ai/rbac-access-ui` (tách từ `ai/rbac-builtin-admin` — cần role builtin để admin không bị khoá). Worktree tạm trong scratchpad.

| WP | Mục tiêu | File sở hữu | Đợt | Phụ thuộc |
|---|---|---|---|---|
| WP0 | Hợp đồng: changeset `security_app.visibility`, `AppVisibility`, `AppDefinition.visibility`, `AppInfo.visibility`, `RpcShared`, `@RpcMethod.shared`, `AppOp.NONE` (mặc định), `RbacSettings` (`of1.rbac.enforce-app-access`), `MyAccess` / `UserSession.enforced`, config | các file trên + `release/.../application*.yaml` | 0 (AI) | — |
| WP1 | BE logic: `AppCatalogSync` (ghi visibility, kiểm tra app / shared / op / LOOKUP), `AccessLoader` (PUBLIC), `RoleRules` (`ROLE_APP_INVALID`), `RpcDispatcher` (switch + would-deny log + read-only transaction) | các class đó + test của chúng + `ReadOnlyRpcIT` | 1 | WP0 |
| WP2 | Gắn `app` / `op` / `shared` cho mọi `@RpcMethod` (core + tms), `CoreApps` hằng số, `DemoApps` (`demo.showcase`) | service còn lại (trừ 4 service security) + test coverage không cần DB | 1 | WP0 |
| WP3 | FE `webui/ui`: `rowAccess`, `isViewOnly`, `ViewOnlyBadge`, `AccessStore.enforced`, `SessionStore`, `PageContext.getApp()`, `EntityEditor`, `DbEntityList`, `RoleMatrix` khoá PUBLIC | `webui/ui/src/**` | 1 | WP0 |
| WP4 | FE `webui/host` + `webui/tms`: `AppPage` đặt app + badge tiêu đề, `AppGrid` / `Sidebar` badge, xoá 9 tile mẫu (L4), gắn `app` mọi trang trong registry, test registry | `webui/host/src/**`, `webui/tms/src/Init.tsx` + register | 2 | WP3 |
| R | Tích hợp + test toàn bộ + review độc lập | — | 3 | tất cả |

- Số agent: đợt 1 = 3, đợt 2 = 1, review = 1 ⇒ tối đa 3 agent cùng lúc (+1 review).
- Rủi ro: DB Postgres local dùng chung → chỉ WP1 chạy IT có DB trong đợt 1; WP2 chỉ compile + test không DB; xung đột merge thấp (file tách riêng).
- Giả định (assumption): công tắc mặc định `false`, profile `dev` = `true` để dev thấy phân quyền khi test (phản hồi dev 2026-12-11 "chưa thấy phân quyền app hoạt động").
- Sửa inventory: `FleetApps` (`fleet.vehicle` / `fleet.transporter` / `fleet.gps`) đã có trong catalog từ change `rbac` — chỉ RPC chưa gắn.
