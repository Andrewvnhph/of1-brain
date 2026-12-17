# rbac-field — Áp quyền nhóm cột (field group) vào dữ liệu, list và form

> TODO `brainstorms/of1-tmsv2/rbac.md` (dev 2026-12-15): review `rbac-field-review.md` → dev trả lời R1–R7.
> Nền: thiết kế `rbac.md` §16 + Q27 (4 mức `HIDDEN < MASKED < READ < WRITE`, khai báo theo app, mặc định HIDDEN).

## 1. Quyết định của dev (2026-12-15)
| # | Dev | Chốt |
|---|---|---|
| R1 | ok | Khai báo nhóm cột cho app ⇒ changeset dữ liệu cấp sẵn **READ** (role có Sửa app ⇒ **WRITE**) cho mọi role đang có app đó — không ai mất cột khi deploy |
| R2 | "cần chiến lược để đảm bảo người dùng chọn đúng các field trong List Config" | §3.2 |
| R3 | che một phần, tính sau `queryForListCamel` | §3.3 |
| R4 | ok | xử lý tập trung sau `queryForListCamel` (§3.3) |
| R5 | DbEntityList có cơ chế bỏ / ẩn cột không có quyền; **save list không được update cột đó, chỉ update khi có quyền WRITE trên cột** | §3.4, §3.5 |
| R6 | chưa hiểu | R6 = phía **backend** khi client gửi lên cột không được sửa ⇒ **bỏ qua, giữ giá trị cũ**. Đây chính là ý "save không được update" của R5 ⇒ **gộp R5 + R6** (§3.5) |
| R7 | ok | bắt đầu `fleet.transporter` (CCCD, SĐT), sau là doanh thu / chi phí của `tms.bill` / `tms.trip` |

