## 1. Setup
- [x] 1.1 Branch `ai/page-context-backend` from `develop` in `/c/OF1/of1-tms-platform/of1-tms/`; `pnpm install`; baseline vitest (ui 87, tms 24) + tsc error counts (ui 28, tms 30, host 37)

## 2. ui (TDD)
- [x] 2.1 RED `app/__tests__/callBackend.test.ts`: server used, empty server → default, resolve data, reject `BackendError` message / code fallback
- [x] 2.2 RED `app/__tests__/PageContext.test.ts`: `call` uses page server, popup inherits server
- [x] 2.3 RED `entity/__tests__/DbEntityList.test.tsx`: grid backend = pageContext; loadData success; failure empties list + notifies + ends loading
- [x] 2.4 GREEN `callBackend.ts`, `BackendError`, `PageContext.call`, `DbEntityList` (remove `AppBackend`), `AppRegistry.CreatePageContent`

## 3. tms Unit
- [x] 3.1 Update tests (drop `unitBackend.test.ts`); `UnitListPlugin` without `loadData` override; `UnitPage` / `BBRefUnit` use `pageContext`; delete `unitBackend.ts`

## 4. Review
- [x] 4.1 vitest ui + tms green; tsc no new errors vs baseline; `/code-review`; fix CRITICAL / HIGH
- [x] 4.2 Brainstorm Summary + `overview.md`; commit `5444059` (push chờ dev) — `ai/page-context-backend` (no merge)

## 5. Rev 2 (dev 2026-12-09: theo of1-tms)
- [x] 5.1 RED → GREEN `AppGridBackend.test.ts`, `PageContext.test.ts` (`createHttpBackendCall`, `getBackend`), `DbEntityList.test.tsx`, `BBRefUnit.test.ts`; vitest ui 103 / tms 24; tsc = baseline; commit `3e442de`
- [x] 5.2 Unit screen calls → `pageContext.createHttpBackendCall` (`UnitPage`, `UnitEditor` via popup page context); RED `unitScreenCalls.test.tsx` → GREEN; commit `a5784e4`
- [x] 5.3 Company build fix after `develop` merge (`16b26af`) + Company screen calls → `pageContext.createHttpBackendCall` (`19ec0e4`); shared `backendFailMessage`
- [x] 5.4 Convention: screens use `pageContext.createHttpBackendCall` (fleet/GPS/demo + Unit archive); `AppContext.createHttpBackendCall` deprecated; convention test · `ai/page-context-calls` `45fb35a`
