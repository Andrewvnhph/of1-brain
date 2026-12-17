## Purpose

Lưu đơn vận chuyển khách book (bill) của một công ty: thông tin hàng, điểm dừng, container, thầu phụ dự kiến, và trạng thái bill suy ra từ việc thực hiện.
EN: store the customer's transport booking (bill) per company with cargo, stops, containers, the planned subcontractor and a derived status.

## ADDED Requirements

### Requirement: Bill header is company-scoped
The system SHALL store each bill in `tms_bill` owned by the current company, taken from the client context and never from the request body. Codes SHALL come from the company counter (`BL<yyMM>/<6 digits>`) and be unique per company. Times SHALL be stored with time zone. Display names SHALL be resolved by join, not stored.

#### Scenario: Auto code per company
- **WHEN** `save` creates a bill without a code
- **THEN** the bill gets the next code of the company counter, unique within the company

#### Scenario: Company isolation
- **WHEN** company B calls `getById` for a bill of company A
- **THEN** it fails with `NOT_FOUND`

#### Scenario: Optimistic concurrency
- **WHEN** two users load the same bill and both save, the second with a stale `version`
- **THEN** the second save fails with `CONFLICT`

#### Scenario: Labels by join
- **WHEN** `getById` returns a bill
- **THEN** it carries `customerLabel`, `carrierLabel`, `plannedSubcontractorLabel` and `picLabel` resolved by join

### Requirement: Bill partners hold the matching role
Customer and bill-to SHALL be partners with role CUSTOMER, carrier with role CARRIER and planned subcontractor with role SUBCONTRACTOR, all visible to the company. When bill-to is omitted the customer's default bill-to SHALL be used.

#### Scenario: Wrong role rejected
- **WHEN** `save` sets the planned subcontractor to a partner without role SUBCONTRACTOR
- **THEN** it fails with `BILL_PARTNER_ROLE_INVALID`

#### Scenario: Default bill-to
- **WHEN** `save` creates a bill without bill-to for a customer that has a default bill-to
- **THEN** the bill's bill-to is that default

### Requirement: Bill stops are an ordered list with a stop type
A bill SHALL have stops with a unique `seq`, a `stop_type` in `EMPTY_PICKUP`, `PICKUP`, `DELIVERY`, `EMPTY_RETURN`, `CUSTOMS`, `OTHER`, and a location. A stop used by a leg that is on a trip SHALL NOT be removed or re-sequenced. A bill SHALL NOT be confirmed without at least one `PICKUP` and one `DELIVERY`.

#### Scenario: Stops returned in order
- **WHEN** `save` sends stops 10 EMPTY_PICKUP, 20 PICKUP, 30 DELIVERY, 40 EMPTY_RETURN
- **THEN** `getById` returns them ordered by seq

#### Scenario: Stop in use cannot be removed
- **WHEN** `save` omits or re-sequences a stop that belongs to a leg assigned to a trip
- **THEN** it fails with `BILL_STOP_IN_USE`

#### Scenario: Confirm requires pickup and delivery
- **WHEN** `confirm` is called on a bill without a `DELIVERY` stop
- **THEN** it fails with `BILL_STOPS_INCOMPLETE`

### Requirement: Containers are one row each
A bill SHALL store containers as rows with a container type (unit id), optional number, seal and gross weight. The number SHALL be unique within the bill. A number failing the ISO 6346 check digit SHALL be rejected unless the request sets `checkDigitOverride`. A container referenced by a freight unit SHALL NOT be deleted.

#### Scenario: Duplicate container rejected
- **WHEN** `save` sends two containers numbered `MSKU1234565`
- **THEN** it fails with `BILL_CONTAINER_DUPLICATED`

#### Scenario: Wrong check digit
- **WHEN** `save` sends `MSKU1234560` without override
- **THEN** it fails with `BILL_CONTAINER_CHECK_DIGIT`; with `checkDigitOverride` it is saved

#### Scenario: Container without number
- **WHEN** `save` sends a `40HC` container with no number
- **THEN** it is saved

#### Scenario: Container in use
- **WHEN** `save` omits a container that a freight unit references
- **THEN** it fails with `BILL_CONTAINER_IN_USE`

### Requirement: Street turn link
An export bill container MAY reference the import container it reuses (`round_use_from_container_id`, same company). Setting it SHALL cancel the import container's unfinished empty-return leg stop (or its whole leg when that leg holds only empty-return stops).

#### Scenario: Street turn cancels empty return
- **WHEN** an export container is linked to import container C whose unit's leg is `OPEN` with stops PICKUP, DELIVERY, EMPTY_RETURN
- **THEN** the EMPTY_RETURN stop is removed from that leg, and the import unit no longer waits for an empty return

