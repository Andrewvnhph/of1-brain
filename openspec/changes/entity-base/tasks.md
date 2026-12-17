# Tasks: entity-base

## 1. Tests (red)
- [x] 1.1 CoreCompanyServiceIT: numeric ids, `/id/` paths, base audit columns
- [x] 1.2 AccountResolverTest / ClientContextFilterTest / CompanyResolverTest: Long ids
- [x] 1.3 Fleet IT: company_id auto-filled, search filtered by company, unique per company

## 2. Schema
- [x] 2.1 Changeset `20261210100000-entity-base.sql`
- [x] 2.2 Drop local schema, re-run Liquibase

## 3. Backend
- [x] 3.1 Entities + repositories (Company, Account, AccountCompany, UnitAlias)
- [x] 3.2 Security context Long ids (ClientContext, filter, resolvers, permission loader, audit listener)
- [x] 3.3 CoreCompanyService (D3), CoreAccountService, UIGridFavoriteService
- [x] 3.4 Fleet → CompanyEntity + SQL company filter

## 4. Frontend
- [x] 4.1 Company / account id types `number`; vitest, tsc, host build

## 5. Data / review
- [x] 5.1 Re-insert BEETRAN data
- [ ] 5.2 Push / MR waits for dev (review + report done)
