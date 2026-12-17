## 1. Setup
- [x] 1.1 Dev approval to code in the product repo (RED gate) — approved 2026-12-11 ("ok duyệt code rbac-builtin-admin")
- [x] 1.2 Work on branch `ai/rbac-builtin-admin` (from `develop`: `ai/rbac` already merged) in `/c/OF1/of1-tms-platform/of1-tms/` (temporary worktree in the session scratchpad); baseline `./gradlew :core:test` + `pnpm test`

## 2. Backend (TDD)
- [x] 2.1 RED `BuiltinAdminRoleSyncIT`: built-in `PLATFORM_ADMIN` created; new app + column group added at highest level / `WRITE`; deprecated app removed; idempotent; manual SYSTEM `PLATFORM_ADMIN` fails startup
- [x] 2.2 RED `PlatformAdminAccessIT` (access pkg): admin without membership → `OK` + full; no company → `OK` + full; source `BUILTIN` in `loadSources`; ordinary unplaced user still `UNPLACED`; no binding rows written; cache key separates the flag
- [x] 2.3 RED `BuiltinRoleLockIT`: save / changeStatus / delete / copy built-in → `ROLE_BUILTIN_READONLY`; search + getById return it marked built-in; `whereUsed` empty. RED `RpcDispatcherAccessTest`: admin allowed through access; flag + empty access → `PERMISSION_DENIED`. RED escalation test: admin passes via full access, not exemption
- [x] 2.4 GREEN changeset `<ts>-security-role-builtin.sql` (+ master changelog), `SecurityRole.builtin`, `AppCatalogSync` role sync, `AccessLoader` (signature, cache key, `BUILTIN`), `AccessSource.Type.BUILTIN`, callers (`ClientContextFilter`, `AccessService`, `RbacGuard`), remove bypass in `RpcDispatcher` + `RbacGuard.checkNoEscalation`, lock in `SecurityRoleService`

## 3. Frontend (TDD)
- [x] 3.1 RED vitest `AccessStore`: `platformAdmin` + no apps → `can()` false, `isUnplaced()` per status; full apps → true. RED `RoleEditor`: built-in role read-only, no copy / delete / status actions
- [x] 3.2 GREEN `AccessStore.ts`, `EffectiveAccessPanel.tsx` (source `PLATFORM_ADMIN (built-in, qua tms-platform-admin)`, drop the bypass line), `RoleEditor.tsx` / `RolePage.tsx` built-in badge

## 4. Review
- [ ] 4.1 `./gradlew :core:test` + `pnpm test` green; no new `tsc` errors; `/code-review`; fix CRITICAL / HIGH
- [ ] 4.2 Update `openspec/changes/rbac/specs/rbac/spec.md` (replace "Platform admin bypass" scenario and "Outside platform admin" wording); brainstorm Summary; commit on `ai/rbac` (no merge); remove worktree
