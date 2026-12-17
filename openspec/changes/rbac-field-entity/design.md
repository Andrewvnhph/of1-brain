## Context
See `designs/of1-tmsv2/rbac-field.md` §7–§8 (analysis of options A–F, A', D; decisions 8.1; implementation 8.2; work breakdown 8.3).

## Goals / Non-Goals
Goals: one column rule per table for every app, SQL and save path. Non-goals: row scope of joined tables (`rbac-data-scope`),
alias-aware free-text search (`ALLOWED` keeps name matching), bulk JPQL / native writes (rule: client data through entities).

## Decisions
- Registration `@SecuredEntity`; groups per entity with `default_level`; levels granted per entity group.
- Read side inside `SqlQueryManager.queryForListCamel` using PgJDBC base table / column; entity results via Jackson modifier.
- Write side Hibernate interceptor; update keeps stored value, insert with a value ⇒ `FIELD_WRITE_DENIED`.
- Joined-table writes need only the screen app's Edit right.

## Risks / Trade-offs
- Spikes: interceptor state edit; base column metadata. Failure stops the change.
- Reworks merged v2 (app-based groups): migration and UI changes.