## 2. Nghiên cứu / Research
| Hệ thống | Cơ chế | Nguồn |
|---|---|---|
| Dataverse / Dynamics 365 | Column security profile: quyền **Read / Create / Update** riêng từng cột; **masking rule** chạy phía server (vd chỉ hiện 4 số cuối), có quyền "Read unmasked"; không có quyền ⇒ ô hiện khoá | [Column-level security](https://learn.microsoft.com/power-platform/admin/field-level-security), [Dev: column-level security](https://learn.microsoft.com/power-apps/developer/data-platform/column-level-security), [Data protection in Dataverse](https://www.microsoft.com/en-us/power-platform/blog/2025/08/07/data-protection-in-dataverse/) |
| Salesforce | Field-level security Hidden / Read-only / Edit; cột hidden **không trả về** trong query; cột read-only **không update được qua API** | [Factors that affect data access](https://developer.salesforce.com/docs/atlas.en-us.object_reference.meta/object_reference/obj_ref_data_access.htm) |
| Odoo | Thuộc tính `groups` trên field: user ngoài nhóm ⇒ field **bị bỏ khỏi view và `fields_get`**, đọc / ghi trực tiếp ⇒ lỗi | [Security in Odoo — field access](https://www.odoo.com/documentation/12.0/developer/reference/security.html) |

Chung: **thực thi ở server** (UI chỉ phản ánh), cột ẩn **không có trong dữ liệu trả về và không có trong danh sách cột**, cột không được sửa **không ghi được**.
Khác ta: Salesforce / Odoo **báo lỗi** khi ghi cột cấm; ta **bỏ qua, giữ giá trị cũ** (R5) vì list lưu cả dòng (cột che `090****123` sẽ quay về).

## 3. Thiết kế

### 3.1 Khai báo (backend, theo app)
```java
AppDefinition.of("fleet.transporter", "Tài xế")
  .withFieldGroup("pii", "Thông tin cá nhân", List.of("identificationNo", "phoneNumber"), Mask.PARTIAL)
```
- **Tên cột = khoá camelCase mà `queryForListCamel` trả về = tên field của entity / DTO = `name` của cột VGrid.** Một tên dùng xuyên suốt.
- `Mask` theo nhóm: `PARTIAL` (giữ 3 đầu + 3 cuối, giữa `*`; chuỗi ≤ 6 ký tự ⇒ `***`), `FULL` (`***`). Số tiền dùng `FULL`.

### 3.2 R2 — đảm bảo chọn đúng cột (dev khai báo + người dùng cấu hình list)
1. **Dev khai báo đúng tên** (fail-fast):
   - Test chặn mỗi app có nhóm cột: chạy SQL search của app (`LIMIT 0`, lấy metadata cột → camelCase) và entity của app (thuộc tính) ⇒ mọi cột khai báo phải có ở **cả hai**; sai ⇒ test đỏ.
   - App khai báo SQL search + entity trong `AppDefinition` (`.searchSql(..)`, `.entity(..)`) để test tự quét.
2. **List Config phía người dùng chỉ thấy cột được phép**: cột HIDDEN bị **xoá khỏi cấu hình VGrid** (không chỉ ẩn) ⇒ không xuất hiện trong **Cols** (chọn cột), **Views**, **Find col**, **Favs** đã lưu, **bộ lọc / sắp xếp**. Favorite / view cũ có cột đó ⇒ bỏ qua cột khi áp.
3. **Client biết cột nào thuộc nhóm nào**: phiên (`getSession`) trả thêm `fieldColumns: { app: { group: [cột…] } }` cạnh `fields` (mức).

### 3.3 R3 / R4 — che dữ liệu sau `queryForListCamel` (backend, tập trung)
- Một chỗ: `FieldAccessFilter.apply(app, access, rows)` — HIDDEN ⇒ **xoá khoá**; MASKED ⇒ thay giá trị bằng `mask(value)`; READ / WRITE ⇒ giữ.
- Gọi **tự động trong `RpcDispatcher`** sau khi hàm `@RpcMethod(app = X)` trả kết quả, nếu app X có nhóm cột: kết quả `List<Map>` / `Map` xử lý trực tiếp; entity / record ⇒ đổi sang JSON tree rồi xử lý ⇒ áp cho search, getById, export, mọi hàm của app mà **không phải nhớ gọi**.
- Tìm kiếm: cột HIDDEN / MASKED **bị bỏ khỏi điều kiện tìm / lọc / sắp xếp** (tránh dò giá trị, vd gõ số CCCD để xem có dòng nào khớp) — `SqlQueryParams` bỏ filter / sort theo cột đó; ô tìm chung truyền danh sách cột được tìm.

### 3.4 R5 — DbEntityList / form phía client
| Mức | List (VGrid) | Form |
|---|---|---|
| HIDDEN | **xoá cột** khỏi config (không có trong Cols / Views / Favs / filter) | không vẽ field |
| MASKED | hiện giá trị đã che, **không sửa** | chỉ xem |
| READ | hiện, **không sửa** | chỉ xem |
| WRITE | sửa được (nếu có quyền Sửa app) | sửa được |
- HIDDEN = **xoá khỏi `record.fields`** (dev 2026-12-15 chọn xoá, không chỉ ẩn): không có trong Cols / Views / Find col / Favs / lọc / sắp xếp / export; View / Fav đã lưu có cột đó ⇒ bỏ qua; quyền tải lại (F3) ⇒ tính lại config. `id` / `treeField` không bao giờ thuộc nhóm cột (test R2).
- Tự động trong `DbEntityList.applyAccess` / `EntityEditor` theo `pageContext.getApp()` + `fieldColumns` — màn hình không phải tự làm.
- Khi **lưu list**: client **chỉ gửi các cột WRITE** của dòng (bỏ cột MASKED / READ) — gọn và tránh gửi lại `090****123`.

### 3.5 R5 + R6 — backend khi lưu (nguồn chân lý) — dev 2026-12-15: dùng SQL search theo ids
- Trước khi gọi hàm `op = WRITE` của app có nhóm cột, `RpcDispatcher` (`FieldAccessGuard.protect`):
  1. lấy `id` của các bản ghi gửi lên (entity / mảng entity);
  2. chạy **SQL search của app** (`AppDefinition.searchSql`) với `ids` đó qua `queryForListCamel` (không qua bộ lọc che — gọi nội bộ;
     tham số `ids` + bỏ lọc trạng thái để lấy cả bản ghi đã lưu trữ);
  3. với mỗi cột mức < WRITE: **ghi đè giá trị gửi lên bằng giá trị trả về** (khoá camelCase = tên thuộc tính entity — quy ước R2);
     bản ghi mới (chưa có id) ⇒ để trống; id không tìm thấy ⇒ `NOT_FOUND`.
- Không báo lỗi khi client gửi cột cấm; một truy vấn cho cả lô (save list).
- Điều kiện: SQL search của app hỗ trợ tham số `ids` (`AND id IN (:ids)`) — test R2 kiểm luôn.
- Lý do giữ phía server dù client đã không gửi: client có thể bị sửa / gọi API trực tiếp.

### 3.6 R1 — triển khai không làm mất cột
- Changeset theo app khi khai báo nhóm mới: `INSERT security_role_field_group` mức READ (WRITE nếu role có `is_write` app đó) cho mọi role đang có app ⇒ hành vi như trước; admin hạ mức sau.

## 4. Chưa làm / ngoài phạm vi
- Quyền "xem không che" theo từng bản ghi (Dataverse *Read unmasked: one record*).
- Nhóm cột cho `tms.bill` / `tms.trip` (đợi các app đó có trong catalog).

## 5. Kết quả / Outcome — nhánh `ai/rbac-field` (`7a8b6cd`, chưa push)
- WP0 `bf20493` (hợp đồng, nhóm `pii` tài xế, changeset R1), WP1 `c74be1a` (FieldAccessFilter / FieldAccessGuard trong
  `RpcDispatcher`, `searchPii`, `TransporterSearchSql` theo `ids`, kiểm tên cột R2 qua metadata JDBC), WP2 `c863095`
  (`fieldLevel`, `applyFieldAccess`, `writableRow`, editor, picker tài xế dùng app `fleet.transporter`).
- Review độc lập: 0 CRITICAL / HIGH. Đã sửa `7a8b6cd`: M1 (override cũng giữ `pii` — changeset `20261215120100`), M2 (dữ liệu
  dạng Map khi ghi ⇒ fail-closed), L2 (`COMPANY_REQUIRED`), L5 (cột trả lại ⇒ tải lại dòng).
- Còn lại (cho app có nhóm cột tiếp theo): M3 kết quả lồng / PRINT / EXPORT phải tự áp; M4 tên filter khác tên cột; L1 đọc bản cũ
  ngoài transaction; L3 kiểu ngày / số / NOT NULL khi khôi phục; L4 lỗi nội bộ lộ chi tiết; L6 favorite cũ giữ cột ẩn; L7 editor mở từ trang khác.
- Test: core 493 (3 lỗi cũ Geo/Location), FE ui 504/505 (EntityListEditor chập chờn), tms 282/282, tsc mốc.
  **Backend module tms chưa chạy được** vì DB dev có changeset `20261215160000-partner-self-and-vehicle-owner` của nhánh khác
  (`owner_partner_id` NOT NULL); `TransporterFieldAccessIT` (14) xanh trước đó.

## 6. Đề xuất v2 — nhóm cột do người dùng tạo (dev 2026-12-15) / user-defined field groups

**Yêu cầu dev:** "Nhóm cột nên được user tự tạo với các lựa chọn trong phạm vi các cột trong bảng" — thay cho khai báo cứng
`withFieldGroup(...)` trong `AppDefinition`. EN: admins create field groups by picking from the table's columns; no hardcoding.

### 6.1 Nghiên cứu / Research
| Hệ thống | Cách làm | Ghi chú |
|---|---|---|
| Dataverse (D365) | Admin bật "Enable column security" trên cột trong maker UI; tạo **Column security profile** (Admin center) chọn cột + Read / Create / Update; gán user / team. Một số cột hệ thống không bật được. Cột vừa bật bảo mật ⇒ chỉ System Admin thấy cho tới khi cấp profile. | Cấu hình hoàn toàn bằng dữ liệu, không code. [field-level-security](https://learn.microsoft.com/power-platform/admin/field-level-security), [set-up-security-permissions-field](https://learn.microsoft.com/power-platform/admin/set-up-security-permissions-field) |
| Salesforce | Admin đặt Field-Level Security từng field cho profile / permission set (Object Manager → field → Set Field-Level Security). FLS thắng page layout. | Theo từng field, không có "nhóm"; [Trailhead data_security_fields](https://trailhead.salesforce.com/content/learn/modules/data_security/data_security_fields), [FieldPermissions](https://developer.salesforce.com/docs/atlas.en-us.object_reference.meta/object_reference/sforce_api_objects_fieldpermissions.htm) |
| Odoo | `groups=` trên field trong code Python. | Cứng trong code — chính là cách hiện tại mà dev muốn bỏ. |

Chọn: kiểu Dataverse (nhóm cột = dữ liệu do admin tạo, cột chọn từ danh sách cột bảo mật được của bảng).

### 6.2 Thiết kế
- **Code chỉ khai báo "bảng có thể bảo mật cột":** `AppDefinition.withSearch(sql, entity)` giữ nguyên (cần cho che kết quả + khôi phục khi lưu). Bỏ `withFieldGroup` và đồng bộ nhóm từ code.
- **Danh sách cột được chọn** = cột trả về bởi SQL search của app (JDBC metadata, `columnsCamel`) ∩ thuộc tính entity, trừ cột hệ thống
  (`id`, `version`, `companyId`, `storageState`, `created*`, `modified*`, khoá tham chiếu `*Id`). Tính một lần khi khởi động, cache.
  ⇒ R2 tự đảm bảo: người dùng chỉ chọn được cột thật sự có trong kết quả và trong entity; BE kiểm lại khi lưu nhóm.
- **Bảng `security_field_group`** giữ nguyên (đã có `app_id, code, label, columns`); thêm `mask` (PARTIAL / FULL). Nhóm toàn hệ thống
  (không theo công ty) ⇒ **chỉ PLATFORM_ADMIN tạo / sửa nhóm**; admin công ty chỉ chọn mức HIDDEN / MASKED / READ / WRITE trong role
  (như hiện nay). Một cột chỉ thuộc **tối đa 1 nhóm** của app (đơn giản, giống Dataverse bảo mật theo từng cột).
- **Tạo nhóm không làm mất dữ liệu (R1 giữ nguyên):** khi tạo nhóm / thêm cột, BE cấp sẵn cho mọi role + override đang có app đó:
  WRITE nếu được sửa app, ngược lại READ — admin hạ xuống sau. (Khác Dataverse, nơi bật bảo mật ⇒ ẩn ngay với mọi người.)
  Xoá nhóm ⇒ `deprecated`/xoá mềm, cột trở lại tự do.
- **Runtime:** `FieldAccessGuard.fieldApp` / filter đọc nhóm từ DB (cache, xoá cache khi lưu nhóm) thay vì `AppCatalogProvider`.
- **UI:** trong màn App (Bảo mật → Ứng dụng), tab "Nhóm cột": list nhóm (DbEntityList) + popup sửa: tên, kiểu che, chọn cột (checkbox từ
  danh sách 6.2). Ma trận role giữ cột mức theo nhóm như hiện tại.
- **Dữ liệu cũ:** nhóm `fleet.transporter#pii` đã ở DB (changeset) ⇒ giữ, chỉ bỏ dòng `withFieldGroup` trong `FleetApps`.

### 6.3 Giả định cần dev xác nhận
- A1: chỉ PLATFORM_ADMIN quản lý nhóm cột (nhóm dùng chung mọi công ty).
- A2: một cột chỉ thuộc 1 nhóm.
- A3: tạo nhóm ⇒ cấp sẵn READ / WRITE theo quyền app (không ẩn ngay).
- A4: làm trên nhánh mới `ai/rbac-field-groups` tách từ `ai/rbac-field` (MR !12 chưa merge) hay thêm commit vào MR !12.

### 6.4 Kết quả v2 / Outcome (dev 2026-12-15: A1–A3 ok, code trên `ai/rbac-field`)
- WP0 `dd33b63` (cột `mask`, hợp đồng `FieldGroupService`), WP4 `2b1309d` (backend: `FieldGroupCatalog` từ DB, cột chọn được,
  `FieldGroupService`, sync không còn quản nhóm, `restrictedColumns` + `SqlBuilder.ALLOWED` thay `searchPii`), WP5 `af19735`
  (trang Quản trị › Nhóm cột + popup), sửa review `f38cdd0`. Nhánh `ai/rbac-field` = `f38cdd0`, **chưa push**.
- Khác thiết kế: trang "Nhóm cột" là mục riêng trong Quản trị (chưa có màn Ứng dụng); `FieldGroupService` nhận thêm `ClientContext`;
  từ khoá tìm mà mọi cột tìm được đều bị cấm ⇒ không ra dòng nào (trước: `()` lỗi SQL); cột `*Id` vẫn chọn được (chưa loại).
- Review độc lập v2: 0 CRITICAL; đã sửa H1 (cache 60 s cho nhiều máy chủ), M2 (override giữ mức + mặc định READ/WRITE), M3 (role giữ
  mức nhóm không gửi), M4 (app PUBLIC không có nhóm), M5 (cột lệch bị bỏ khi nạp + bỏ tick được), L1 (bắt buộc version).
- Còn lại: M1 DB mới tinh không có nhóm `pii` (nhóm giờ là dữ liệu do admin tạo — tạo lại trên môi trường mới); M6 `ALLOWED` dựa vào
  tên cột (biểu thức có alias / hàm sẽ không bị loại — cần test mỗi app khi thêm app bảo mật được); L2 2 người lưu cùng lúc có thể
  cho 1 cột vào 2 nhóm; L3 `securableApps` chung 1 transaction; L4 cột `*Id`; L5 `ORDER BY` cố định lộ thứ tự cột bị ẩn.
- Test: core 514 (3 lỗi cũ Geo/Location), FE tms 308 / ui 505, tsc mốc. Backend module tms chưa chạy được (DB dev có changeset
  `owner_partner_id` của nhánh khác).

### 6.5 Chọn cột bằng list + chỉ describe SQL (dev 2026-12-16, `1902f71`)
- Vẫn tính cột từ SQL search ∩ entity (dev giữ hướng cũ, không khai báo cột trong code).
- Popup Nhóm cột: thay các ô tick bằng `DbEntityList` trong bộ nhớ (`FieldGroupColumnList`): Chọn / Cột / Thuộc nhóm / Ghi chú,
  ô lọc của toolbar, cột đã chọn lên đầu; cột thuộc nhóm khác không chọn được; cột bảng không còn ⇒ ghi chú, bỏ chọn được.
- `SqlQueryManager.columnsCamel` đọc tên cột bằng `PreparedStatement.getMetaData()` (Parse / Describe), không chạy SQL — test
  `SqlQueryManagerDescribeIT` dùng SQL chia cho 0 khi chạy, describe vẫn ra cột.

## 7. Đề xuất v3 — chặn ghi theo entity lúc flush (dev 2026-12-16: "saveTransporters không scale khi query join nhiều bảng và lưu cả bảng join")

### 7.1 Vấn đề của cách hiện tại (`FieldAccessGuard.protect`)
1. **Đọc 2 lần**: `protect` chạy SQL search của app theo `ids` (kéo theo mọi JOIN của SQL đó) chỉ để lấy vài cột của bảng chính;
   sau đó `TransporterLogic.saveAll` lại `findByIdAndCompanyId` từng dòng. SQL càng nhiều JOIN càng tốn, dù chỉ cần cột của 1 bảng.
2. **Chỉ bảo vệ `app.entity` / `entity[]` ở tham số trên cùng**: payload nhiều bảng (bill + chuyến + xe / tài xế, DTO lồng, list con)
   thì entity lồng không được gom ⇒ không được bảo vệ; tham số dạng Map thì bị từ chối (M2) ⇒ hoặc lọt, hoặc không lưu được.
3. **Khớp theo key kết quả SQL = tên thuộc tính entity**: cột của bảng JOIN mang alias / thuộc entity khác ⇒ không khôi phục được;
   đổi kiểu qua chuỗi ngày dạng compact ⇒ dễ sai (L3).
4. **Mức quyền lấy theo app của RPC** (`@RpcMethod(app)`): khi app Bill lưu dữ liệu tài xế, nhóm `pii` của `fleet.transporter`
   không áp ⇒ đường ghi đè vòng qua app khác.

### 7.2 Nghiên cứu
| Hệ thống | Chặn ghi ở đâu | Nguồn |
|---|---|---|
| Odoo | ORM `write()` theo từng field của model (`groups`), ghi field bị cấm ⇒ AccessError — mọi model được ghi đều bị kiểm, không phụ thuộc query | [Security in Odoo](https://www.odoo.com/documentation/12.0/developer/reference/security.html) |
| Salesforce | `Security.stripInaccessible(AccessType.UPDATABLE, records)` bỏ các field không được sửa khỏi từng record trước DML (theo object, cả list) | [stripInaccessible](https://developer.salesforce.com/docs/atlas.en-us.apexcode.meta/apexcode/apex_classes_with_security_stripInaccessible.htm) |
| Dataverse | Column security gắn với cột của bảng, nền tảng áp cho mọi Create / Update | [field-level-security](https://learn.microsoft.com/power-platform/admin/field-level-security) |
| Hibernate | `Interceptor.onFlushDirty(entity, id, currentState, previousState, propertyNames, types)` — sửa `currentState` rồi trả true; sửa entity trong `PreUpdateEventListener` được báo là không ăn (forum) ⇒ cần spike | [PreUpdateEvent](https://docs.hibernate.org/orm/6.6/javadocs/org/hibernate/event/spi/PreUpdateEvent.html), [forum](https://forum.hibernate.org/viewtopic.php?p=2270378) — `unverified` cho bản Hibernate đang dùng |

### 7.3 Thiết kế đề xuất
- **Nhóm cột thuộc bảng (entity) của app sở hữu**; mức quyền áp theo app sở hữu bảng đó, bất kể RPC của app nào đang lưu.
- **Chặn ở Hibernate flush** (`FieldAccessInterceptor`): entity thuộc bảng có nhóm cột, cột có mức < WRITE với người gọi ⇒
  update: đặt lại `currentState[i] = previousState[i]` (và giá trị trên entity); insert: cột bị cấm = null. Không thêm query nào
  (dùng snapshot Hibernate đã có), áp cho mọi bảng, cascade, list con, DTO được logic chép vào entity.
- Chỉ chạy khi có `ClientContext` của 1 lời gọi RPC; việc hệ thống (job, migration, cập nhật dẫn xuất) không bị chặn.
- Bỏ `FieldAccessGuard.protect` + kiểm M2; phía đọc (`FieldAccessFilter`, `restrictParams`) giữ nguyên.
- Giới hạn: update hàng loạt JPQL / native / `jdbc.update` không qua interceptor ⇒ rule backend: dữ liệu từ client phải ghi qua entity.
- Spike trước: test `onFlushDirty` sửa `currentState` có ra SQL đúng không với Hibernate của repo.

### 7.4 So sánh các hướng chặn ghi (dev 2026-12-16 yêu cầu phân tích từng hướng để chốt)
| | A. Hiện tại: đọc SQL search theo ids, khôi phục trên tham số | B. Đọc entity qua JPA, duyệt cây tham số | C. Bỏ field khi Jackson đọc request | D. Hibernate interceptor lúc flush | E. Helper chép cột trong logic | F. Trigger PostgreSQL |
|---|---|---|---|---|---|---|
| Nhiều bảng / JOIN / list con | ✗ chỉ entity trên cùng | ~ entity lồng được, DTO thì không | ~ chỉ class có map cột | ✓ mọi entity được ghi | ✓ nếu dev gọi đủ | ✓ mọi đường ghi |
| DTO khác entity (request riêng) | ✗ | ✗ | ✗ cần map DTO→cột | ✓ (sau khi logic chép sang entity) | ✓ | ✓ |
| Lưu từ app khác (Bill lưu tài xế) | ✗ theo app của RPC | ✓ nếu theo bảng | ✓ nếu theo bảng | ✓ theo bảng | ✓ | ✓ |
| Update hàng loạt JPQL / native | — | ✗ | ✗ | ✗ | ✗ | ✓ |
| Query thêm | 1 SQL search (JOIN) / lần lưu | 1 `findAll(ids)` / bảng | 0 | 0 (snapshot Hibernate) | 0 (logic đã load) | 0 (trigger) |
| Logic hiện tại (chép mọi field) | giữ | giữ | phải đổi sang "null = không gửi" | giữ | phải sửa từng logic | giữ |
| Kiểu dữ liệu | lệch (chuỗi ngày compact) | đúng | đúng | đúng | đúng | đúng |
| Khi quên / cấu hình sai | fail-closed (M2) | fail-open với DTO | fail-open | fail-open nếu chưa đăng ký (test khởi động) | fail-open nếu dev quên | fail-open nếu chưa gắn trigger |
| Độ phức tạp | có rồi | TB | TB + refactor logic | TB, cần spike Hibernate | thấp hạ tầng, cao bảo trì | cao (DB, session var, entity trả về lệch DB) |
| Ước lượng | 0 | ~1 ngày | ~2 ngày | ~1 ngày + spike | ~½ ngày + mỗi module | ~2–3 ngày |
| Giống | — | Salesforce `stripInaccessible` (trước DML) | Salesforce strip | Odoo ORM `write()`, Dataverse nền tảng | Salesforce `isUpdateable()` tay | — |

Khuyến nghị: **D** (+ rule backend: dữ liệu client ghi qua entity, không qua update hàng loạt). F chỉ khi sau này có ghi hàng loạt dữ liệu từ client.

### 7.5 Hướng A' (dev 2026-12-16): lưu nhận DTO của chính search đó, logic map DTO → entity
- Mỗi màn có 1 **DTO dòng** = đúng các cột SQL search trả về (cả cột JOIN), đăng ký `DTO ↔ (app, searchSql)`.
- RPC lưu nhận `Dto[]` (và list con là DTO đã đăng ký); chặn ở cổng vào (①) như A: đọc SQL search theo `ids`, ghi đè cột < WRITE lên DTO.
  Key kết quả = thuộc tính DTO ⇒ khớp 100%, kể cả cột JOIN; đổi kiểu bằng cùng Jackson như khi client gửi ⇒ hết lệch ngày (L3).
- Logic map DTO → entity; **rule: cột JOIN chỉ đọc** (logic chỉ map cột của bảng mình + khoá ngoại) ⇒ app khác không ghi được cột bảng khác.
- Vì DTO đã sạch từ cổng vào, logic ghi kiểu gì cũng an toàn (kể cả JPQL / `jdbc.update` hàng loạt) — hơn D.
- Giá: 1 query search theo `ids` / loại DTO / lần lưu (theo id, có LIMIT); phải định nghĩa DTO + map cho mỗi màn; đổi chữ ký `saveTransporters`.
- Điều kiện đúng: test guard — mọi `op = WRITE` của app có nhóm cột chỉ nhận DTO đã đăng ký (hoặc id); DTO lồng phải đăng ký.

### 7.6 Key SQL không khớp tên thuộc tính entity (dev 2026-12-16)
- Nhóm cột lưu **thuộc tính entity** (= cột bảng, phía ghi D dùng). Phía đọc cần **key kết quả SQL** ⇒ cần map key ↔ (bảng, cột).
- Đề xuất: lấy **cột gốc** của mỗi key từ metadata PgJDBC (`PGResultSetMetaData.getBaseTableName / getBaseColumnName`, có ngay khi
  describe): `t.phone_number AS mobile` ⇒ key `mobile` → `tms_fleet_transporter.phone_number` → JPA metamodel → `Transporter.phoneNumber`.
  Áp cho mọi SQL (cả SQL của app khác JOIN sang, vd Bill `transporterPhone`) ⇒ che / ẩn theo bảng ở phía đọc. `unverified` khi describe-only ⇒ spike.
- Key là biểu thức (`concat(...)`, `coalesce`, hàm) không có cột gốc ⇒ không tự bảo vệ được: rule — dữ liệu nhạy cảm không đưa ra qua
  biểu thức; hoặc khai báo tay `.withColumnSource("key", Entity.class, "property")`.
- Nguồn: [PGResultSetMetaData](https://jdbc.postgresql.org/documentation/publicapi/org/postgresql/PGResultSetMetaData.html),
  [pgjdbc list: alias vs base name](https://www.postgresql.org/message-id/Pine.BSO.4.56.0508091748200.13635@leary.csoft.net).

### 7.7 SQL JOIN nhiều bảng — phân quyền và chặn theo từng lớp (dev 2026-12-16; case alias trong ô tìm kiếm: chưa tính)
Nguyên tắc: **bảng chính theo app của màn; dữ liệu nhạy cảm của bảng JOIN theo app sở hữu bảng đó** (Dataverse / Salesforce: bảo mật gắn với bảng, áp ở mọi nơi).

| Lớp | Bảng chính (vd Bill) | Bảng JOIN (vd tài xế, xe, đối tác) |
|---|---|---|
| Gọi RPC | `@RpcMethod(app = BILL, op)` | — (không kiểm riêng khi đọc) |
| Dòng nào được thấy | phạm vi Xem của BILL (change `rbac-data-scope`) | không lọc: là thuộc tính của dòng bill |
| Cột thường | thấy | thấy (theo quyền xem bill) |
| Cột trong nhóm | mức của BILL | **mức của app sở hữu bảng** (không có role ở app đó ⇒ HIDDEN) |
| Lọc / sắp xếp | bỏ trên key bị cấm | key → cột gốc (metadata) → bỏ nếu bị cấm |
| Ghi | BILL WRITE + D theo nhóm của BILL | D theo nhóm app sở hữu; **chốt: có bắt WRITE của app sở hữu không** |

Thực hiện phía đọc: mỗi SQL được describe 1 lần (cache) ⇒ bảng `key → (bảng, cột) → entity → app sở hữu → nhóm`; mỗi lần trả kết quả
lấy mức của người gọi ở từng app sở hữu ⇒ tập key ẩn / che ⇒ `FieldAccessFilter` + `restrictParams` như hiện tại.

## 8. Đề xuất v3 (dev 2026-12-16): bảo mật cột theo entity, cấu hình độc lập với app
Ý dev: entity đăng ký bảo mật được cấu hình riêng, không gắn app ⇒ mọi app JOIN bảng đó dùng chung 1 rule.

| | Hiện tại (theo app) | v3 (theo entity) |
|---|---|---|
| Khai báo | `AppDefinition.withSearch(sql, Entity)` | `@SecuredEntity(code, label)` trên entity (hoặc provider) → bảng `security_entity` |
| Cột chọn được | cột SQL ∩ thuộc tính entity | thuộc tính entity (JPA metamodel) − cột hệ thống − quan hệ; không cần SQL |
| Nhóm cột thuộc | app (`security_field_group.app_id`) | entity (`entity_id`) |
| Cấp mức | trong ma trận Role, theo dòng app | mục riêng "Bảo mật cột" trong Role / Override: nhóm của entity × mức |
| Đọc (che / ẩn) | key SQL của app | key → cột gốc (PgJDBC) → entity → nhóm, cho **mọi** SQL |
| Ghi | `FieldAccessGuard.protect` | D: interceptor theo entity |
| Mặc định khi role chưa cấp | HIDDEN + cấp sẵn theo role có app (A3) | **cần chốt**: HIDDEN, hoặc "mức mặc định" của nhóm |

Giống: Dataverse (column security profile gắn cột của bảng, độc lập app / form); Salesforce (FLS theo field của object trong
permission set, tách khỏi app / tab). Phải làm lại phần v2 đã merge: migration `app_id → entity_id`, trang Nhóm cột, ma trận Role,
`fieldColumns` của phiên, `FieldAccessFilter` theo cột gốc.

### 8.1 Quyết định (dev 2026-12-16)
1. Role chưa cấp mức cho nhóm ⇒ dùng **mức mặc định của nhóm** (admin chọn khi tạo, mặc định READ); role cấp riêng thì theo mức đã cấp
   (mức hiệu lực = max các mức được cấp; không có mức nào ⇒ mức mặc định của nhóm). Bỏ cấp sẵn A3 theo app.
2. Đăng ký entity bảo mật bằng annotation **`@SecuredEntity`** trên class entity.
3. Ghi bảng JOIN từ màn khác: **chỉ cần quyền Sửa của app màn đó + rule cột của entity** (không bắt quyền Sửa ở app sở hữu).
Đã chốt trước: chặn ghi bằng **D** (interceptor flush); đọc theo cột gốc PgJDBC cho mọi SQL; alias trong ô tìm kiếm chưa tính.
4. (a) Cập nhật bản ghi có sẵn, client gửi giá trị vào cột không được Sửa ⇒ **giữ giá trị cũ, lặng lẽ**; các cột / bảng khác vẫn lưu.
5. (b) Tạo mới mà cột không được Sửa **có giá trị** ⇒ **báo lỗi `FIELD_WRITE_DENIED` (entity, cột), không tạo**; để trống thì tạo được.

### 8.2 Thiết kế thực hiện v3
- **Đăng ký**: `@SecuredEntity(label)` trên entity; khởi động quét các entity có annotation ⇒ đồng bộ bảng `security_entity`
  (code = tên bảng, label, deprecated). Cột chọn được = thuộc tính cột của entity (JPA metamodel) − cột hệ thống − quan hệ.
- **Dữ liệu**: `security_field_group` thêm `entity_id`, `default_level` (mặc định READ); bỏ ràng buộc với app (migration chuyển
  `fleet.transporter#pii` → entity `tms_fleet_transporter`). Mức cấp: role / override theo nhóm của entity (không qua app).
  Mức hiệu lực = max các mức được cấp; không ai cấp ⇒ `default_level`. PLATFORM_ADMIN = WRITE.
- **Đọc, kết quả SQL**: chặn ngay trong `SqlQueryManager.queryForListCamel` (đúng ý R3 ban đầu): theo script đã chạy, lấy key →
  (bảng gốc, cột gốc) từ `PGResultSetMetaData` (cache theo script + nhãn cột) ⇒ entity ⇒ nhóm ⇒ mức của người gọi.
  Trước khi chạy: bỏ filter / sort / param trên key bị cấm; sau khi chạy: xoá HIDDEN, che MASKED. Áp cho **mọi** SQL, mọi app.
- **Đọc, kết quả entity** (vd `loadTransporter`): Jackson `BeanSerializerModifier` cho class `@SecuredEntity` ⇒ bỏ / che thuộc tính
  khi serialize response RPC, cả entity lồng.
- **Frontend**: response RPC kèm `fieldAccess: { key: level }` của các query trong lời gọi ⇒ `DbEntityList` xoá cột HIDDEN, khoá
  MASKED / READ (thay cho tra theo app của màn); lưu chỉ gửi cột WRITE.
- **Ghi**: Hibernate interceptor (D): update ⇒ cột < WRITE giữ giá trị cũ, lặng lẽ; insert có giá trị ở cột < WRITE ⇒
  `FIELD_WRITE_DENIED` (entity, cột). Chỉ khi có `ClientContext`. Bỏ `FieldAccessGuard.protect`, `restrictedColumns` / `ALLOWED`
  giữ (tìm kiếm tự do) nhưng tập cột lấy theo bảng.
- **Spike trước** (WP0): (1) `onFlushDirty` sửa `currentState` ra đúng SQL; (2) `getBaseTableName / getBaseColumnName` trên kết quả
  `queryForListCamel` (và khi describe). Hỏng ⇒ dừng, báo dev.

### 8.3 Work breakdown
| WP | Nội dung | File sở hữu | Phụ thuộc |
|---|---|---|---|
| WP0 (tôi) | 2 spike; Liquibase (`security_entity`, `entity_id`, `default_level`, migration pii); `@SecuredEntity`; `FieldGroupCatalog` theo entity; hợp đồng RPC / DTO / mã lỗi; `EffectiveAccess` mức theo nhóm entity | core `security/**` hợp đồng, changelog | — |
| WP1 | Đọc: `queryForListCamel` (metadata cột gốc, bỏ filter, che / xoá), Jackson modifier, `fieldAccess` trong response | core `sql/**`, `rpc/**`, `json` | WP0 |
| WP2 | Ghi: interceptor + đăng ký + test khởi động; bỏ `protect` | core `security/access/FieldWrite*`, config Hibernate | WP0 |
| WP3 | Quản trị: `FieldGroupService` theo entity + mức mặc định; role / override cấp mức theo nhóm entity; AccessLoader merge | core `security/admin/**`, `access/AccessLoader*` | WP0 |
| WP4 | Frontend: trang Nhóm cột theo entity + mức mặc định; mục "Bảo mật cột" trong Role / Override; `DbEntityList` dùng `fieldAccess` | webui | WP0 |
| Cuối (tôi) | merge, toàn bộ test, review độc lập | — | WP1–4 |

### 8.4 Hợp đồng WP0 (nhánh `ai/rbac-field-entity`) — các WP code theo đây
- **Bảng**: `security_entity(code = tên bảng, label, deprecated)`; `security_field_group.entity_id`, `default_level` (READ),
  `app_id` nullable (lịch sử); `security_role_field_group(role_id, field_group_id, level)` giữ nguyên (theo id nhóm).
- **`@SecuredEntity(label)`** (`core/security/app`); `Transporter` đã gắn. **`SecuredEntitySync`** đồng bộ lúc khởi động.
- **`SecuredEntityCatalog`** (`core/security/access`): `entities()`, `entity(Class|code)`, `column(schema, table, column)` →
  `ColumnRef(entityCode, property)`, `groups(entityCode)` → `EntityFieldGroup(id, entityCode, code, label, columns, mask,
  defaultLevel)` (`key()` = `entity#code`), `evict()`, `level(access, group)`, `columnLevels(entityCode, access)` →
  `property → ColumnLevel(level, mask)`, `restrictedProperties(Class, access)` (< WRITE). SQL nội bộ `sql/security/**` không bị guard.
- **`EffectiveAccess.fields`**: `entity#group → level` được cấp (max các role); thiếu ⇒ mức mặc định của nhóm.
- **`RpcResponse.fieldAccess`**: `key → HIDDEN | MASKED | READ` của các cột bảo mật lời gọi trả về (bỏ khi rỗng).
- **Mã lỗi mới**: `FIELD_WRITE_DENIED (entity, column)`, `FIELD_GROUP_ENTITY_NOT_SECURED (entity)`.
- **Quyết định thêm** (assumption): quyền ngoại lệ (override) **không** còn cấp mức cột; mức cột chỉ qua role + mức mặc định.

### 8.5 Kết quả / Outcome — nhánh `ai/rbac-field-entity` (`2515fb8`, chưa push)
- Spike `db5673d`; WP0 `8599f79`; WP1 đọc `fc0a305` (`SqlFieldAccessGuard` trong `queryForListCamel`, `ColumnRules`,
  `SecuredEntityJacksonModule`, `FieldAccessReport` → `RpcResponse.fieldAccess`); WP2 ghi `9dbd958` (`FieldWriteInterceptor`);
  WP3 quản trị `96808c0` (nhóm theo entity + mức mặc định, `RoleDetail/RoleSaveRequest.fieldLevels`, loader, session `fieldLevels`);
  WP4 frontend `ef759c7` (trang Nhóm cột theo entity, tab "Bảo mật cột" trong Role, `DbEntityList` / editor dùng `fieldAccess`);
  dọn phần theo app `d95890b`; mã lỗi `3d84cc8`; sửa review `2515fb8`.
- Review độc lập: 0 CRITICAL. Đã sửa H1 (chỉ bỏ điều kiện client gửi; `SqlQueryParams.internalRead()` cho logic server cần giá trị
  thật), H2 (`SecuredWrites.prepare` trước khi kiểm trùng CCCD / SĐT), M1 (cache shape theo SQL đã build), M4 (chống vượt quyền
  chỉ xét mức thêm / nâng). WP3 tự thêm `ROLE_FIELD_ESCALATION_DENIED` (cần dev chốt giữ hay bỏ).
- Còn mở: M2 biểu thức / UNION / view không có cột gốc (rule: không đưa dữ liệu nhạy cảm qua biểu thức); M3 tài khoản chỉ có quyền
  qua override mất mức `pii` cũ (override không còn cấp mức cột) — cần dev quyết; M5 bản sao cột ở bảng khác (vd
  `vehicle.transporter_full_name`) không được bảo vệ; L1–L6 ghi trong báo cáo review.
- Rule mới cho backend: dữ liệu client ghi qua entity; logic tra / kiểm theo cột bảo mật gọi `SecuredWrites.prepare` trước; đọc giá trị
  thật cho logic server dùng `SqlQueryParams.internalRead()`.
- Test: core 534 (3 lỗi cũ); tms 209 (56 lỗi đều do `owner_partner_id` NOT NULL của nhánh khác trên DB dev; `TransporterFieldAccessIT`
  qua); FE tms 325/325, ui 521/522 (EntityListEditor chập chờn); tsc mốc.

## 9. Bỏ quyền ngoại lệ (override) — dev 2026-12-16 "Làm luôn đi"
- Lý do: trùng chức năng với role cá nhân (cùng cộng quyền cho 1 người / 1 công ty, có lý do + hạn); sau M3 (a) override không cấp được
  mức cột nên không còn đủ; Salesforce (permission set gán có hạn) / Dataverse (security role) chỉ dùng role. DB dev: 0 override.
- Thay thế: **role cá nhân có hạn** (`security_account_role.reason / expires_at`, `RbacExpiryJob`; màn User công ty đã có Hết hạn + Lý do).
  Quyền lẻ một lần ⇒ tạo role nhỏ rồi gán có hạn.
- Bỏ: đọc bảng `security_account_app_override` (changeset có precondition: còn override ACTIVE ⇒ HALT; bảng giữ lại, chỉ đánh dấu deprecated vì DB dev dùng chung — xoá ở changeset dọn sau), app `core.override`
  (sync đánh deprecated), `OverrideService` / `OverrideRequest` / entity / repository / SQL, nguồn `AccessSource.Type.OVERRIDE`,
  frontend trang Quyền ngoại lệ, phần override trong User công ty / Quyền thực tế, mã lỗi override.
- Nhánh `ai/rbac-remove-override` tách từ `ai/rbac-field-entity` (merge sau nó).

### 9.1 Kết quả / Outcome — nhánh `ai/rbac-remove-override` (`104ef77`, chưa push; merge sau `ai/rbac-field-entity`)
- WP0 `d4f3e11` changeset deprecate + HALT; WP1 backend `98c671b`; WP2 frontend `ca9d04b`; guard `22e6584`; guide `104ef77`.
- Review độc lập: 0 CRITICAL / HIGH. M1 (precondition đếm cả override ACTIVE đã hết hạn) — giữ đúng spec, thêm **bước release**: thu hồi /
  chuyển mọi override ACTIVE sang role cá nhân trước khi deploy (changeset đã chạy trên DB dev nên không sửa checksum). M2 hướng dẫn
  `docs/rbac-guide.md` đã sửa. L3 lưu role trên nhánh này bỏ dòng `core.override` (chỉ ảnh hưởng DB dev dùng chung). L4 chưa có test HALT.
- Test: core 529 (3 lỗi cũ); FE tms 320/320, ui 521/522 (EntityListEditor chập chờn); tsc mốc.

## 10. Giới hạn phạm vi theo cấp công ty + giữ chống vượt quyền mức cột (dev 2026-12-16)
- Giữ `ROLE_FIELD_ESCALATION_DENIED` (admin không cấp mức cột cao hơn mức của chính mình; chỉ xét mức thêm / nâng).
- **Công ty ở cấp nào thì phân quyền tối đa ở cấp đó**: `BRANCH` ⇒ phạm vi ≤ `BRANCH`, `COMPANY` ⇒ ≤ `COMPANY`,
  `ORGANIZATION` ⇒ ≤ `ORGANIZATION` (`CompanyScopeCap`). (1) Lưu role của công ty / phòng ban vượt cấp ⇒
  `ROLE_SCOPE_COMPANY_LEVEL_EXCEEDED (app, scope, max)`, cả PLATFORM_ADMIN. (2) Lúc tính quyền: mọi role (cả role mẫu SYSTEM, dữ liệu cũ)
  bị hạ về cấp của công ty đang làm việc; admin hệ thống không bị hạ. `PARTNER` (EXTERNAL) không theo cấp.
- Nhánh `ai/rbac-remove-override` `ed6def1`. Test: core 531 (3 lỗi cũ), tms backend 56 lỗi đều do `owner_partner_id`; FE tms 321/321.
  Test câu báo lỗi có nhãn tiếng Việt viết sau code (không RED trước).
