## Why

TMS cần một bảng entity mới dựa trên VGrid với đủ tính năng của `DbEntityList` gốc (of1-webui), nhưng không được động vào code cũ (`DbEntityList` rút gọn, VGrid fork, 5 list hiện có).
EN: TMS needs a new VGrid-based entity table with the original feature set, without touching existing code.

## What Changes

- Thêm `DbEntityListV2`, `DbEntityListV2Plugin`, `AppGridBackend`, `ExcludeRecordIdFilter` dưới `webui/ui/src/entity/v2/` (file mới).
- Thêm vitest cho `@of1-tms/ui`.
- Thêm demo `CountryListV2` trong `tms/src/demo`.
- Không sửa `entity/DbEntityList.tsx`, `wbootstrap/grid/*`, `app/*`.

## Capabilities

### New Capabilities
- `entity-list-v2`: TMS-native entity list (search, filter, CRUD record sync, delete/change-state, select/multi-select) trên VGrid.

### Modified Capabilities
(none)

## Impact

- Code: `webui/ui/src/entity/v2/*`, `webui/ui/package.json` (devDep vitest), `webui/tms/src/demo/*`.
- Không đổi API công khai cũ. EN: no breaking change.
