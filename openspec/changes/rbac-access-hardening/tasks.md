## 1. Setup
- [x] 1.1 Dev approval (2026-12-12: "1 1 / 2 ok" — driver picker option 1, run pipeline + code)
- [x] 1.2 Branch `ai/rbac-access-hardening` from `ai/rbac-access-ui`; worktree in the session scratchpad

## 2. Backend [WP1] (TDD)
- [x] 2.1 RED/GREEN favorites by owner (`UIGridFavoriteServiceIT`): other owner ⇒ `NOT_FOUND`, unchanged; own ⇒ stored; check legacy NULL owners
- [x] 2.2 RED/GREEN company scope A (`CoreCompanyServiceIT` / scope IT): other tenant getById / save / move / changeStatus ⇒ `PERMISSION_DENIED`; search / getTree only the subtree; new root / detach ⇒ platform admin only; platform admin unlimited
- [x] 2.3 RED/GREEN `CompanyUserService.accountOptions` (`core.member` WRITE): ≥ 2 chars, ≤ 50 rows, members excluded, columns
- [x] 2.4 RED/GREEN `AccessLoader` one placement query (existing tests unchanged + query count / behaviour test)

## 3. Frontend [WP2] (TDD)
- [x] 3.1 RED/GREEN vitest `AccountPickPlugin` calls `CompanyUserService.accountOptions`, search mode by default, hint for ≥ 2 chars

## 4. Review
- [x] 4.1 All tests (`./gradlew test`, vitest ui / tms, tsc counts) + independent review; fix CRITICAL / HIGH
- [x] 4.2 Rollout note: role templates using the vehicle form grant `fleet.transporter` VIEW; Summary; commit on branch; remove worktree

## Rollout note (4.2)
- Role templates whose users work on the vehicle form (e.g. Dispatcher) grant `fleet.transporter` VIEW (driver picker reuses `TransporterService.searchTransporters`, dev 2026-12-12). Personal data masking comes with `rbac-field` (backend).
- Review fixes `917357f`: picker wildcards literal + ACTIVE accounts only; company row filter fails closed; favorites need a caller account.
- Open (product, not fixed): a non-admin with `core.company` WRITE can deactivate / rename their own working company; picker shows an empty grid until 2 characters (no hint).
