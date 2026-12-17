## 1. Setup
- [x] 1.1 Dev approval to code in the product repo (RED gate) — approved 2026-12-11 ("ok duyệt")
- [x] 1.2 Branch `ai/rbac-access-ui` from `ai/rbac-builtin-admin`; temporary worktree in the session scratchpad; baseline `./gradlew test` + `pnpm test` + `tsc` error counts

## 2. Catalog (BE, TDD)
- [x] 2.1 List every existing app / page and `@RpcMethod` per module with a proposed app id and visibility → `designs/of1-tmsv2/rbac-app-inventory.md`; dev approved 2026-12-11 (no `PUBLIC` app yet; L1 a, L2 delete, L3 ok, L4 remove tiles)
- [x] 2.2 [WP1] RED `AppCatalogSyncIT`: visibility stored (default `ASSIGNED`); RPC with neither `app` nor `shared` fails startup; both set fails; `LOOKUP` on a non-read name fails; `SELF` / `LOOKUP` allowed without role
- [x] 2.3 [WP1] RED `AccessLoaderIT`: `PUBLIC` app present with view `BRANCH` for an account with no role; present when `UNPLACED`; role write on a `PUBLIC` app does not appear in the result
- [x] 2.4 [WP1] RED `SecurityRoleServiceIT` / `OverrideServiceIT`: write / delete / print / export on a `PUBLIC` app → `ROLE_APP_INVALID`
- [x] 2.5 [WP1] RED `RpcDispatcherAccessTest`: switch on → denied; switch off → allowed + would-deny log; empty `app` no longer skipped; `app` with `op = NONE` fails startup. RED `ReadOnlyRpcIT`: a `VIEW` method (and a `LOOKUP` one) that updates a row fails and the row is unchanged; a `WRITE` method still writes
- [x] 2.6 [WP0+WP1] GREEN changeset `security_app.visibility`, `AppDefinition.visibility`, `AppVisibility`, `RpcMethod.shared` + `RpcShared`, `AppOp.NONE` default + explicit `op = AppOp.VIEW` on tagged reads, read-only transaction in `RpcDispatcher`, `AppCatalogSync`, `AccessLoader`, `RoleRules`, `RpcDispatcher`, property `of1.rbac.enforce-app-access`, `MyAccess.enforced`
- [x] 2.7 [WP2] Tag every `@RpcMethod` and declare every app in the catalogs (per 2.1)

## 3. Client (TDD)
- [x] 3.1 [WP3] RED vitest `rowAccess` (flag wins, fallback to app access, delete independent of write), `isViewOnly` (view only, has write, parent with children), `AccessStore` with `enforced = false`
- [x] 3.2 [WP4] RED vitest registry check: every `AppConfig` / `AppChild` has an `app` present in the catalog list
- [x] 3.3 [WP3] RED vitest `EntityEditor` (no write → read-only, no save, no delete; `canEdit = false` → read-only) and `DbEntityList` (no write → no create action)
- [x] 3.4 [WP3+WP4] GREEN `rowAccess.ts`, `isViewOnly`, `ViewOnlyBadge`, `PageContext.getApp()` set in `AppPage.tsx`, `EntityEditor`, `DbEntityList`, `AppGrid` / `Sidebar` / `AppPage` badge, `RoleMatrix` locks `PUBLIC` apps
- [x] 3.5 [WP4] Tag every registry entry in `webui/tms` / `webui/host` (per 2.1); `my-access` stays a shell page; remove the 9 placeholder tiles from `webui/host/src/home/apps.ts` (L4)

## 4. Review
- [x] 4.1 `./gradlew test` + `pnpm test` green; no new `tsc` errors; `/code-review`; fix CRITICAL / HIGH
- [x] 4.2 Update `openspec/changes/rbac/specs/rbac/spec.md` ("Methods without `app` SHALL behave as before"); brainstorm Summary; commit on `ai/rbac` (no merge); remove worktree
- [x] 4.3 Rollout note for the dev: switch off → create roles → read would-deny logs → switch on

### Rollout note (4.3)
1. Deploy with `of1.rbac.enforce-app-access=false` (production default; profile `dev` sets `true`).
2. Platform admin creates SYSTEM roles per app (catalog = `listApps`); companies copy them and assign departments.
3. Watch `RBAC would-deny account=… company=… app=… op=…` in the logs until only expected denials remain.
4. Set `OF1_RBAC_ENFORCE_APP_ACCESS=true`. Rollback = set it back to `false`.
5. Before enforcing, give roles that use pickers the second app they call (review M4: vehicle editor → `fleet.transporter` VIEW; add company user → `core.account` VIEW) or add picker RPCs on the owning app.
