## Context

Chi tiết: `designs/of1-tmsv2/rbac-access-hardening.md` (hiện trạng §1, nghiên cứu §2, quyết định §3, thiết kế §4, work breakdown §5). Code: `/c/OF1/of1-tms-platform/of1-tms/`, nhánh `ai/rbac-access-hardening` từ `ai/rbac-access-ui`.

## Goals / Non-Goals

**Goals:** object-level checks on favorites and companies; tenant-safe account picker; one membership query per cache miss.

**Non-Goals:** column masking (`rbac-field`, backend); data scope on business records (`rbac-data-scope`); driver picker RPC (dev chose role grant); remount on company switch (already done by `AppShell`).

## Decisions

- **D1 Favorites by owner** — `findByIdAndCreatedByAccountId`; mismatch ⇒ `NOT_FOUND` so ids of others are not confirmed (OWASP IDOR).
- **D2 Company scope A** — `RbacGuard.checkCompanyInScope` on every target id (`getById`, `getTree` root, `save` id / parent, `move` id / parent, `changeStatus`); `search` / `getTree` rows limited to the working company subtree. New root or detach to root ⇒ platform admin only.
- **D3 Account picker** — `CompanyUserService.accountOptions(params)` on `core.member` WRITE (the screen that hosts it, as `memberOptions`); search ≥ 2 chars, ≤ 50 rows, members of the working company excluded.
- **D4 AccessLoader** — one placement query (member, category, has department) per compute.

## Risks / Trade-offs

- Company admins can no longer create a new organization root → platform admin does it (assumption A2).
- Account picker shows nothing until 2 characters are typed (assumption A1).
- Old favorites without `created_by_account_id` become unreachable for edit / delete (checked during coding; no backfill — A3).

## Migration Plan

No schema change. Deploy with the rest of RBAC; no rollback steps beyond reverting the branch.

## Open Questions

None blocking.
