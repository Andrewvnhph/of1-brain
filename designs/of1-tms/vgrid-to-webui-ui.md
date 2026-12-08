# Design — Move VGrid v2 `webui/tms/src/vgrid` → `webui/ui/src/vgrid` (of1-tms)

> Repo: `of1-platform/of1-tms` · Branch: `ai/vgrid-to-webui-ui` (off `develop`) · Date: 2026-12-04
> Tag: `[+ui]` · TODO: `brainstorms/of1-tms/mchien.md`

## Kiểm tra code / Code check

- VGrid v2 (`webui/tms/src/vgrid`, 51 file, ~10.9k dòng) = fork của `of1-tms-platform/of1-tms/webui/ui/src/wbootstrap/grid`
  (commit `19acd38861` + `0962e34015`). `grid/` + `lib/` (shim về `@of1-webui/lib`) + `scss/` + `entity/` (DbEntityListV2).
  EN: the folder is a fork of the new project's grid, plus a shim `lib/` and the `entity/` DbEntityListV2 layer.
- So với bản gốc trong `of1-tms-platform` (đã chuẩn hoá prefix CSS + import): grid gốc đã mới hơn/superset; fork chỉ khác
  ở vài fix nhỏ (`canShowFavorites` cần `config.backend`, checkbox Total chỉ ở bucket gốc, VList `!`, aggregation `args[0]`).
  Thay đổi `0962e34015` của fork đã được dev stage sẵn ở `of1-tms-platform` develop.
  EN: vs. upstream the fork only carries ~4 small fixes; its 03/12 change is already staged upstream.
- Chỉ 1 file ngoài folder import vgrid: `app/demo/vgrid/ShipmentListV2.tsx` (DemoScreen → ShipmentListV2Page → ShipmentListV2).
  EN: only one consumer outside the folder.

## Approach

- `webui/ui/` là thư mục **source-only** (không `package.json`, không `node_modules`, không build riêng) — tms bundle trực tiếp.
  EN: `webui/ui` is source-only; tms bundles it. No pnpm workspace / no second React copy.
- Import qua alias `@of1-tms/ui/*` (cùng tên alias với `of1-tms-platform`) → sau này đổi sang package thật không phải sửa import.
- `git mv` thư mục bị Windows khoá (Permission denied) → copy + `git rm`; git vẫn nhận 51 rename 100%.

| File | Thay đổi |
|---|---|
| `webui/{tms => ui}/src/vgrid/**` | 51 rename, nội dung không đổi |
| `webui/tms/src/app/demo/vgrid/ShipmentListV2.tsx` | `../../../vgrid/*` → `@of1-tms/ui/vgrid/*` |
| `webui/tms/webpack.config.ts` | `resolve.alias['@of1-tms/ui'] = ../ui/src`; `resolve.modules` thêm `tms/node_modules` (file ở `../ui/src` không có node_modules để đi ngược lên) |
| `webui/tms/tsconfig.json` | `paths` `@of1-tms/ui/*` + map 8 package bare mà vgrid dùng về `tms/node_modules`; `include` thêm `../ui/src` |

## Giả định / Assumptions

- "move sang of1-tms/webui/ui" = trong cùng repo `of1-platform/of1-tms` (dev xác nhận: `webui/tms/src/vgrid -> webui/ui/src/vgrid`).
- Không có thay đổi hành vi → bỏ qua OpenSpec change (pure move).
  EN: no behavior change → no OpenSpec change.
- `rsbuild.config.ts` không được dùng (không có `@rsbuild/*` trong `package.json`, không script nào gọi) → không sửa.
  Lưu ý: nếu sau này bật rsbuild, nó đọc `tsconfig.paths` làm alias runtime → map `react` → `@types/react` sẽ hỏng bundle;
  khi đó cần `resolve.alias` riêng + `source.aliasStrategy`.
  EN: rsbuild is dead config; if revived, tsconfig paths would leak into runtime resolution.

## Không làm / Out of scope

- Không đồng bộ 4 fix nhỏ của fork ngược về `of1-tms-platform` (repo khác) — để TODO riêng nếu cần.
- Không tách `webui/ui` thành pnpm package có build riêng.

## Verify

- `tsc --noEmit`: 81 lỗi trước = 81 lỗi sau (giống hệt từng dòng, 0 lỗi mới). RED trung gian: 15 lỗi mới khi chưa có alias.
- `webpack --mode development`: compiled successfully; `../ui/src/vgrid/` 50 modules; `react`/`react-dom` vẫn là MF shared singleton.
