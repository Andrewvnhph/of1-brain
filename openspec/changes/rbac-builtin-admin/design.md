## Context

Full design + research: `designs/of1-tmsv2/rbac-builtin-admin.md`. Code base: `/c/OF1/of1-tms-platform/of1-tms/`, branch `ai/rbac` (unmerged). Today `tms-platform-admin` sets `ClientContext.platformAdmin` and skips checks in `RpcDispatcher:89`, `RbacGuard:70`, `AccessStore.ts:40/43`; `AccessLoader` returns `UNPLACED` for it.

## Goals / Non-Goals

**Goals:** one access model for every account; platform admin gets a real, visible, locked full access set; future column masking / data scope need no admin branch.

**Non-Goals:** row filtering / column masking themselves (`rbac-data-scope`); company admin roles (stay CUSTOM copies of SYSTEM templates); Keycloak changes.

## Decisions

- **D1 Built-in role, virtual binding** (option D). Rejected: keep bypass (A); in-code full access without a role (B, invisible); seed + auto-assign at load (C: SYSTEM roles are never assigned, fake memberships in every company, writes on a read path, drift / lockout, reverses "no SYSTEM seed" 2026-12-07).
- **D2 Content from the catalog**, written by `AppCatalogSync` into `security_role_app` / `security_role_field_group`, so `AccessLoader.roleApps` reads it like any role. No hard-coded app list.
- **D3 Highest level** = view / write / delete `ORGANIZATION`, print + export, column groups `WRITE`.
- **D4 Loader signature** `load(accountId, companyId, platformAdmin)`, cache key `accountId:companyId:platformAdmin`; for the admin, skip `UNPLACED` and `NO_COMPANY`, prepend source `BUILTIN`, merge with ordinary sources.
- **D5 Flag kept only outside app access**: `RbacGuard:51`, `CompanyResolver`, SYSTEM role editing, TopBar label, `MyAccess.platformAdmin`.
- **D6 Lock** via `is_builtin` + `ROLE_BUILTIN_READONLY` on save / status / delete / copy.
- **D7 Code `PLATFORM_ADMIN`** (not `ADMIN`) to avoid clashing with a manual SYSTEM `ADMIN`; a manual SYSTEM `PLATFORM_ADMIN` fails startup.

## Risks / Trade-offs

- Changing the loader signature touches every caller → compile errors guide the change; covered by `AccessLoaderIT`.
- A Keycloak admin who is also a company member sees full access everywhere (same as today).
- New Liquibase changeset on an unmerged branch: add a new file rather than editing `security-rbac-v4` so environments that already ran it stay valid.

## Migration Plan

New changeset `<ts>-security-role-builtin.sql`: `is_builtin BOOLEAN NOT NULL DEFAULT FALSE`, partial unique index `WHERE is_builtin`, CHECK built-in ⇒ SYSTEM with no company / department. Role rows are created by the startup sync, not by Liquibase. Rollback: delete the built-in role row (its `security_role_app` / `security_role_field_group` rows first), then drop the column and index.

## Open Questions

None blocking. Assumptions A1–A5 in the design file (code name, highest level, no-company admin = OK, no copy, merge with ordinary sources).
