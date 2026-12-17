## Context
Design: `designs/of1-tmsv2/rbac-field.md` §9. Branch `ai/rbac-remove-override` from `ai/rbac-field-entity`.
## Decisions
Liquibase precondition (no ACTIVE override) + DROP TABLE; CoreApps without OVERRIDE (sync deprecates `core.override`); personal roles
are the only per-account grant (reason + expiry already in the UI).
## Risks
Production rows: the precondition halts the deploy instead of dropping them.
