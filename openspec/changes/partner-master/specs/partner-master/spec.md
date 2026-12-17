## ADDED Requirements

### Requirement: Partner header is a legal entity shared down the company tree
The system SHALL store each partner once in `core_partner` with `code`, `name`, `short_name`, `legal_type` (`COMPANY`/`INDIVIDUAL`), `tax_code`, `parent_partner_id`, address and geo ids, `phone`, `email`, `website`, `source`, `note` and `ref_legacy_id`. `company_id` SHALL be the owning company node; the partner SHALL be visible at that node and at every descendant company, and SHALL NOT be visible to companies outside that subtree. `code` (case-insensitive) and `tax_code` (when present, among non-deleted partners) SHALL be unique along the lineage: no other partner visible from the owning node or owned by one of its descendants may have the same value.

#### Scenario: Duplicate tax code rejected
- **WHEN** `save` creates a partner with `tax_code = "0101234567"` while an active partner with that tax code exists in the same company
- **THEN** it fails with error code `PARTNER_TAX_CODE_DUPLICATED`

#### Scenario: Duplicate tax code in a subsidiary rejected
- **WHEN** subsidiary X saves a partner with a tax code already used by a partner owned by its parent company P
- **THEN** it fails with error code `PARTNER_TAX_CODE_DUPLICATED`

#### Scenario: Same tax code in an unrelated company allowed
- **WHEN** company B, outside the tree of company A, saves a partner with a tax code already used by company A
- **THEN** the partner is created

#### Scenario: Parent partner visible in subsidiary
- **WHEN** subsidiary X calls `search` or `getById` for a partner owned by its parent company P
- **THEN** the partner is returned

#### Scenario: Subsidiary partner not visible to sibling
- **WHEN** subsidiary Y calls `getById` for a partner owned by its sibling X
- **THEN** it fails with `NOT_FOUND`

#### Scenario: Company isolation
- **WHEN** company B, outside the tree of company A, calls `search` or `getById` for a partner of company A
- **THEN** no partner is returned (`getById` fails with `NOT_FOUND`)

#### Scenario: Concurrent creates along the lineage
- **WHEN** parent P and subsidiary X save a partner with the same tax code at the same time
- **THEN** exactly one is created and the other fails with `PARTNER_TAX_CODE_DUPLICATED` (never a raw database error)

#### Scenario: getById returns display labels
- **WHEN** `getById` returns a partner with a parent partner, country, province and ward
- **THEN** the result carries `parentPartnerLabel`, `countryLabel`, `provinceLabel` and `wardLabel`, resolved by join and not stored on `core_partner`

#### Scenario: Individual without tax code
- **WHEN** `save` creates a partner with `legal_type = INDIVIDUAL` and no tax code
- **THEN** the partner is created

### Requirement: Partner code generation
When `code` is blank on create, the system SHALL generate `P` followed by a 6-digit, zero-padded sequence number shared by the whole company tree (the counter is keyed by the root company of the lineage). A user-supplied code SHALL be trimmed and kept.

#### Scenario: Auto code
- **WHEN** the first partner of a company tree is saved without a code
- **THEN** its code is `P000001`

#### Scenario: Parent and subsidiary share the counter
- **WHEN** parent P creates its first partner and then subsidiary X creates its first partner, both without a code
- **THEN** their codes are `P000001` and `P000002`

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
A partner SHALL hold zero or more of the roles `CUSTOMER`, `SUBCONTRACTOR`, `CARRIER`, `AGENT`. A role exists iff its 1-1 row exists in `core_partner_customer`, `core_partner_subcontractor`, `core_partner_carrier` or `core_partner_agent` (at most one row per `partner_id`, enforced by a unique constraint). The flags `is_customer`, `is_subcontractor`, `is_carrier`, `is_agent` on `core_partner` SHALL always equal role-row existence and SHALL be updated in the same transaction. An `ACTIVE` partner SHALL hold at least one role.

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
Customer role SHALL store `customer_group`, salesman (`salesman_account_id`, `salesman_name`), `payment_term_days`, `credit_limit`, `currency`, `vat_rate`, `status` (`ACTIVE`/`ON_HOLD`), `portal_enabled`. Subcontractor role SHALL store `onboarding_status` (`DRAFT`/`APPROVED`/`SUSPENDED`/`BLACKLISTED`), `level`, `operating_area`, `key_route`, `vat_rate`, `payment_term_days`, `contract_no`, `contract_expiry`, `portal_enabled`. Carrier role SHALL store `carrier_type` (`SHIPPING_LINE`/`AIRLINE`/`RAIL`), `scac_code` (2–4 letters, unique per company when present), `iata_designator` (2 characters), `awb_prefix` (3 digits, unique per company when present). Agent role SHALL store `agreement_no`, `agreement_valid_from`, `agreement_valid_to`, `settlement_currency`, `profit_share_percent`, `network`, `iata_code` (provisional, pending business confirmation).

