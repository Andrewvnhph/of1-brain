# Design — Unit catalog (đơn vị tính) cho of1-tms

> Brainstorm: `brainstorms/of1-tmsv2/unit.md`. Date: 2026-12-01.
> Target repo: `/c/OF1/forgejo/of1-tms-platform/of1-tms/` (module `core` + `webui`). Branch dự kiến: `ai/unit` (từ `develop`).
> Reference: `of1-platform/of1-platform/module/company/core/.../company/settings/unit/` (BE, 829 dòng) +
> `of1-platform/of1-platform/webui/platform/src/module/settings/unit/` (UI, 881 dòng) +
> legacy TMS `of1-platform/of1-tms/webui/tms/src/app/logistics/common/input/BBRefUnit.tsx`.

## 1. Mục tiêu / Goal

Danh mục đơn vị tính (Unit) dùng chung cho TMS: trọng lượng, thể tích, chiều dài, đóng gói, số lượng, loại xe —
để các form (pricing fee, shipment, cargo…) chọn đơn vị và quy đổi giữa các đơn vị cùng nhóm.
EN: A shared Unit catalog for TMS (weight, volume, length, packing, truck) that forms can pick from and
that supports conversion between units of the same group.

## 2. Phân tích code tham chiếu / Reference analysis

| Thành phần ref | Nội dung | Quyết định cho tms |
|---|---|---|
| `UnitGroup` (`company_settings_unit_group`) | `name` (unique, lowercase), `label` | **Giữ** → `core_unit_group` |
| `Unit` (`company_settings_unit`) extends `ShareableCompanyEntity` | `name` unique, `label`, `isoCode`, `description`, `enDescription`, `groupName`, `scale`, `aliases` (1-n) | **Giữ field**, bỏ shareable/company scope → `core_unit` (global catalog) |
| `UnitAlias` (`company_settings_unit_alias`) | `name`, `label`, FK `unit_id` | **Giữ** → `core_unit_alias`, thêm unique `name` để resolve alias không mơ hồ |
| `MassUnit/VolumeUnit/DistanceUnit` enums | hard-code scale + alias trong Java | **Bỏ enum** → dùng `scale` trong DB + seed; 1 hàm `convert()` chung |
| `UnitLogic/UnitService` | search (SqlQuery), save, changeStorageState (loop theo `name` → N query), findUnits (Groovy) | Gộp vào `CoreUnitService` theo pattern `CoreLocationService` (`@RpcMethod`, Groovy SQL) |
| `UIUnitList` + `UIUnitGroupExplorer` + `UIUnit` editor + `UIUnitAlias` | list có panel nhóm bên trái, editor popup, alias sub-list, add/remove membership | v1: `UnitList` (`DbEntityList`) + panel nhóm + editor popup; bỏ membership dialog |
| `BBRefUnit` (legacy TMS) | autocomplete theo `groupNames`, gọi `platform` backend `findUnits`/`loadUnitByName` | Port sang tms backend: `CoreUnitService.search` / `getByName` |

**Bug/điểm yếu ở ref được sửa / Reference issues fixed:**
- `UIUnitList.onDefaultSelect` gọi `loadUnitById` với param `{"name": record.id}` (sai key).
  EN: wrong param key on load-by-id.
- `changeUnitStorageState` load list rồi update từng record theo `name` → N+1; tms dùng 1 `UPDATE ... WHERE id IN`.
  EN: N+1 storage-state update replaced by a single bulk update.
- `loadUnitByName` không tra alias, phân biệt hoa/thường; tms `getByName` tra cả `name` + alias, case-insensitive.
  EN: lookup now resolves aliases case-insensitively.
- Quy đổi nằm rải rác trong 3 enum; tms gom về 1 công thức dựa `scale`.
  EN: conversion centralised on the `scale` column.

## 3. Data model

Schema `tms`, tất cả extends `PersistableEntity` (id, version, audit, `storage_state`).

