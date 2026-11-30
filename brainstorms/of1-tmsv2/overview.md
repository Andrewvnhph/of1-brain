# of1-tmsv2 · Overview — TODO closed timeline

> **File owner**: AI (sinh/cập nhật tự động). Dev không sửa tay.
> **Purpose**: Theo dõi mỗi TODO đã đóng — nội dung ngắn gọn, branch, PR, thời gian thực hiện. Mới nhất lên đầu.
> **Rule**: xem `../CLAUDE.md` section "Overview on close" — mỗi khi 1 TODO được mark `[x]` → AI append 1 row lên đầu.

## Convention

- **Thời gian** = ngày commit đầu nhánh → ngày hoàn thành.
- **Scope** = tag module gốc TODO.
- **Outcome** = branch + state (merged / open / in-progress).

## Closed TODOs

| # | TODO (tóm tắt) | Scope | Branch · PR | Thời gian | Duration | Outcome |
|---|---|---|---|---|---|---|
| 3 | **Init data core_location** — 337 Vietnamese logistics locations (cảng/kho/bãi/ICD/KCN/cửa khẩu); thêm `full_name VARCHAR(300)` column; code remapping `location-*` → `LOC{id}`; CTE-based SQL seed migration | `core` | `ai/xuong-phim-ai` | 2026-11-26 | **~1 ngày** | 🟡 in-progress (not merged yet) |
| 2 | **UI Design System — Radix Colors + Dark Mode** — `ThemeContext`, Radix CSS imports, color overrides, TopBar toggle; remove `--phoenix-*` layer; lighten dark mode semantic surface vars; sync all hardcoded colors to CSS vars | `webui` | `ai/geo-foundation` → merge `ai/xuong-phim-ai` | 2026-11-23 | **~1 ngày** | ✅ merged → `ai/xuong-phim-ai` |
| 1 | **Security foundation + Geo + CoreLocation** — Keycloak JWT + ClientContext + PermissionLoader + Caffeine cache; geo tables (country/province/ward) + VN 2025 seed data; `@of1-tms/ui` wbootstrap workspace; CoreLocationService + SqlBuilder + Groovy SQL; GeoPage UI + VGrid 9-point fix + AppContext/AppRegistry | `core,webui` | `ai/geo-foundation` → merge `ai/xuong-phim-ai` | 2026-11-17 → 2026-11-23 | **~6 ngày** | ✅ merged → `ai/xuong-phim-ai` |

## Reference

- Brainstorm rules: `../CLAUDE.md`
- Dev profile: memory/MEMORY.md