#### Scenario: Duplicate SCAC rejected
- **WHEN** a carrier is saved with `scac_code = "ONEY"` while another carrier in the company has it
- **THEN** it fails with error code `CARRIER_SCAC_DUPLICATED`

#### Scenario: Duplicate AWB prefix rejected
- **WHEN** a carrier is saved with `awb_prefix = "738"` while another carrier in the company has it
- **THEN** it fails with error code `CARRIER_AWB_PREFIX_DUPLICATED`

#### Scenario: Invalid AWB prefix
- **WHEN** a carrier is saved with `awb_prefix = "73A"`
- **THEN** it fails with error code `CARRIER_AWB_PREFIX_INVALID`

#### Scenario: getById returns role data
- **WHEN** `getById` is called on a partner that is customer and carrier
- **THEN** the result contains the header, the customer block and the carrier block, and no subcontractor or agent block

### Requirement: Contacts, locations, owners
A partner SHALL own lists of contacts (`full_name`, `position`, `phone`, `email`, `purpose` `GENERAL`/`BILLING`/`OPERATION`/`DISPATCH`/`CONTAINER_HANDLER`/`TRUCK_HANDLER`, `is_primary`, `note`, `portal_access`, `account_id`), locations (link to `core_location` with `usage` `PICKUP`/`DELIVERY`/`BOTH`/`OFFICE`/`DEPOT`, contact, `third_party_code`, `is_default`; unique `(partner_id, location_id, usage)`) and owners (`account_id`, `full_name`, `role` `SALE_MAN`/`SALE_MANAGER`/`CUSTOMER_SERVICE`/`PURCHASING`, `capability` `READ`/`WRITE`; unique `(partner_id, account_id, role)`). Saving a partner SHALL replace these lists (items missing from the payload are deleted). At most one contact SHALL be primary and one location default per usage.

#### Scenario: Two primary contacts rejected
- **WHEN** `save` is called with two contacts marked `is_primary`
- **THEN** it fails with error code `PARTNER_PRIMARY_CONTACT_CONFLICT`

#### Scenario: Shared warehouse
- **WHEN** two partners link the same `core_location` id with usage `DELIVERY`
- **THEN** both links are saved and the location exists once

#### Scenario: Removed contact deleted
- **WHEN** a partner with contacts A and B is saved with only A
- **THEN** contact B no longer exists

### Requirement: Bill-to partners
A customer SHALL be linkable to zero or more bill-to partners in `core_partner_bill_to` (`customer_partner_id`, `bill_to_partner_id`, `is_default`, `note`, `company_id`; unique per customer, bill-to partner and company). Each link SHALL belong to the company that created it (`company_id`, set from the current company). A company SHALL see its own links and its ancestors' links, and SHALL change only its own. A bill-to partner SHALL hold the `CUSTOMER` role and SHALL be visible from the company that creates the link. At most one bill-to SHALL be default per customer and company. `getBillTos(customerId)` SHALL return the default of the nearest company in the current company's lineage first, and when no visible link exists the customer itself is the bill-to. The `CUSTOMER` role SHALL NOT be removable from a partner that is a bill-to of another customer in any company. Removing the `CUSTOMER` role from a partner SHALL delete that partner's own bill-to links in every company.

#### Scenario: Subsidiary bill-to is private to the subsidiary
- **WHEN** parent company P owns customer A, P links A → B, and subsidiary X links A → C (C owned by X)
- **THEN** a user in X sees both links, a user in P or in subsidiary Y sees only A → B

#### Scenario: Nearest company default wins
- **WHEN** P has default A → B and X has default A → C
- **THEN** `getBillTos(A)` from X returns C first, from Y returns B first

#### Scenario: Ancestor links are read-only
- **WHEN** a user in X saves A's bill-to list with the id of P's link A → B changed or omitted
- **THEN** P's link is unchanged, and a changed id fails with `NOT_FOUND`

#### Scenario: Bill-to partner must be visible from the creating company
- **WHEN** a user in Y links A → C, where C is owned by X
- **THEN** it fails with `NOT_FOUND`

#### Scenario: Removing CUSTOMER clears own bill-to links
- **WHEN** A has bill-to links in P and X and its `CUSTOMER` role is removed
- **THEN** no `core_partner_bill_to` row with `customer_partner_id = A` remains

