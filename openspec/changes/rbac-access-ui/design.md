## Context

See proposal.md — Why. Full analysis, research (SAP Fiori, Dynamics 365, Salesforce `UserRecordAccess`, Odoo record rules, OWASP A01) and dev answers V1–V10: `designs/of1-tmsv2/rbac-access-ui.md` §2, §7, §8. Code base: `/c/OF1/of1-tms-platform/of1-tms/`, branch `ai/rbac`, after change `rbac-builtin-admin`.

Observed today: `CoreApps` has 8 `core.*` apps; only 4 security pages carry `app`; `RpcDispatcher.checkAppAccess` returns early when `app` is empty; `AccessStore.can` returns true before access loads; `EntityEditor` already takes `readOnly` and renders the footer only when editable; `EntityListEditor.isEditable() = !readOnly`.

## Goals / Non-Goals

**Goals:** closed-by-default catalog for apps and RPCs; `PUBLIC` read-only apps; view-only badge; Layer 1 edit / delete on forms and lists with a hook for per-record flags.

**Non-Goals:** Layer 2 — per-record `canEdit` / `canDelete` computed by the server, data level from entity base class, `OwnedEntity.department_id`, bulk delete reporting denied rows, search filtered by view scope (change `rbac-data-scope`, design §8.2–§8.4).

## Decisions

- **D1 Visibility on the backend declaration** — `AppDefinition...visibility(PUBLIC | ASSIGNED)`, column `security_app.visibility` (default `ASSIGNED`, CHECK). The client adds nothing: `getMyAccess` already lists `PUBLIC` apps. (dev V1)
- **D2 Public access** (EXTERNAL accounts get view `PARTNER`, not `BRANCH` — assumption, WP1) — `AccessLoader` adds, for each `PUBLIC` app absent from the merge, `AppAccess(view = BRANCH, write = delete = null, print = export = false)`; for `PUBLIC` apps the merge result is capped to view only (role rows cannot add write). Also when status is `UNPLACED` (status stays `UNPLACED`, apps then contain only `PUBLIC` ones). (V1, V7, V8)
- **D3 Closed RPCs** — `@RpcMethod` gets `shared = RpcShared.NONE | SELF | LOOKUP` (default `NONE`). `AppCatalogSync.validateRpcMethods` fails startup unless each method has exactly one of `app` / `shared != NONE`, and `LOOKUP` names start with search / get / load / find / convert. `checkAppAccess` skips only shared methods. Per-RPC classification: `designs/of1-tmsv2/rbac-app-inventory.md` §6 (11 `SELF`, 15 `LOOKUP` on system-level tables, 31 newly tagged). Declared on the method so there is no separate list to keep in sync. (V10, L1 = a)
- **D3b Explicit operation** — `AppOp` gets `NONE`, the new default of `@RpcMethod.op`. Startup fails when `app` is set and `op = NONE`; `shared` methods keep `NONE`. A forgotten op on a write method can no longer silently become `VIEW` (dev 2026-12-11; replaces the default `VIEW` and the name-based check). All 32 tagged methods already state `op` except reads → add `op = AppOp.VIEW` to them.
- **D3c Read-only transaction** (verified by `ReadOnlyRpcIT`: SQL writes and JPA inserts fail, JPA dirty changes are discarded; opt-out `@Transactional(NOT_SUPPORTED)`) — `RpcDispatcher` runs `op = VIEW` and `LOOKUP` calls inside `TransactionTemplate` with `readOnly = true`; inner `@Transactional` services join it, so PostgreSQL rejects writes (runtime net, dev 2026-12-11). Spring / Hibernate / pgjdbc propagation of read-only is `unverified` → proven by an IT (task 2.5).
- **D4 Enforcement switch** — **SUPERSEDED 2026-12-15 (dev): switch removed, access always enforced; tms-platform-admin prepares roles after a deploy (commit 8585f79).** Original: — property `of1.rbac.enforce-app-access` (default `false` until roles are rolled out, `true` in tests). Off ⇒ dispatcher logs `RBAC would-deny account=… company=… app=… op=…` and proceeds; `MyAccess.enforced` tells the client to show everything (badge still computed). Needed because the catalog is synced from code at startup, so roles can only be created after the tagged code is deployed.
- **D5 Badge** — `isViewOnly(app)` in `AccessStore.ts`, `ViewOnlyBadge` in `webui/ui`, used by `AppGrid.tsx`, `Sidebar.tsx`, `AppPage.tsx`. (V2)
- **D6 `rowAccess`** — new `webui/ui/src/app/access/rowAccess.ts`: `canEdit = row.canEdit ?? can(app,'WRITE')`, `canDelete = row.canDelete ?? can(app,'DELETE')`. Page app id set by host `AppPage.tsx` on `PageContext` (`getApp()`); popups inherit it. `EntityEditor`: `readOnly = props.readOnly || !canEdit`, delete action by `canDelete`. `DbEntityList`: create action by `can(app,'WRITE')`. Custom screens call `AccessStore` / `rowAccess` directly. (design §8.4–§8.5)
- **D7 Record flags named `canEdit` / `canDelete`** (two flags, not `isEditor`): write and delete scopes differ.

## Risks / Trade-offs

- Tagging every RPC touches all modules → large but mechanical diff; startup check catches misses.
- Switch left off in production = no enforcement → rollout checklist in tasks; the log shows what would be denied.
- A wrong app id on a page hides it from everyone → registry test against `listApps`.

## Migration Plan

1. Deploy with switch off; changeset adds `security_app.visibility`.
2. Platform admin marks the classification already in code (`PUBLIC` apps), creates SYSTEM roles, companies copy and assign.
3. Review would-deny logs; set `of1.rbac.enforce-app-access=true`. Rollback = set it back to `false`.

## Open Questions

None blocking. Assumptions: V6 = Layer 1 now (dev "ok chốt" 2026-12-11 on the proposal that recommended it); D4 switch default `false`; which existing apps are `PUBLIC` — AI proposes a list in task 2.1 for dev approval.
