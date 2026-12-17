# Design: entity-base

See `designs/of1-tmsv2/entity-base.md` (§3 decisions D1–D6).

- D1 company/account ids `BIGINT`; all references follow (`parent_path` = `/1/5/`, header `X-Company-Id` parsed as Long).
- D2 one new changeset `20261210100000-entity-base.sql` drops + recreates; old changesets untouched; fleet tables truncated before `company_id NOT NULL`.
- D3 company create: insert with placeholder `root_id`/`parent_path`, flush for the IDENTITY id, then set the real values (same transaction).
- D4 `CoreCompany.status` (business) kept next to `storage_state` (archive).
- D5 fleet search filters `company_id = ClientContext.companyId`; uniques `(company_id, license_plate|identification_no|phone_number)`.
- D6 accounts created by IDENTITY; lookup key stays `keycloak_sub`.