#### Scenario: Concurrent role removal and bill-to link
- **WHEN** one transaction links A → B while another removes B's `CUSTOMER` role
- **THEN** exactly one succeeds: either the link is saved and removal fails with `PARTNER_IS_BILL_TO`, or the role is removed and the link fails with `PARTNER_BILL_TO_NOT_CUSTOMER`

#### Scenario: Bill-to with its own tax code
- **WHEN** customer A (tax code 0101…) is linked to partner B (tax code 0309…, role CUSTOMER) as default bill-to
- **THEN** `getBillTos(A)` returns B first

#### Scenario: Bill-to must be a customer
- **WHEN** a bill-to link points to a partner that is only a carrier
- **THEN** it fails with error code `PARTNER_BILL_TO_NOT_CUSTOMER`

#### Scenario: No bill-to configured
- **WHEN** `getBillTos(A)` is called and A has no bill-to links
- **THEN** A itself is returned

#### Scenario: Role removal blocked by bill-to use
- **WHEN** `removeRole(B, CUSTOMER)` is called while B is a bill-to of customer A
- **THEN** it fails with error code `PARTNER_IS_BILL_TO`

### Requirement: Branch name and short address on partner locations
`core_partner_location` SHALL hold `branch_name` and `short_address` (the shortened address the customer asks for). Trip information SHALL show the full `core_location` address in this version. The invoice SHALL use `short_address` when present. A branch with its own 13-digit tax code SHALL be a child partner linked through bill-to instead. For an order whose bill-to partner is the customer, the invoice address SHALL be the `short_address` of the customer's location on the order (delivery for imports, pickup for exports; the first location with a value); otherwise, or when no location has a value, it SHALL be the bill-to partner's header address. The order SHALL snapshot the invoice name, tax code, address and branch name.

#### Scenario: Location decides the invoice address
- **WHEN** customer A, billed itself, delivers to location L with `branch_name = "CN Bình Dương"` and an `short_address`
- **THEN** the order's invoice address is L's `short_address` and the branch name is "CN Bình Dương"

#### Scenario: Location ignored when billing another entity
- **WHEN** customer A delivers to location L with a `short_address` but the bill-to partner is B
- **THEN** the order's invoice address is B's header address

#### Scenario: Fallback to header
- **WHEN** customer A is billed itself and none of its locations on the order has a `short_address`
- **THEN** A's header address is used

### Requirement: Portal access for customer and subcontractor contacts
`grantPortalAccess(contactId)` SHALL create or reuse a `core_account` with `user_type = PARTNER`, link it to the contact (`account_id`) and set `portal_access = true`, only when the contact's partner holds `CUSTOMER` or `SUBCONTRACTOR` with `portal_enabled = true`. One person MAY be a contact of several partners with the same account. An account with `user_type = PARTNER` SHALL NOT be assigned an internal role. Turning off `portal_access`, `portal_enabled` or the role SHALL lock the account when it has no other contact with valid portal access. Portal RPCs SHALL only return data of the partners of the account's portal-enabled contacts.

#### Scenario: Grant on enabled customer
- **WHEN** `grantPortalAccess` is called for a contact of a customer with `portal_enabled = true`
- **THEN** the contact has an `account_id` whose `user_type` is `PARTNER` and `portal_access = true`

#### Scenario: Grant refused when portal disabled
- **WHEN** `grantPortalAccess` is called for a contact of a carrier, or of a customer with `portal_enabled = false`
- **THEN** it fails with error code `PARTNER_PORTAL_NOT_ALLOWED`

#### Scenario: Partner account cannot get internal roles
- **WHEN** an internal role is assigned to an account with `user_type = PARTNER`
- **THEN** it fails with error code `ACCOUNT_USER_TYPE_MISMATCH`

#### Scenario: Revoke locks the last access
- **WHEN** `revokePortalAccess` is called on the only portal-enabled contact of an account
- **THEN** the account is locked

#### Scenario: Data scoped to own partner
- **WHEN** a portal account linked only to customer A calls a portal search
- **THEN** no record of customer B is returned

#### Scenario: Portal at each company where it is granted
- **WHEN** portal access is granted for a contact of a partner owned by company P, with the external role assigned at P and at subsidiary X
- **THEN** the account can select P and X, and in each sees only records of its own partner

#### Scenario: No portal access by inheritance
- **WHEN** the external role is assigned only at P
- **THEN** the account cannot select a subsidiary of P (each company grants its own access — rbac-company-local-access, dev 2026-12-15)

