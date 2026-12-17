## Why

Column security is tied to apps (`AppDefinition.withSearch`, groups per app) and the save guard rereads the app's search SQL by ids.
That does not scale to SQL joining many tables or to screens (e.g. Bill / dispatch) that save several tables at once: joined
sensitive columns (driver phone on a bill) follow no rule, DTO saves are not protected, and every save reruns a joined query.
Dev 2026-12-16: secured entities get their own configuration, independent of apps, so every app joining a table follows one rule.

## What Changes

- **BREAKING** Column groups belong to a secured entity (table), not an app; entities are registered with `@SecuredEntity`.
- Each group has a default level (READ unless chosen); roles / overrides grant levels per entity group; no grant ⇒ default level.
- Reading: every `queryForListCamel` result is masked / pruned by the base table + column of each key (PgJDBC metadata), filters /
  sorts on restricted keys are dropped; secured entities in RPC results are masked / pruned on serialization.
- Writing: a Hibernate interceptor keeps stored values of columns below WRITE on update (silently) and rejects an insert that sets
  such a column (`FIELD_WRITE_DENIED`). `FieldAccessGuard.protect` (search-SQL reread) is removed.
- Saving a joined table from another screen needs only that screen's app Edit right plus the entity's column rule.
- Frontend reads `fieldAccess` (key → level) from RPC responses to drop / lock list columns; admin pages manage groups per entity.

## Capabilities

### New Capabilities
- `rbac-field-entity`: column security per secured entity, enforced on every SQL result, entity result and entity write.

### Modified Capabilities
<!-- rbac-field (app-based groups) is superseded; archived spec stays as history. -->

## Impact

- Core: `security/**` (catalog, access, admin), `sql/SqlQueryManager`, RPC serialization, Hibernate configuration, Liquibase.
- tms: `Transporter` gets `@SecuredEntity`; `FleetApps` loses `withSearch`.
- webui: Column groups page, Role / Override editors, `DbEntityList` field access.
- Data: migration of `security_field_group` (app ⇒ entity, default level); existing `pii` group kept.
