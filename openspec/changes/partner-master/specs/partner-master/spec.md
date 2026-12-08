## ADDED Requirements

### Requirement: Partner header is a company-scoped legal entity
The system SHALL store each partner once per company in `core_partner` with `code`, `name`, `short_name`, `legal_type` (`COMPANY`/`INDIVIDUAL`), `tax_code`, address and geo ids, contact fields, invoice override fields, `third_party_code`, `source`, `note` and `ref_legacy_id`. `code` SHALL be unique per company case-insensitively. `tax_code`, when present, SHALL be unique per company among non-deleted partners. A partner of company A SHALL NOT be visible to company B.

#### Scenario: Duplicate tax code rejected
- **WHEN** `save` creates a partner with `tax_code = "0101234567"` while an active partner with that tax code exists in the same company
- **THEN** it fails with error code `PARTNER_TAX_CODE_DUPLICATED`

#### Scenario: Same tax code in another company allowed
- **WHEN** company B saves a partner with a tax code already used by company A
- **THEN** the partner is created

#### Scenario: Company isolation
- **WHEN** company B calls `search` or `getById` for a partner of company A
- **THEN** no partner is returned (`getById` fails with `NOT_FOUND`)

#### Scenario: Individual without tax code
- **WHEN** `save` creates a partner with `legal_type = INDIVIDUAL` and no tax code
- **THEN** the partner is created

### Requirement: Partner code generation
When `code` is blank on create, the system SHALL generate `P` followed by a 6-digit, zero-padded per-company sequence number. A user-supplied code SHALL be trimmed and kept.

#### Scenario: Auto code
- **WHEN** the first partner of a company is saved without a code
- **THEN** its code is `P000001`

#### Scenario: Duplicate code rejected
- **WHEN** `save` creates a partner with code `p000001` while `P000001` exists in the company
- **THEN** it fails with error code `PARTNER_CODE_DUPLICATED`

### Requirement: Vietnamese tax code format
For `legal_type = COMPANY` in country VN, `tax_code` SHALL be normalised (trim, remove spaces) and SHALL match 10 digits or 10 digits + `-` + 3 digits.

#### Scenario: Invalid tax code
- **WHEN** `save` is called with `tax_code = "12345"` for a VN company
- **THEN** it fails with error code `PARTNER_TAX_CODE_INVALID`

#### Scenario: Branch tax code accepted
- **WHEN** `save` is called with `tax_code = "0101234567-001"`
- **THEN** the partner is saved

### Requirement: One partner, multiple roles
A partner SHALL hold zero or more of the roles `CUSTOMER`, `SUBCONTRACTOR`, `CARRIER`. A role exists iff its 1-1 row exists in `core_partner_customer`, `core_partner_subcontractor` or `core_partner_carrier` (at most one row per `partner_id`, enforced by a unique constraint). The flags `is_customer`, `is_subcontractor`, `is_carrier` on `core_partner` SHALL always equal role-row existence and SHALL be updated in the same transaction. An `ACTIVE` partner SHALL hold at least one role.

#### Scenario: Customer becomes subcontractor
- **WHEN** `addRole(id, SUBCONTRACTOR, payload)` is called on an existing customer
- **THEN** no new partner is created, a `core_partner_subcontractor` row exists and `is_customer` and `is_subcontractor` are both true

#### Scenario: Remove role clears flag
- **WHEN** `removeRole(id, CUSTOMER)` is called on a partner that is customer and carrier
- **THEN** the customer row is deleted, `is_customer` is false and `is_carrier` stays true

#### Scenario: Last role cannot be removed from active partner
- **WHEN** `removeRole` would leave an `ACTIVE` partner with no role
- **THEN** it fails with error code `PARTNER_ROLE_REQUIRED`

### Requirement: Role attributes
Customer role SHALL store `customer_group`, salesman (`salesman_account_id`, `salesman_name`), `payment_term_days`, `credit_limit`, `currency`, `vat_rate`, `job_tracking_rule_id`, `allow_tracking_app`, `disable_push_trip`, `status` (`ACTIVE`/`ON_HOLD`). Subcontractor role SHALL store `onboarding_status` (`DRAFT`/`APPROVED`/`SUSPENDED`/`BLACKLISTED`), `level`, `operating_area`, `key_route`, `vat_rate`, `payment_term_days`, `disable_push_fee`, `disable_push_trip`, `contract_no`, `contract_expiry`. Carrier role SHALL store `carrier_type` (`SHIPPING_LINE`/`AIRLINE`/`TRUCKING`/`RAIL`), `scac_code` (unique per company when present), `iata_code`, `deposit_recipient_type` (`NA`/`BEE`/`BEE_AUTHORIZED`/`CUSTOMER_OR_CONSIGNEE`), `free_time_days`.

#### Scenario: Duplicate SCAC rejected
- **WHEN** a carrier is saved with `scac_code = "ONEY"` while another carrier in the company has it
- **THEN** it fails with error code `CARRIER_SCAC_DUPLICATED`