### Requirement: External system codes
The system SHALL keep a catalog `core_external_system` (`code`, `name`, `owner_partner_id` nullable, `note`) owned by a company node and visible to its descendants; `code` SHALL be unique along the lineage. A partner SHALL hold at most one code per external system in `core_partner_ext_ref` (`partner_id`, `external_system_id`, `external_code`, `external_name`, `note`), and an `(external_system_id, external_code)` pair SHALL identify at most one partner. `getByExternalCode(systemCode, externalCode)` SHALL return that partner or nothing.

#### Scenario: Lookup by external code
- **WHEN** partner A has code `CUST-00781` in system `ERP_SAMSUNG` and `getByExternalCode("ERP_SAMSUNG", "CUST-00781")` is called
- **THEN** partner A is returned

#### Scenario: Same external code on two partners rejected
- **WHEN** partner B is saved with code `CUST-00781` in system `ERP_SAMSUNG` already used by partner A
- **THEN** it fails with error code `PARTNER_EXTERNAL_CODE_DUPLICATED`

#### Scenario: Two codes in one system rejected
- **WHEN** partner A is saved with two codes for system `ERP_SAMSUNG`
- **THEN** it fails with error code `PARTNER_EXTERNAL_SYSTEM_DUPLICATED`

#### Scenario: Catalog inherited by subsidiary
- **WHEN** system `MISA` is defined at parent company P and subsidiary X lists external systems
- **THEN** `MISA` is listed for X

#### Scenario: Duplicate system code in lineage rejected
- **WHEN** subsidiary X creates system code `MISA` while its parent P already has `MISA`
- **THEN** it fails with error code `EXTERNAL_SYSTEM_CODE_DUPLICATED`

### Requirement: Search partners
`search` SHALL take `SqlQueryParams` and return the company's `ACTIVE` partners by default, filterable by `roles` (any-of), `provinceId`, `storageState`, and a case-insensitive text search over `code`, `name`, `short_name`, `tax_code`, ordered by `short_name`/`name`, capped by the limit. Each row SHALL include the four role flags.

#### Scenario: Filter by role
- **WHEN** `search` is called with `roles = ["SUBCONTRACTOR"]`
- **THEN** only partners with `is_subcontractor = true` are returned

#### Scenario: Search by tax code
- **WHEN** `search` is called with text `"0101234567"`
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
The web UI SHALL provide a partner list filterable by role (all / customer / subcontractor / carrier / agent), an editor with one tab per enabled role plus contacts (with a grant / revoke portal action), locations (picking `core_location`, with branch name and short address), bill-to, external codes and owners, an external-system catalog screen, and a `BBRefPartner` autocomplete that accepts a `roles` filter.

#### Scenario: Picker restricted to subcontractors
- **WHEN** `BBRefPartner` is rendered with `roles={['SUBCONTRACTOR']}` and the user types
- **THEN** the backend `search` is called with `roles = ["SUBCONTRACTOR"]`

#### Scenario: Inherited bill-to links are read-only
- **WHEN** a user in subsidiary X opens customer A, which has a bill-to link created by parent P
- **THEN** the bill-to tab shows that link with its company and without edit or delete actions

#### Scenario: External-system picker follows the partner's owner
- **WHEN** a user in subsidiary X edits a partner owned by parent P and opens the external-system picker
- **THEN** only systems visible from P are offered

### Requirement: Self partner per company (rev 2.1)
Each company SHALL have exactly one self partner (`own_company = true`, role SUBCONTRACTOR) created with the company; it represents the company's own fleet. It SHALL NOT be archived, lose role SUBCONTRACTOR, change its code or take another role (`PARTNER_SELF_READONLY`), and SHALL NOT be offered by customer, bill-to or carrier searches.

#### Scenario: Self partner created with the company
- **WHEN** a company is created
- **THEN** a partner with `own_company = true` and role SUBCONTRACTOR exists for it

#### Scenario: Self partner cannot be archived
- **WHEN** `changeStorageState` archives the self partner
- **THEN** it fails with `PARTNER_SELF_READONLY`

### Requirement: Vehicle and driver owner partner (rev 2.1)
Vehicles and drivers SHALL reference an owner partner with role SUBCONTRACTOR visible to the company; a missing owner SHALL default to the self partner; another partner SHALL fail with `VEHICLE_OWNER_NOT_SUBCONTRACTOR`. Removing role SUBCONTRACTOR from, or archiving, a partner that still owns active vehicles or drivers SHALL fail with `PARTNER_HAS_VEHICLES`.

#### Scenario: Default owner
- **WHEN** a vehicle is saved without owner
- **THEN** its owner is the company's self partner

#### Scenario: Owner still has vehicles
- **WHEN** role SUBCONTRACTOR is removed from a partner owning an active vehicle
- **THEN** it fails with `PARTNER_HAS_VEHICLES`