```
core_unit_group
  id PK, name VARCHAR(50) NOT NULL UNIQUE, label VARCHAR(100) NOT NULL,
  description VARCHAR(500), + audit
core_unit
  id PK, name VARCHAR(50) NOT NULL, label VARCHAR(100) NOT NULL,   -- UNIQUE INDEX core_unit_uq_name_ci (UPPER(name))
  iso_code VARCHAR(20), description VARCHAR(500), en_description VARCHAR(500),
  group_name VARCHAR(50) NOT NULL  -- FK → core_unit_group(name)
  scale DOUBLE PRECISION NOT NULL DEFAULT 0,   -- hệ số so với đơn vị gốc của nhóm; 0 = không quy đổi
  + audit
  INDEX core_unit_idx_group (group_name)
core_unit_alias
  id PK, unit_id BIGINT NOT NULL FK → core_unit(id) ON DELETE CASCADE,
  name VARCHAR(50) NOT NULL, label VARCHAR(100)   -- UNIQUE INDEX core_unit_alias_uq_name_ci (UPPER(name))
```

- `group_name` giữ dạng chuỗi (như ref + như legacy `BBRefUnit` lọc theo `groupNames`), có FK để đảm bảo toàn vẹn.
  EN: `group_name` stays a string (API compatible with legacy filters) but is FK-constrained.
- Unit name **giữ nguyên như nhập** (chỉ `trim`), vì dữ liệu legacy có tên tiếng Việt có dấu/khoảng trắng (`Xe tải`, `Xe mooc sàn`).
  Unique **không phân biệt hoa thường**: unique index `core_unit_uq_name_ci ON core_unit (UPPER(name))`; alias tương tự.
  EN: names are stored as entered (trimmed only) because legacy names include Vietnamese text with spaces;
  uniqueness is case-insensitive via a unique index on `UPPER(name)` (same for aliases).
- Alias không được trùng với `name` của unit khác (check ở service).
  EN: an alias may not equal another unit's name (service-level check).

### Quy đổi / Conversion

`convert(value, from, to)`: cùng `group_name`, cả hai `scale > 0` ⇒ `value * from.scale / to.scale`.
Khác nhóm hoặc `scale = 0` ⇒ `RpcException("UNIT_NOT_CONVERTIBLE")`.
EN: same group and both scales > 0, otherwise a `UNIT_NOT_CONVERTIBLE` error.

### Seed (Liquibase SQL)

Group names giữ nguyên như legacy TMS đang dùng: `weight`, `volume`, `length`, `packing`, `truck` (nhóm `quantity` legacy bỏ theo quyết định dev 2026-12-01 / legacy `quantity` group dropped by dev decision).

| group | base (scale=1) | units (scale) |
|---|---|---|
| weight | `KGM` | **7 unit legacy** (dev cung cấp 2026-12-01) — xem bảng dưới |
| volume | `CM3` (cm³) | **9 unit legacy** (dev cung cấp 2026-12-01) — xem bảng dưới |
| length | `CM` | **5 unit legacy** (dev cung cấp 2026-12-01) — xem bảng dưới |
| packing | — (scale 0) | **47 unit legacy** (dev cung cấp 2026-12-01) — xem bảng dưới |
| truck | — | **43 unit lấy nguyên từ legacy** (dev cung cấp 2026-12-01) — xem bảng dưới |

Mã theo UN/ECE Rec 20/21 (`iso_code`) khi có. EN: codes follow UN/ECE Rec 20/21 where one exists.

**Nguyên tắc seed / Seed policy:** nhóm nào có dữ liệu legacy thì seed **đúng legacy** (`name`, `label`, `description`,
`enDescription`; legacy không có alias nên seed không có alias); chỉ thêm `scale` để quy đổi. Bỏ `companyId`/`shareable`.
EN: groups with legacy data are seeded verbatim (no aliases, since legacy has none); only `scale` is added; company/shareable dropped.

#### Nhóm `weight` — dữ liệu legacy / legacy data

