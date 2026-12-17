# Tasks: sql-query-params

- [x] 1.1 RED `SqlQueryParamsTest` (11) + `SqlBuilderTest` (6) → GREEN: `SqlQueryParams`, filters, `OrderBy`, `DateUtil` strict parse, `SqlBuilder.ORDER_BY` / storage state / `MAX_RETURN`
- [x] 1.2 ITs rewritten to `SqlQueryParams` (RED) → services migrated (Unit, Company incl. `getTree`, Location, Geo, Account, GPSConfig, Transporter, Vehicle); 7 `*SearchRequest` removed
- [x] 1.3 Backend suite: 197 tests, 3 pre-existing failures (same as baseline)
- [x] 2.1 RED `ui/src/app/sql` tests → GREEN helpers (`sqlQueryParams`, `setSearchTerm`, `setParam`, `setOption`, `getOptions`, `setRange`, `setOrderBy`, `withParams`)
- [x] 2.2 RED entity / tms tests → GREEN: `BBRefEntityPlugin`, list plugins, `sqlParamsAdapter`, geo / fleet / account lists, `CompanyEditor.loadGeo`
- [x] 2.3 vitest ui 316 / tms 91 · host build ✓ · tsc no new errors
- [x] 3.1 Commit `43d15cb` on `ai/sql-query-params`
- [x] 3.2 `DbEntityListConfigTool.TOOLBAR_FILTERS` (of1-tms clone, cleaned) reading `plugin.searchParams.params` · `fde075b`
- [x] 3.3 Settings lists (Geo ×4, Account, Unit) use `TOOLBAR_FILTERS` · `5c46a13`
- [x] 3.4 Toolbar "Filters" button → `SqlSearchParamsPanel` (DB Search offcanvas) · `99bddb1`
- [ ] 3.5 Push / MR (waiting for dev)
