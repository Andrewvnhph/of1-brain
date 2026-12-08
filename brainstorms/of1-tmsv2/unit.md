## TODO (dev)
- [x] Thiết kế Unit. tham khảo code Unit of1-platform

## Summary (AI)

| TODO | design | openspecs | code | review | status |
|---|---|---|---|---|---|
| Unit catalog (danh mục đơn vị tính) theo ref of1-platform — BE + FE (Cài đặt › Đơn vị tính) | `../../designs/of1-tmsv2/unit.md` ✓ | `openspec/changes/unit-catalog/` ✓ (tasks all `[x]`) | of1-tms: `module/core` (unit/, entity, repo, sql/unit, 2 changesets) + `webui/tms/src/settings/unit/` | BE 31/31 ✓ · FE vitest 20/20 ✓ · host build ✓ · `/code-review` 5 important + 3 nit → fixed | ✅ done local, **uncommitted on `develop`** |

- assumption: "Unit" = unit of measure (`company/settings/unit`), không phải business unit. / EN: unit of measure, not business unit.
- assumption: global catalog v1 (bỏ shareable/company scope); quy đổi tuyến tính qua `scale`. / EN: global catalog, scale-based conversion.
- assumption: group names giữ như legacy TMS: `weight/volume/length/packing/truck` (bỏ `quantity` — dev 2026-12-01). / EN: legacy group names kept.
- seed `truck` = 43 unit legacy do dev cung cấp (2026-12-01), giữ nguyên `name`; tên lưu nguyên dạng (không uppercase), unique không phân biệt hoa thường. / EN: truck seed = 43 legacy units verbatim; names stored as entered, case-insensitive unique.
- seed `volume` = 9 unit legacy (dev cung cấp 2026-12-01): giữ cả `MTQ` và `CBM`; gán scale theo cm³ (legacy toàn 0); `TEU/FEU` không quy đổi. / EN: volume seed = 9 legacy units, both MTQ and CBM kept, cm³ scales assigned, TEU/FEU not convertible.
- seed `weight` = 7 unit legacy: base `KGM`; giữ cả `Lbs`/`LBR`, `TNE`/`TONS`; seed không có alias. / EN: weight seed = 7 legacy units, KGM base, no aliases.
- seed `length` = 5 unit legacy (`CM` base, `INC`, `FOT`, `YRD`, `MTR`). / EN: length seed = 5 legacy units.
- seed `packing` = 47 unit legacy; lưu ý `KG` = Keg (không phải kg) ⇒ picker luôn lọc theo group. / EN: packing seed = 47 legacy units; `KG` = Keg, so pickers must filter by group.
- FE: ban đầu xây trên `DbEntityListV2`; V2 bị gỡ khỏi repo giữa chừng ⇒ dev chọn chuyển sang `DbEntityList` cũ. Đã thêm lại vitest cho `webui/tms` (lockfile đổi). / EN: V2 was removed mid-way; the dev chose the legacy `DbEntityList`; vitest re-added for `webui/tms`.
- DB dev `of1_tms` đã chạy 2 changeset mới (do IT chạy Liquibase). / EN: the local DB already has the new changesets applied (Liquibase ran in the ITs).
- pre-existing: 3 test location/geo fail sẵn (giả định bảng location rỗng) — không liên quan Unit. / EN: 3 pre-existing location/geo test failures, unrelated.
- next: tạo branch `ai/unit` trước khi commit; port các form legacy dùng `BBRefUnit` (TODO riêng). / EN: branch `ai/unit` before committing; migrating legacy forms to the new `BBRefUnit` is a separate TODO.
