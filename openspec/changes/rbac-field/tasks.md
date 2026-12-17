## 0. WP0 — contracts (AI)
- [x] 0.1 AppDefinition: FieldGroupDef.mask, searchSql, entity; session fieldColumns; Liquibase R1 changeset for fleet.transporter#pii
## 1. WP1 — backend
- [x] 1.1 RED: FieldAccessFilter (hidden removed, masked partial), dispatcher post-process (List<Map>, Map, entity), filter / sort stripping
- [x] 1.2 RED: FieldAccessGuard (search SQL by ids, overwrite non-WRITE columns, new record empty, unknown id NOT_FOUND)
- [x] 1.3 RED: declared-column check (search SQL keys + entity properties, not id); declare fleet.transporter#pii; TransporterSearchSql ids
## 2. WP2 — frontend
- [x] 2.1 RED: AccessStore fieldColumns; DbEntityList removes HIDDEN, read-only MASKED/READ, saved views/favs skip, access reload recomputes
- [x] 2.2 RED: list save sends only WRITE columns; EntityEditor hides / read-only fields
## 3. Integration + review
- [x] 3.1 merge, all tests, independent review, docs
## 4. v2 — user-defined column groups (dev 2026-12-15, design §6)
- [x] 4.0 [WP0] `security_field_group.mask`, FieldGroupService contract (dd33b63)
- [x] 4.1 [WP4] backend: FieldGroupCatalog from DB, securable columns, FieldGroupService, sync no longer owns groups, `restrictedColumns` search exclusion
- [x] 4.2 [WP5] frontend: "Nhóm cột" page + editor, error texts
- [x] 4.3 integration, tests, independent review