| name | label | description | scale (kg) |
|---|---|---|---|
| `KGM` | kg(s) | Kilogram | 1 (base) |
| `TNE` | Metric ton(s) | Tấn | 1 000 |
| `TONS` | TONS | — | 1 000 (giả định tấn mét / assumed metric ton) |
| `LTN` | Long ton(s) | Tấn dài | 1 016.0469088 |
| `STN` | Short ton(s) | Tấn ngắn | 907.18474 |
| `LBR` | Pounds | Cân Anh | 0.45359237 |
| `Lbs` | Pound (mass) | Pound | 0.45359237 |

- `Lbs`/`LBR` và `TNE`/`TONS` trùng nghĩa nhưng giữ cả hai (như `MTQ`/`CBM`). `Lbs` khác `LBR` nên không vướng unique không phân biệt hoa thường.
  EN: `Lbs`/`LBR` and `TNE`/`TONS` are duplicates in meaning but both kept; `Lbs` ≠ `LBR` so case-insensitive uniqueness holds.
- `TONS` ở legacy là `companyId = 8`, `shareable = COMPANY` (tạo 2023 bởi user); tms catalog global ⇒ trở thành dùng chung.
  EN: `TONS` was company-8-only in legacy; in the global tms catalog it becomes shared.
- Bỏ `GRM`, `ONZ` và các alias tự đặt trước đó. EN: the previously invented `GRM`, `ONZ` and aliases are removed.

#### Nhóm `length` — dữ liệu legacy / legacy data

| name | label | description | scale (cm) |
|---|---|---|---|
| `CM` | centimeter | cm | 1 (base) |
| `INC` | Inch(es) | Inch | 2.54 |
| `FOT` | Foot | Foot | 30.48 |
| `YRD` | Yard | Yard | 91.44 |
| `MTR` | Metre(s) | Mét | 100 |

- Bỏ `MMT`, `CMT`, `KMT`, `INH` và alias tự đặt. Không có mm/km trong legacy. EN: invented `MMT/CMT/KMT/INH` + aliases removed; legacy has no mm/km.

#### Nhóm `packing` — dữ liệu legacy / legacy data

Tất cả `scale = 0` (không quy đổi). `label` = `enDescription` ở legacy, trừ `carton` (không có description).
EN: all `scale = 0`; `label` equals legacy `enDescription` except `carton` (no description).

| name | label | description | | name | label | description |
|---|---|---|---|---|---|---|
| `BA` | Barrel(s) | Thùng | | `CY` | Cylinder | Xi lanh |
| `BAG` | Bag(s) | Túi | | `DR` | Drum(s) | Thùng |
| `BAL` | Bale | Bao | | `GOH` | Garments on Hangers | Quần áo treo |
| `BE` | Bundle(s) | Bó | | `HALF_PALLET` | Half pallets packing type | Half pallets packing type |
| `BG` | Barge(s) | Sà lan | | `JR` | Jar(s) | Hũ |
| `BK` | Basket(s) | Giỏ | | `KG` | Keg(s) | Thùng phi |
| `BL` | Bale(s), compressed | Bao (dạng nén) | | `KI` | Kit(s) | Bộ |
| `BLOCK_PALLET` | Block pallets packing type | Block pallets packing type | | `LG` | Log(s) | Khúc gỗ |
| `BN` | Bale(s), non-compressed | Bao (dạng không nén) | | `NE` | Unpacked or unpackaged | Hàng rời, không đóng gói |
| `BR` | Bar(s) | Thanh | | `NON_PALLET` | Non Pallet packing type | Non Pallet packing type |
| `BX` | Box(es) | Hộp | | `PA` | Packet(s) | Gói |
| `CA` | Can(s), rectangular | Hộp chữ nhật | | `PALLET` | Pallet packing type | Pallet packing type |
| `CAN` | Can(s) | Hộp | | `PC` | Parcel(s) | Bưu kiện |
| `CB` | Carboy(s) | Bình | | `PK` | Package(s) | Kiện |
| `CG` | Cage(s) | Lồng | | `PL` | Pail(s) | Xô |
| `CK` | Cask(s) | Thùng | | `PP` | Pallet(s) | Pallet |
| `CL` | Coil(s) | Cuộn | | `RL` | Reel(s) | Cuộn |
| `CN` | Container(s) | Container | | `RO` | Roll(s) | Cuộn |
| `CO` | Carboy(s), non-protected | Bình, không có khung bảo vệ | | `SA` | Sack(s) | Túi |
| `CP` | Carboy(s), protected | Bình, có khung bảo vệ | | `SI` | Skid | Mâm |
| `CR` | Crate(s) | Kiện | | `SQUARE_BOX` | Square box type | Square box type |
| `CS` | Case(s) | Thùng | | `STRINGER_PALLET` | Stringer pallets packing type | Stringer pallets packing type |
| `CX` | Can(s), cylindrical | Hộp hình trụ | | `TY` | Tank | Két |
| `carton` | Carton | — | | | | |

