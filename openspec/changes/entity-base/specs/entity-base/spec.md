## ADDED Requirements

### Requirement: Three entity levels
Every JPA entity SHALL extend `PersistableEntity` (system-wide) or `CompanyEntity` (company-scoped); join tables with composite keys and seeded security catalogs are the only exceptions.

#### Scenario: company and account are persistable
- **WHEN** a company or an account is saved
- **THEN** it gets a `BIGINT` id, `version`, `storage_state`, `created_by`, `created_time`, `modified_by`, `modified_time`

### Requirement: Company tree on numeric ids
`CoreCompanyService` SHALL derive `root_id` and `parent_path` from numeric ids (`/<rootId>/…/<id>/`).

#### Scenario: new branch
- **WHEN** a branch is created under company 5 of root 1
- **THEN** its `root_id` is 1 and its `parent_path` is `/1/5/<branchId>/`

### Requirement: Fleet data is company-scoped
`Vehicle`, `Transporter`, `GPSConfig` SHALL carry `company_id`, filled from the request's company on create, and their searches SHALL return only rows of the current company.

#### Scenario: another company's vehicle
- **WHEN** company A searches vehicles and a vehicle belongs to company B
- **THEN** that vehicle is not returned, and the same license plate may exist in A and B
