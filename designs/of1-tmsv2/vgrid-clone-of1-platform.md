# Design — Clone VGrid (fork) + DbEntityListV2 into of1-platform/of1-tms

> Repo: `/c/OF1/forgejo/of1-platform/of1-tms` · branch `ai/vgrid-clone` (from `develop`). Date: 2026-12-01.
> Supersedes the first attempt in `of1-tms-platform` (wrong repo → reverted, branch deleted).

## Decisions (dev, 2026-12-01)

| Câu hỏi / Question | Quyết định / Decision |
|---|---|
| Nguồn VGrid / source | Fork `of1-tms-platform/webui/ui/src/wbootstrap/grid` (Favorites, drag reorder, fill-down, IGridBackend, locale, TreeAggregation, Radix) |
| Prefix class / class prefix | `of1-v-grid*` → `of1-tms-v-grid*`, `ofd-*` → `of1-tms-ofd-*` (lib `@of1-webui/lib` already ships `of1-v-grid*`) |
| Code cũ / old work | of1-tms-platform changes reverted to `develop` |
| Không copy / not copied | appContext, pageContext, inputs, icons, core… → taken from `@of1-webui/lib` / `@of1-dev01/core` |

## Layout (`webui/tms/src/`)

| Path | Nội dung / Content |
|---|---|
| `vgrid/grid/` | Clone of the fork grid (40 → 32 files after dead-code cleanup: GanttChart, DataSelector, WGrid, WGridRow, VGridEditor, control/filter removed). Diffs vs source: imports → `../lib/*` shims, class rename, localStorage key `of1-tms-vgrid-fav-last`, 2 TS-5.3 fixes, Radix via `@import "../scss/colors"` in `stylesheet.scss`. |
| `vgrid/lib/` | Shims: `core.ts` (`bs.*`), `input.ts`, `graphic.ts`, `calendar.ts`, `component.ts`, → `@of1-webui/lib`; `util.ts` → lib `util` (types only from `@of1-dev01/core`); `anchoredPopover.ts` = only missing helpers (`computeAnchoredPos`, `useAnchoredPopover`). Namespace imports (`* as bs`) → `{ bs as … } from '@of1-webui/lib'`. |
| `vgrid/scss/` | `configuration.scss` + `phoenix-tokens.scss` (pxvar → Radix) from the fork; `colors.scss` inlines Radix scales via Sass `@import` (NOT a TS import: `@radix-ui/colors` is `sideEffects:false`, webpack dropped it → transparent bg/borders) — new CSS vars only. |
| `vgrid/entity/` | `DbEntityListV2` (+Plugin, AppGridBackend, ExcludeRecordIdFilter, stylesheet `of1-tms-entity-list-v2*`), port of the reviewed V2 onto lib `app.AppComponent`; selector follows `pageContext.hasUserWriteCapability()` like the original. |
| `app/demo/vgrid/` | Demo: 24 sample shipments, views Table / Tree / Aggregation / Tree+Agg, nav item `tms-vgrid-demo` "VGrid Demo" inside the TMS app via `shell/init/DemoScreen.tsx` → `createTmsScreens()` (same pattern as Guide, public). |

## Deps added (`webui/tms/package.json`)

`@radix-ui/colors`, `moment` (grid runtime); dev: `@types/react-window`, `@types/bootstrap`. (vitest + tests removed on dev request, 2026-12-01 — no automated tests for the clone.)

## Known limits / assumptions

- Favorites: `UIGridFavoriteService` calls are mapped by `vgrid/entity/ResourceFavoriteBackend.ts` to the platform `ResourceService` (`loadVGridFav` / `saveResourceModel` / `removeResourceEntity`, resource type `of1-tms-vgrid-fav`, owner = account; company-shared ones are listed too). No TMS BE/table. On by default in `DbEntityListV2` (`favoritesEnabled()`), shown when `config.id` is stable. Last-used favorite stays in localStorage.
- Radix vars are global custom properties (`--slate-*`…); project CSS does not use them, so nothing is overridden.
- Upstream fork fixes must be re-cloned/cherry-picked manually.