- `KG` ở đây là **Keg** (thùng phi), không phải kilogram (`KGM`) ⇒ `getByName("kg")` trả Keg. `BBRefUnit` luôn phải truyền
  `groupNames`. EN: `KG` is Keg, not kilogram; pickers must always pass `groupNames`.
- `carton` (chữ thường) legacy thuộc `companyId = 8`, `COMPANY` (tạo 2024) → thành global; giữ nguyên chữ thường.
  EN: `carton` was company-8-only in legacy; becomes global, lower-case name kept.
- Legacy id 63 bị thiếu (có thể unit đã xoá); không seed. EN: legacy id 63 is missing (likely deleted); not seeded.
- Bỏ bản nháp `PCE`, `CT` (và nghĩa sai `PL` = pallet, `BG` = bag). EN: draft `PCE`/`CT` and the wrong `PL`/`BG` meanings removed.

#### Nhóm `volume` — dữ liệu legacy / legacy data

`name`, `description`, `enDescription` giữ nguyên legacy; không alias (legacy `aliases: []`). Bỏ `companyId`/`shareable`
(catalog global). Legacy `scale = 0` cho tất cả (legacy quy đổi bằng enum, không dùng cột) → tms **gán scale** theo cm³
để `convert()` hoạt động.
EN: names/descriptions kept verbatim, no aliases, company/shareable dropped. Legacy scale is 0 everywhere (it converted via
enums), so tms assigns cm³-based scales to make `convert()` work.

| name | label | description | scale (cm³) |
|---|---|---|---|
| `CM3` | cm3 | cm3 | 1 (base) |
| `LTR` | Litre | Lít | 1 000 |
| `GL` | Gallons | Gallons | 3 785.411784 (US gallon) |
| `FTQ` | cuft | Foot khối | 28 316.846592 |
| `YRQ` | cubic yard(s) | yard khối | 764 554.857984 |
| `MTQ` | cbm | Mét khối | 1 000 000 |
| `CBM` | Cubic Meter | Cubic Meter | 1 000 000 |
| `TEU` | TEU | TEU | 0 (đơn vị container, không quy đổi / container unit, not convertible) |
| `FEU` | FEU | FEU | 0 |

- `MTQ` và `CBM` cùng nghĩa (m³) nhưng **giữ cả 2** vì dữ liệu cũ có thể tham chiếu tên nào cũng được; cùng scale nên
  `convert(x, "CBM", "MTQ") = x`.
  EN: `MTQ` and `CBM` mean the same (m³) but both are kept since old data may reference either; equal scale ⇒ identity conversion.
- Chỉ sửa typo label/enDescription `Cubic Metter` → `Cubic Meter`. EN: only the `Metter` typo is fixed.
- `GL` giả định US gallon. EN: `GL` assumed to be the US gallon.

#### Nhóm `truck` — dữ liệu legacy / legacy data

