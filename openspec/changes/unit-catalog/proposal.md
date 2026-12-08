## Why

TMS chưa có danh mục đơn vị tính; các form (pricing fee, cargo, shipment) ở bản legacy gọi `UnitService` của platform backend. of1-tms mới cần danh mục Unit riêng (BE + UI), dựa trên `company/settings/unit` của of1-platform, sửa các điểm yếu của bản gốc.
EN: of1-tms has no unit-of-measure catalog; legacy forms call the platform `UnitService`. The new TMS needs its own catalog, based on the of1-platform reference with its weak points fixed.

## What Changes

- Bảng mới `tms.core_unit_group`, `tms.core_unit`, `tms.core_unit_alias` + seed 5 nhóm, 111 unit legacy (`weight/volume/length/packing/truck`).
- `CoreUnitService` RPC: search (lọc nhóm, text, alias), getById, getByName (name hoặc alias, không phân biệt hoa thường), convert, save, changeStorageState, searchGroups, saveGroup.
- Quy đổi tuyến tính qua cột `scale` thay cho 3 enum `MassUnit/VolumeUnit/DistanceUnit`.
- UI `webui/tms/src/settings/unit/` (menu Cài đặt › Đơn vị tính): `UnitList` (`DbEntityList` + panel nhóm), `UnitEditor` (popup + alias), `BBRefUnit` (API tương thích legacy).
- Không đụng code hiện có ngoài đăng ký menu/route.

## Capabilities

### New Capabilities
- `unit-catalog`: danh mục đơn vị tính + nhóm + alias, tra cứu, quy đổi, quản trị qua UI.

### Modified Capabilities
(none)

## Impact

- Code: `module/core` (entity, repository, `unit/`, `sql/unit/*.groovy`, 2 changelog mới), `webui/tms/src/settings/unit/*`, `webui/tms/src/Init.tsx`.
- DB: 3 bảng mới + seed; không đổi bảng cũ.
- Thêm lại devDeps `vitest`/`happy-dom` + `vitest.config.ts` cho `webui/tms` (lockfile đổi).
- Không breaking change. EN: no breaking change.
