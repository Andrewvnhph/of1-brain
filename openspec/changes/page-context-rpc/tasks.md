## 1. Builder
- [x] 1.1 RED: `ui/src/app/backend/__tests__/HttpBackendCall.test.ts` (6 scenarios)
- [x] 1.2 `withNotify` + `NotifyOptions` in `HttpBackendCall.ts`, export from `backend/index.ts`; PageContext doc

## 2. Migration
- [x] 2.1 Security screens: `rpc(...)` → builder chain; writes `{ success: true }`; `securityApi.rpc` removed
- [x] 2.2 Company / Unit: hand-written `withFail + notificationShow` → `withNotify`
- [x] 2.3 Test fakes mirror the builder (`withNotify` + `withFail`)

## 3. Verify
- [x] 3.1 vitest ui 419 / tms 151; tsc tms 30 (baseline); host build ✓
- [x] 3.2 Rule frontend §5
- [x] 3.3 Merged into `ai/rbac` (fast-forward) + pushed origin 2026-12-11; MR pending