`name` giữ **chính xác** như legacy (form cũ lưu unit theo `name`, vd pricing fee `unit = 'SHIPMENT'`). `id` legacy không giữ
(không bảng nào tham chiếu unit theo id). `scale = 0`.
EN: `name` is kept exactly as legacy (old forms store the unit by name); legacy ids are dropped; `scale = 0`.

| Loại / Kind | name (label) |
|---|---|
| Tải trọng xe / Truck tonnage (23) | `0.5T`, `1T`, `1.25T`, `1.4T`, `1.5T`, `1.7T`, `2T`, `2.5T`, `3.5T`, `5T`, `6.5T`, `7T`, `8T`, `9T`, `9.5T`, `10T`, `12T`, `13T`, `14T`, `15T`, `16T`, `17T`, `18T` — label `"<n> Ton"` |
| Container (11) | `20DC`, `40DC`, `40HC`, `45HC`, `20RF`, `40RF`, `20FR`, `40FR`, `20OT`, `40OT`, `20ISOTANK` — label = name |
| Loại xe / Vehicle type (6) | `Xe tải`, `Xe tải lạnh`, `Xe mooc sàn`, `Xe cẩu`, `Xe nâng`, `CPN` |
| Dịch vụ / Service (1) | `Bốc xếp` |
| Chung / Generic (2) | `TRUCK`, `SHIPMENT` (label `Shipment`) |

- Label tải trọng chuẩn hoá về `"<n> Ton"` (legacy lẫn lộn `13T` / `13 Ton`); `name` không đổi.
  EN: tonnage labels normalised to `"<n> Ton"` (legacy mixes `13T` and `13 Ton`); names unchanged.
- `SHIPMENT` ở nhóm `truck` như legacy (nhóm `quantity` không còn) vì `name` unique toàn bảng.
  EN: `SHIPMENT` stays in `truck` as in legacy, since names are globally unique.

## 4. Backend — file/module boundary (module `core`)

| File | Vai trò |
|---|---|
| `entity/CoreUnitGroup.java`, `entity/CoreUnit.java`, `entity/CoreUnitAlias.java` | JPA entities; `CoreUnit.aliases` `@OneToMany(cascade=ALL, orphanRemoval=true)` |
| `repository/CoreUnitGroupRepository.java`, `repository/CoreUnitRepository.java` | `findByName`, `findByNameOrAlias` (JPQL, upper), bulk `updateStorageState(ids, state)` |
| `unit/UnitSearchRequest.java` | `search`, `groupNames: List<String>`, `storageState`, `limit` → `toParams()` |
| `unit/CoreUnitService.java` | `@Service("CoreUnitService")` RPC methods (bảng dưới) |
| `resources/sql/unit/UnitSearchSql.groovy`, `UnitGroupSearchSql.groovy` | search + `alias_names` (string_agg) để hiển thị/search alias |
| `db/changelog/changes/<ts>-core-unit-tables.yaml`, `<ts>-core-unit-seed.sql` | DDL + seed |

RPC (`CoreUnitService`):

| Method | Access | Ghi chú |
|---|---|---|
| `search(UnitSearchRequest)` | default | list map; lọc `groupNames` (IN), search trên name/label/iso/description/alias |
| `getById(Long)` | default | kèm aliases |
| `getByName(String)` | default | tra name hoặc alias, case-insensitive; NOT_FOUND nếu không có |
| `convert(double value, String from, String to)` | default | trả `double` |
| `save(CoreUnit)` | INTERNAL | `trim` name/alias, validate group tồn tại, alias không đụng name khác |
| `changeStorageState(List<Long> ids, StorageState state)` | INTERNAL | bulk update |
| `searchGroups(String search, String unitState)` / `saveGroup(CoreUnitGroup)` | default / INTERNAL | `unitCount` theo `unitState` (default ACTIVE) |

## 5. Frontend — file/module boundary (`webui/tms/src/settings/unit/`, menu Cài đặt › Đơn vị tính)

