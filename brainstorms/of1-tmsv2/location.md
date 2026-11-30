## TODO (dev)
- [x] Init data cho core_location: seed ~337 Vietnamese logistics locations từ of1-tms cũ

## Summary (AI)

| TODO | design | openspecs | code | review | status |
|---|---|---|---|---|---|
| Init data core_location (337 VN logistics locations) | — | — | branch `ai/xuong-phim-ai` · 3 files: schema migration + SQL seed + entity update | codes ✓ lengths ✓ no dupes ✓ | ✅ done |

**Deliverables** (branch `ai/xuong-phim-ai`):

**Schema migration** (`module/core/src/main/resources/db/changelog/changes/`):
- `20261126102524-core-location-add-full-name.yaml` — thêm `full_name VARCHAR(300)` vào `tms.core_location`

**Entity** (`module/core/src/main/java/com/of1/tms/core/entity/`):
- `CoreLocation.java` — thêm field `fullName` với `@Column(name = "full_name", length = 300)`

**Seed data** (`module/core/src/main/resources/db/changelog/changes/`):
- `20261126102525-core-location-seed-vn.sql` — 337 INSERT rows, CTE-based, `splitStatements:false`

**Field mapping từ JSON → DB:**
- `code` (auto-generated `location-*`) → `LOC{id}` (vd. `LOC39187`); named codes giữ nguyên
- `shortLabel` → `name`, `label` → `full_name`
- `stateLabel` → `province_name`, `subdistrictLabel` → `ward_name`
- `province_id`/`ward_id` = NULL (IDs cũ không match DB mới)
- `country_id` = `(SELECT id FROM tms.core_country WHERE code='VN')` via CTE
