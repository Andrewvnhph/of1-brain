## 1. Setup
- [x] 1.1 Work in the of1-tms tree (no worktree). Started on `ai/dbentitylist-v2`; the dev later switched the tree to `develop` and removed V2, so all Unit work is **uncommitted on `develop`** — branch `ai/unit` before committing.

## 2. Database
- [x] 2.1 `20261201113000-core-unit-tables.yaml`: `core_unit_group`, `core_unit` (FK group_name, idx group), `core_unit_alias` (FK unit_id cascade), unique indexes on `UPPER(name)`
- [x] 2.2 `20261201113001-core-unit-seed.sql`: 5 groups, 111 legacy units (no aliases) per design §3

## 3. Backend (TDD)
- [x] 3.1 RED: `UnitConverterTest` (KGM→TNE, LBR→KGM, same unit incl. scale 0, cross-group / scale 0 → error)
- [x] 3.2 RED: `CoreUnitServiceIT` (25 tests: search group/text/alias/label, archived excluded, bulk state, lookup case-insensitive + alias, NOT_FOUND, aliases on getById, save trim/Vietnamese name/group lower-case/scale & length validation, DUPLICATE_NAME, GROUP_NOT_FOUND, ALIAS_CONFLICT ×2, foreign alias id not stolen, update replaces aliases, convert via alias, group counts by state, seed counts/names/conversions)
- [x] 3.3 GREEN: entities `CoreUnitGroup`, `CoreUnit`, `CoreUnitAlias`
- [x] 3.4 GREEN: repositories (`findByNameIgnoreCase`, `findByAliasIgnoreCase`, `findAliasIds`, bulk `updateStorageState`)
- [x] 3.5 GREEN: `UnitSearchRequest`, `ChangeStorageStateRequest`, `UnitConverter`, `sql/unit/UnitSearchSql.groovy`, `UnitGroupSearchSql.groovy`
- [x] 3.6 GREEN: `CoreUnitService` RPC methods — 31/31 unit tests green; full core suite: only the 3 pre-existing location/geo failures

## 4. Frontend (TDD, `webui/tms/src/settings/unit/`, legacy `DbEntityList`)
- [x] 4.1 Re-add vitest for `webui/tms` (`vitest.config.ts`, `src/test/setup.ts`, devDeps `vitest`/`happy-dom`, `test` script)
- [x] 4.2 RED vitest: `UnitListPlugin`, `PageBackend`, `unitForm`, `UnitRefPlugin`, menu entry
- [x] 4.3 GREEN: `unitBackend.ts`, `UnitListPlugin.ts`, `UnitList.tsx`, `UnitPage.tsx`, `UnitEditor.tsx` (aliases as comma text), `BBRefUnit.tsx`
- [x] 4.4 Child `unit` ("Đơn vị tính") under app `settings` in `Init.tsx`; vitest 20/20; no new `tsc` errors; `pnpm build` (host) OK

## 5. Review
- [x] 5.1 `/code-review`: 5 important + 3 nits — all fixed with regression tests (alias case change, foreign alias id, group-name case, scale/length validation, identity convert for scale-0 units, BBRefUnit backend + `groupNames` updates, group counts by state; archived lookup kept on purpose and documented)
- [x] 5.2 Update brainstorm Summary + `overview.md` row