Xây trên **`DbEntityList` cũ** (như `geo/LocationList`). Ban đầu dựa `DbEntityListV2`, nhưng V2 bị dev gỡ khỏi repo
(2026-12-01) ⇒ dev chọn chuyển sang `DbEntityList` cũ.
EN: built on the legacy `DbEntityList`; V2 was removed from the repo by the dev, who chose to port to the old list.

| File | Vai trò |
|---|---|
| `unitBackend.ts` | `PageBackend implements IGridBackend` — promise, theo backend server của page (fallback default) |
| `UnitListPlugin.ts` | extends `DbEntityListPlugin`: `search()` promise (lỗi ⇒ list rỗng + toast, không treo loading), `withGroup/withSearch/withStorageState`, `changeStorageState()` |
| `UnitList.tsx` | grid: label (click ⇒ editor), name, group, scale, aliases, iso, descriptions, entity cols |
| `UnitPage.tsx` | panel nhóm (đếm theo state đang lọc) + ô search (debounce 300ms) + filter Active/Archived + Archive/Restore + New; `UNIT_SETTING_CHILD` |
| `UnitEditor.tsx` | popup form name/label/group/scale/iso/descriptions; alias nhập dạng text phân cách dấu phẩy (giữ id alias cũ) |
| `unitForm.ts` | helper thuần: `newUnit`, `aliasesToText`, `applyAliasText`, `validateUnit` |
| `BBRefUnit.tsx` | autocomplete theo `groupNames` (props legacy `beanIdField`, `groupNames` + `pageContext`); bỏ response cũ khi gõ nhanh |
| `__tests__/*` | vitest (20 test) — `tms/vitest.config.ts`, `src/test/setup.ts`, devDeps `vitest`/`happy-dom` thêm lại |
| `Init.tsx` | thêm child `unit` (label "Đơn vị tính") vào app `settings` (cạnh `geo`) |

## 6. Task plan (TDD)

1. Branch `ai/unit` từ `develop` (worktree riêng — repo đang dirty trên `ai/dbentitylist-v2`).
2. Liquibase DDL + seed.
3. RED: `CoreUnitServiceIT` (search theo group/text/alias, getByName qua alias, convert KGM→TNE / LBR→KGM, convert khác nhóm lỗi, save chuẩn hoá + alias trùng lỗi, changeStorageState bulk) + unit test `convert` thuần.
4. GREEN: entities, repos, Groovy SQL, service.
5. UI: RED vitest plugin → GREEN plugin, list, editor, BBRefUnit; `tsc --noEmit` không thêm lỗi.
6. Review: `/code-review` + `./gradlew :core:test` + `pnpm test`.

## 7. Assumptions

- "Thiết kế Unit" = danh mục đơn vị tính (Unit of measure) như `company/settings/unit` ở of1-platform, không phải "business unit".
  EN: "Unit" means unit of measure, not an org/business unit.
- Global catalog (không company-scoped, không shareable scope) cho v1 — TMS hiện single-tenant catalog như `core_location`.
  EN: global catalog in v1; `company_id` can be added later.
- Bỏ enum Mass/Volume/Distance; quy đổi chỉ qua `scale` (tuyến tính, không hỗ trợ nhiệt độ).
  EN: linear scale-only conversion.
- Nhóm `truck` trộn tải trọng, container, loại xe, dịch vụ — giữ nguyên vì 14 chỗ ở form legacy lọc `groupNames={['truck']}`;
  tách nhóm `container` là open question.
  EN: `truck` mixes tonnage/containers/vehicle types/services; kept as-is because 14 legacy pickers filter on it.
- Seed group names khớp legacy (`weight/volume/length/packing/truck`) để port form cũ không đổi filter.
- UI dùng `DbEntityList` cũ (V2 đã bị gỡ). EN: UI uses the legacy `DbEntityList` (V2 was removed).
- `getByName`/`convert` vẫn resolve unit ARCHIVED (cố ý: record cũ lưu unit theo name). EN: archived units stay resolvable on purpose.
- Tên group luôn lowercase (cả `save` unit lẫn `saveGroup`). EN: group names are always lower-cased.