#### Scenario: Cross-company reuse rejected
- **WHEN** the referenced container belongs to another company
- **THEN** it fails with `CROSS_COMPANY`

### Requirement: Bill status lifecycle
A bill SHALL start in `DRAFT`. Users SHALL only `confirm` (DRAFT → CONFIRMED), `complete` (from `DELIVERED`) or `cancel` (only when no leg is `IN_TRANSIT` or `DONE`). The statuses `PLANNING`, `PLANNED`, `IN_TRANSIT` and `DELIVERED` SHALL be set only by the roll-up, which SHALL NOT change the bill's `version`.

#### Scenario: Status not settable
- **WHEN** `save` sends `status = DELIVERED`
- **THEN** the value is ignored

#### Scenario: Roll-up does not cause conflicts
- **WHEN** a user has loaded a bill and a dispatcher then assigns one of its legs (bill becomes `PLANNED`)
- **THEN** the user's save with the loaded `version` succeeds and keeps status `PLANNED`

#### Scenario: Cancel blocked once moving
- **WHEN** `cancel` is called on a bill with a leg `IN_TRANSIT`
- **THEN** it fails with `INVALID_STATE`

#### Scenario: Cancel releases planned legs
- **WHEN** `cancel` is called on a bill whose legs are on trips without events
- **THEN** the bill is `CANCELLED`, its legs are `CANCELLED` and removed from those trips, and those trips' stops are regenerated

### Requirement: Quick bill from the dispatch screen
`quickCreateBill` SHALL create a `CONFIRMED` bill from customer, pickup, delivery, date, vehicle type or containers and quantities, with its default units and legs, in one call. It SHALL require `WRITE` on app `tms.dispatch` and SHALL NOT require `WRITE` on app `tms.bill`. Missing commercial data (bill-to, salesman / PIC, booking / BL) SHALL be allowed and flagged `missingInfo`. A typed address with no location SHALL create a location in `DRAFT` verify status.

#### Scenario: Phone order entered by a dispatcher
- **WHEN** a dispatcher calls `quickCreateBill` with customer Z, pickup Quận 7, delivery Thủ Đức, 18/12, type 2.5T
- **THEN** a `CONFIRMED` bill with one `OPEN` leg exists and it is flagged `missingInfo`

#### Scenario: New address becomes a draft location
- **WHEN** the delivery address is typed and matches no location
- **THEN** a location with verify status `DRAFT` is created and used by the stop

#### Scenario: Dispatcher without bill write access
- **WHEN** a user with `tms.dispatch` WRITE and only `tms.bill` VIEW calls `quickCreateBill`
- **THEN** the bill is created

### Requirement: Partners in use keep their role
A partner SHALL NOT lose the role CUSTOMER, SUBCONTRACTOR or CARRIER, and SHALL NOT be archived, while a bill that is not COMPLETED or CANCELLED (or a trip that is not finished, for SUBCONTRACTOR) references it in that role; the refusal SHALL be `PARTNER_IN_USE_BY_TMS` with the counts of referencing bills and trips. Finished bills and trips SHALL NOT block.

#### Scenario: Customer of an open bill
- **WHEN** `removeRole(CUSTOMER)` runs on a partner that is the customer of a CONFIRMED bill
- **THEN** it fails with `PARTNER_IN_USE_BY_TMS` and params `billCount` = 1

#### Scenario: Subcontractor of an open trip
- **WHEN** a partner that is the subcontractor of a DISPATCHED trip is archived
- **THEN** it fails with `PARTNER_IN_USE_BY_TMS`

#### Scenario: Only finished bills
- **WHEN** every bill of a customer is COMPLETED or CANCELLED and `removeRole(CUSTOMER)` runs
- **THEN** the role is removed

### Requirement: Bill search across permitted companies
`search` SHALL accept filters on status, customer, direction, mode, requested delivery dates, planned subcontractor and text (code, file no, container no, booking/BL/HAWB). It SHALL exclude archived bills and SHALL return unit and unassigned-leg counts, `emptyReturnPending` and `subcontractorMismatch`. It MAY take `companyIds`; each SHALL be inside the caller's working company tree and SHALL grant `VIEW` on app `tms.bill` at that company itself (no inheritance from a parent company), else the call fails with `PERMISSION_DENIED`. Results from other companies SHALL be read-only.

#### Scenario: Search by container
- **WHEN** `search` is called with text `MSKU1234565`
- **THEN** the bill holding that container is returned

#### Scenario: Mismatch flag
- **WHEN** a bill planned with subcontractor A has a leg on a trip whose subcontractor is B
- **THEN** it is returned with `subcontractorMismatch = true`

#### Scenario: Unpermitted company rejected
- **WHEN** `search` includes a child company where the user has `tms.bill` VIEW only at the parent company
- **THEN** it fails with `PERMISSION_DENIED`
