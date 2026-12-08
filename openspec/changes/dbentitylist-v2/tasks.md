## 1. Setup
- [x] 1.1 Add vitest devDep + `test` script to `@of1-tms/ui`

## 2. Plugin (TDD)
- [x] 2.1 RED tests: RecordFilter, DbEntityListV2Plugin, AppGridBackend
- [x] 2.2 GREEN: implement `RecordFilter.ts`, `DbEntityListV2Plugin.ts`, `AppGridBackend.ts`

## 3. Component
- [x] 3.1 `DbEntityListV2.tsx` (load/reload, skeleton, error, select, multi-select, delete confirm, change state)
- [x] 3.2 `entity/v2/index.ts` barrel

## 4. Demo + verify
- [x] 4.1 `CountryListV2` + DemoPage tab
- [x] 4.2 `tsc --noEmit` no new errors; tests green
- [x] 4.3 Code review, fix CRITICAL/HIGH (4 important + 6 nits fixed)
