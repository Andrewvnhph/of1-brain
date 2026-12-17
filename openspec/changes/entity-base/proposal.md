# Proposal: entity-base

## Why
Entities follow three levels — `PersistableEntity` (system-wide), `CompanyEntity` (company-scoped), `OwnEntity` (owner/department, later with RBAC). Today `CoreCompany`, `CoreAccount`, `CoreUnitAlias` extend no base (UUID string ids, own timestamps), `CompanyEntity` is unused, and fleet data (vehicles, transporters, GPS configs) is not scoped to a company. There is no real data yet, so tables can be dropped and recreated.

## What changes
- `CoreCompany`, `CoreAccount`, `CoreUnitAlias` extend `PersistableEntity`; company/account ids become `BIGINT` IDENTITY.
- `CompanyEntity.companyId`, `PersistableEntity.createdByAccountId`, `ClientContext.accountId/companyId` become `Long`.
- `Vehicle`, `Transporter`, `GPSConfig` extend `CompanyEntity`; searches filter by the current company; uniques per company.
- One Liquibase changeset drops and recreates account/company/join tables and adjusts the others.
- Frontend company/account id types become `number`.

## Impact
- **BREAKING** schema (local DBs re-run the changeset; data is test data) and id JSON type (string → number) for company/account.
- RBAC (on hold) and partner designs now assume `BIGINT` company/account ids.
- Design: `designs/of1-tmsv2/entity-base.md`.