#### Scenario: getById returns role data
- **WHEN** `getById` is called on a partner that is customer and carrier
- **THEN** the result contains the header, the customer block and the carrier block, and no subcontractor block

### Requirement: Contacts, locations, bank accounts, owners
A partner SHALL own lists of contacts (`full_name`, `position`, `phone`, `email`, `purpose` `GENERAL`/`BILLING`/`OPERATION`/`DISPATCH`/`CONTAINER_HANDLER`/`TRUCK_HANDLER`, `is_primary`), locations (link to `core_location` with `usage` `PICKUP`/`DELIVERY`/`BOTH`/`OFFICE`/`DEPOT`, contact, `third_party_code`, `is_default`; unique `(partner_id, location_id, usage)`), bank accounts (`bank_name`, `bank_branch`, `account_no`, `account_name`, `currency`, `is_default`) and owners (`account_id`, `full_name`, `role` `SALE_MAN`/`SALE_MANAGER`/`CUSTOMER_SERVICE`/`PURCHASING`, `capability` `READ`/`WRITE`; unique `(partner_id, account_id, role)`). Saving a partner SHALL replace these lists (items missing from the payload are deleted). At most one contact SHALL be primary, one bank account default, and one location default per usage.

#### Scenario: Two primary contacts rejected
- **WHEN** `save` is called with two contacts marked `is_primary`
- **THEN** it fails with error code `PARTNER_PRIMARY_CONTACT_CONFLICT`

#### Scenario: Shared warehouse
- **WHEN** two partners link the same `core_location` id with usage `DELIVERY`
- **THEN** both links are saved and the location exists once

#### Scenario: Removed contact deleted
- **WHEN** a partner with contacts A and B is saved with only A
- **THEN** contact B no longer exists

### Requirement: Fleets (internal and subcontractor)
The system SHALL store fleets in `tms_fleet` per company with `code` (unique per company, case-insensitive), `name`, `localized_name`, `ownership` (`INTERNAL`/`EXTERNAL`), `subcontractor_partner_id`, `fleet_type` (`TRUCK`/`MOTORBIKE`), `region_code`, coordinator, capability flags (`container_support`, `truck_support`, `floor_trailer_support`, `low_bed_trailer_support`), `has_gps`, `allow_request_ops`, `sort_index`, `note`, `ref_legacy_id`. An `EXTERNAL` fleet SHALL reference a partner holding the `SUBCONTRACTOR` role; an `INTERNAL` fleet SHALL NOT reference a partner. The subcontractor role SHALL NOT be removable while an active fleet references the partner.

#### Scenario: External fleet needs subcontractor
- **WHEN** a fleet with `ownership = EXTERNAL` is saved referencing a partner that is only a customer
- **THEN** it fails with error code `FLEET_SUBCONTRACTOR_REQUIRED`

#### Scenario: Internal fleet without partner
- **WHEN** a fleet with `ownership = INTERNAL` and no partner is saved
- **THEN** the fleet is created

#### Scenario: Role removal blocked by active fleet
- **WHEN** `removeRole(id, SUBCONTRACTOR)` is called while an active fleet references the partner
- **THEN** it fails with error code `PARTNER_HAS_ACTIVE_FLEET`

#### Scenario: Fleets of a subcontractor
- **WHEN** `CoreFleetService.search` is called with `subcontractorPartnerId = X`
- **THEN** only fleets of partner X are returned

### Requirement: Search partners
`search` SHALL return the company's `ACTIVE` partners by default, filterable by `roles` (any-of), `provinceId`, `storageState`, and a case-insensitive text search over `code`, `name`, `short_name`, `tax_code`, ordered by `short_name`/`name`, capped by `limit`. Each row SHALL include the three role flags.

#### Scenario: Filter by role
- **WHEN** `search` is called with `roles = ["SUBCONTRACTOR"]`
- **THEN** only partners with `is_subcontractor = true` are returned

#### Scenario: Search by tax code
- **WHEN** `search` is called with `search = "0101234567"`
- **THEN** the partner with that tax code is returned

#### Scenario: Archived excluded
- **WHEN** a partner is archived via `changeStorageState` and `search` is called without `storageState`
- **THEN** the archived partner is not returned

### Requirement: Lookup by tax code
`getByTaxCode` SHALL return the company's non-deleted partner with that normalised tax code, or nothing, so the UI can offer "add role to existing partner" instead of creating a duplicate.

#### Scenario: Existing partner found
- **WHEN** `getByTaxCode(" 0101234567 ")` is called and the partner exists
- **THEN** that partner is returned

### Requirement: Partner admin UI and picker
The web UI SHALL provide a partner list filterable by role (all / customer / subcontractor / carrier), an editor with one tab per enabled role plus contacts, locations (picking `core_location`), bank accounts and owners, and a `BBRefPartner` autocomplete that accepts a `roles` filter.

#### Scenario: Picker restricted to subcontractors
- **WHEN** `BBRefPartner` is rendered with `roles={['SUBCONTRACTOR']}` and the user types
- **THEN** the backend `search` is called with `roles = ["SUBCONTRACTOR"]`
