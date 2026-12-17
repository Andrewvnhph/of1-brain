## 0. WP0 — spikes + contracts (me)
- [x] 0.1 Spike: Hibernate interceptor edits currentState ⇒ UPDATE keeps the stored value
- [x] 0.2 Spike: PgJDBC base table / column on queryForListCamel results (aliases, joins)
- [x] 0.3 Liquibase: security_entity, field group entity_id + default_level, migrate pii
- [x] 0.4 @SecuredEntity, entity sync, FieldGroupCatalog by entity, RPC contracts, error codes
## 1. WP1 — read side
- [x] 1.1 queryForListCamel: base column map, drop filters / sorts, prune / mask rows; fieldAccess in RPC response
- [x] 1.2 Jackson modifier for secured entities in RPC results
## 2. WP2 — write side
- [x] 2.1 Interceptor: update keeps value, insert ⇒ FIELD_WRITE_DENIED; registration test; remove FieldAccessGuard.protect
## 3. WP3 — admin backend
- [x] 3.1 FieldGroupService per entity + default level; role / override grants per entity group; AccessLoader merge
## 4. WP4 — frontend
- [x] 4.1 Column groups page per entity; Role / Override "Bảo mật cột"; DbEntityList uses fieldAccess
## 5. Integration
- [x] 5.1 merge, all tests, independent review, docs
