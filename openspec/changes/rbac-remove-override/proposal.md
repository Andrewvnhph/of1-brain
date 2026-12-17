## Why
Overrides (`security_account_app_override`) and personal roles both add rights for one account at one company with a reason and an
expiry. Since rbac-field-entity, overrides no longer carry column levels, so a complete temporary grant needs a role anyway. Comparable
systems grant one-off rights with expiring role / permission-set assignments only. Dev 2026-12-16: remove overrides now (no data yet).

## What Changes
- **BREAKING** Remove overrides: table, app `core.override`, RPC `OverrideService`, access source OVERRIDE, admin screens.
- Temporary / one-off rights are personal roles with an expiry and a reason (already supported).

## Capabilities
### New Capabilities
- `rbac-remove-override`: access comes only from department roles, personal roles and the built-in admin.
### Modified Capabilities
<!-- rbac: overrides removed (Q32 superseded). -->

## Impact
Core security (loader, admin services, catalog), Liquibase (drop table with a no-active-override precondition), webui security screens.
