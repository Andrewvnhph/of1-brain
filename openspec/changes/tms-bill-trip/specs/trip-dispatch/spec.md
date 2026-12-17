## Purpose

Chuyến xe: gán chặng của nhiều phần tách / bill / khách vào một xe, ghi xe, tài xế và thầu phụ bên ta trả tiền, gửi và xác nhận điều xe, ghi event thực hiện, khoá chuyến, và tổng hợp trạng thái lên phần tách và bill.
EN: trips carry legs of several bills and customers, record vehicle, driver and the paid subcontractor, go through dispatch confirmation, log events, lock, and roll statuses up.

## ADDED Requirements

### Requirement: Trip vehicle and driver
A trip SHALL be company-scoped with a code `TR<yyMMdd>/<4 digits>`. It SHALL reference vehicle and driver by id when picked from master data (ids MAY be empty) and SHALL always store a snapshot: plate, vehicle type code, trailer no, driver name, phone and id number. Picking a vehicle SHALL copy its plate, type, trailer and default driver. A typed plate that matches one master vehicle SHALL be linked to it. Later master-data edits SHALL NOT change the snapshot.

#### Scenario: Snapshot kept after master edit
- **WHEN** a trip picked vehicle 51C-123.45 with driver "Lái xe 1" and the driver is renamed in master data
- **THEN** the trip still shows "Lái xe 1"

#### Scenario: Typed plate linked to master
- **WHEN** `save` sends plate "51c12345" with no vehicle id and exactly one master vehicle has plate 51C-123.45
- **THEN** the trip references that vehicle and its snapshot plate is "51C-123.45"

#### Scenario: Ambiguous typed plate
- **WHEN** the typed plate matches vehicles of two different owners
- **THEN** it fails with `TRIP_VEHICLE_AMBIGUOUS`

#### Scenario: Vehicle of another company rejected
- **WHEN** `save` sets a vehicle id of another company
- **THEN** it fails with `CROSS_COMPANY`

#### Scenario: Save typed vehicle to master
- **WHEN** `saveVehicleToMaster` is called on a trip with typed plate `51D-678.90` and subcontractor B
- **THEN** a vehicle owned by B is created and linked to the trip, the snapshot is unchanged; if the plate already exists it fails with `TRIP_PLATE_EXISTS`

### Requirement: Trip subcontractor is the paid party
`subcontractor_partner_id` SHALL be the only real subcontractor of the trip: the party the company pays. It SHALL default to the picked vehicle's owner partner and SHALL be editable (role SUBCONTRACTOR), except that a vehicle owned by the company's own partner SHALL fix it to that partner. A trip with a typed vehicle SHALL require it before dispatch. When it differs from the vehicle owner the trip SHALL carry `ownerMismatch`. Editing a bill or freight unit SHALL never change it.

#### Scenario: Default from vehicle owner
- **WHEN** `save` picks a vehicle owned by subcontractor A
- **THEN** the trip's subcontractor is A

#### Scenario: Re-subcontracted truck
- **WHEN** the trip's subcontractor is changed to A while its vehicle is owned by B
- **THEN** the subcontractor is A and `ownerMismatch` is true

#### Scenario: Own fleet fixed
- **WHEN** the vehicle belongs to the company's own partner and `save` sets subcontractor A
- **THEN** it fails with `INVALID_STATE`

#### Scenario: Own fleet needs a master vehicle
- **WHEN** the subcontractor is the company's own partner and the plate is typed with no vehicle id
- **THEN** `dispatch` fails with `TRIP_VEHICLE_REQUIRED`

#### Scenario: Planned subcontractor not propagated
- **WHEN** the bill's planned subcontractor changes from A to C after its leg is on a trip of B
- **THEN** the trip's subcontractor stays B

### Requirement: Assign and unassign legs
`assignLegs` SHALL attach `OPEN` legs of the current company to a `DRAFT` or `PLANNED`, unlocked trip of the same company. Legs of different bills and customers SHALL be allowed. Assignment SHALL be atomic: if any leg is not `OPEN` or belongs to another company, nothing changes. `unassignLegs` SHALL return legs to `OPEN` while the trip has no events.

#### Scenario: Consolidate two customers
- **WHEN** legs of bill X (customer P) and bill Y (customer Q) are assigned to trip T
- **THEN** T carries both legs

#### Scenario: Already assigned
- **WHEN** `assignLegs` includes a leg already on another trip
- **THEN** it fails with `LEG_ALREADY_ASSIGNED` and nothing changes

#### Scenario: Concurrent assignment
- **WHEN** two dispatchers assign the same leg to two trips at the same time
- **THEN** exactly one succeeds and the other fails with `LEG_ALREADY_ASSIGNED`

#### Scenario: Leg of another company
- **WHEN** `assignLegs` includes a leg id of another company
- **THEN** it fails with `CROSS_COMPANY` and nothing changes

#### Scenario: Started trip rejected
- **WHEN** `assignLegs` targets a trip that has events
- **THEN** it fails with `INVALID_STATE`

#### Scenario: Empty trip kept
- **WHEN** the last leg is unassigned
- **THEN** the trip still exists with no stops

### Requirement: Trip stops generated from leg stops
After assign or unassign, the trip's stops SHALL be regenerated from its legs' stops in leg order. Consecutive stops at the same location SHALL be merged into one trip stop. Each leg stop SHALL point to its trip stop. Stops the user reordered with `reorderStops` SHALL keep their relative order. `reorderStops` SHALL be allowed only before the first event.

#### Scenario: Intermediate stops kept
- **WHEN** a leg [port, warehouse, depot] is assigned to an empty trip
- **THEN** the trip has three stops: port, warehouse, depot

#### Scenario: Same location merged
- **WHEN** two legs both start at port P and are assigned to one trip
- **THEN** the trip has one stop at P that both leg stops point to

#### Scenario: Reorder after events rejected
- **WHEN** `reorderStops` is called on a trip with an event
- **THEN** it fails with `INVALID_STATE`

### Requirement: Dispatch confirmation
`dispatch` SHALL move a `PLANNED` trip that has a vehicle (id or plate) and a driver (id or name) to `DISPATCHED` with `dispatch_status = SENT`. `respond` SHALL be allowed only on `DISPATCHED` trips. `ACCEPTED` SHALL keep the trip `DISPATCHED`. `REJECTED` (note required) SHALL move it back to `PLANNED` and keep its legs.

#### Scenario: Dispatch without vehicle
- **WHEN** `dispatch` is called on a trip with no vehicle and no plate
- **THEN** it fails with `TRIP_VEHICLE_REQUIRED`

#### Scenario: Rejected
- **WHEN** `respond(REJECTED, "hết xe")` is called on a `DISPATCHED` trip
- **THEN** the trip is `PLANNED`, `dispatch_status = REJECTED`, legs still attached

#### Scenario: Respond on a planned trip
- **WHEN** `respond` is called on a `PLANNED` trip
- **THEN** it fails with `INVALID_STATE`

### Requirement: Execution events complete leg stops
`record` SHALL append an event to a `DISPATCHED` or `IN_TRANSIT` trip. Codes: `DEPA`, `ARRI`, `PICK`, `DROP`, `GTOT`, `GTIN`, `STUF`, `STRP`, `LOAD`, `UNLOAD`, `POD`, `FAIL`; each event has an empty flag, a time, a trip stop and a note. The first event SHALL move the trip to `IN_TRANSIT` and set its actual start. `ARRI` / `DEPA` SHALL set the stop's actual times.

An event at a trip stop SHALL complete the unfinished leg stops there whose type matches:

| Leg stop type | Completed by |
|---|---|
| `PICKUP` | `PICK`, `LOAD` or `GTOT` without empty flag |
| `DELIVERY` | `POD`, `UNLOAD` or `GTIN` without empty flag |
| `EMPTY_PICKUP` | `PICK` or `GTOT` with empty flag |
| `EMPTY_RETURN` | `DROP` or `GTIN` with empty flag |
| `CUSTOMS`, `OTHER` | `DEPA` |

`FAIL` (note required) SHALL set the legs with unfinished stops at that trip stop to `FAILED`. Events SHALL never be edited. `void` SHALL archive an event and recompute everything without it.

#### Scenario: Delivery completes the cargo
- **WHEN** `POD` is recorded at the warehouse stop of leg [port, warehouse, depot] whose port stop is done
- **THEN** the warehouse leg stop is done, the unit's cargo status is `DELIVERED`, and the leg stays `IN_TRANSIT` until the depot

#### Scenario: Empty return completes the leg
- **WHEN** `GTIN` with empty flag is then recorded at the depot stop
- **THEN** the leg is `DONE` and the unit's `empty_returned_at` is set

#### Scenario: Failed delivery
- **WHEN** `FAIL` with note "khách không nhận" is recorded at the warehouse stop
- **THEN** the leg is `FAILED` and appears for `redeliver`

#### Scenario: Event on a draft trip
- **WHEN** `record` is called on a `DRAFT` trip
- **THEN** it fails with `INVALID_STATE`

### Requirement: Trip completion, lock and cancel
A trip SHALL become `COMPLETED` when all of its legs are `DONE`, `FAILED` or `CANCELLED` and at least one is `DONE`. It SHALL be locked automatically on completion. `lock` / `unlock` SHALL require `WRITE` on app `tms.trip_unlock`. A locked trip SHALL reject changes to vehicle, subcontractor, stops and legs with `TRIP_LOCKED`. `cancel` SHALL be allowed only before the first event and SHALL return its legs to `OPEN`.

#### Scenario: Auto lock
- **WHEN** the last leg of a trip becomes `DONE`
- **THEN** the trip is `COMPLETED` and locked

#### Scenario: Locked trip read-only
- **WHEN** `save` changes the plate of a locked trip
- **THEN** it fails with `TRIP_LOCKED`

#### Scenario: Cancel releases legs
- **WHEN** `cancel` is called on a `PLANNED` trip with two legs
- **THEN** the trip is `CANCELLED` and both legs are `OPEN` with no trip

### Requirement: Status roll-up
After any change to legs or events the system SHALL recompute, in the same transaction:
- the leg status (`OPEN`, `PLANNED`, `IN_TRANSIT`, `DONE`; `FAILED` and `CANCELLED` are kept);
- the unit's `cargo_status` and `empty_returned_at`, ignoring cancelled legs and failed legs that have a redelivery leg;
- the bill status, for bills not `DRAFT`, `COMPLETED` or `CANCELLED`, using the first matching rule:
  1. no active unit ⇒ `CONFIRMED`;
  2. every active unit `DELIVERED` ⇒ `DELIVERED`;
  3. any leg `IN_TRANSIT` / `DONE`, or any unit `DELIVERED` ⇒ `IN_TRANSIT`;
  4. any leg `OPEN`, or `FAILED` without a redelivery leg ⇒ `PLANNING`;
  5. otherwise ⇒ `PLANNED`.

#### Scenario: No units
- **WHEN** a confirmed bill has no freight unit
- **THEN** it stays `CONFIRMED`

#### Scenario: One truck moving, one unassigned
- **WHEN** one unit's leg is `IN_TRANSIT` and another unit's leg is `OPEN`
- **THEN** the bill is `IN_TRANSIT`

#### Scenario: Redelivered failure ignored
- **WHEN** a unit's first leg is `FAILED`, its redelivery leg delivers with `POD`
- **THEN** the unit is `DELIVERED` and the bill is `DELIVERED`, not `PLANNING`

#### Scenario: Laden gate-in delivers
- **WHEN** `GTIN` without empty flag is recorded at the port stop of an export leg whose type is `DELIVERY`
- **THEN** that leg stop is done

#### Scenario: Delivered before empty return
- **WHEN** every unit is `DELIVERED` but empty returns are still open
- **THEN** the bill is `DELIVERED` and `emptyReturnPending` counts the open returns

### Requirement: Move legs between trips
`moveLegs` SHALL move legs that have no finished stop from one trip to another unlocked trip of the same company, even if the source trip is `IN_TRANSIT`, regenerating both trips' stops. A leg with a finished stop SHALL be rejected with `LEG_STOP_INVALID`.

#### Scenario: Move an untouched leg off a running trip
- **WHEN** `moveLegs` moves a leg with no finished stop from an `IN_TRANSIT` trip to a `PLANNED` trip
- **THEN** the leg is on the new trip and both trips' stops are regenerated

#### Scenario: Started leg cannot move
- **WHEN** the leg's pickup stop is done
- **THEN** `moveLegs` fails with `LEG_STOP_INVALID`

### Requirement: Quick dispatch from a bill
`quickDispatch(billId, vehicle, driver, subcontractor, date)` SHALL confirm a `DRAFT` bill, create a trip for its only open leg, or update the trip when that trip carries only this bill's leg, and assign the leg, in one transaction. It SHALL require `WRITE` on app `tms.dispatch`. A bill with more than one active leg, or whose leg sits on a trip shared with other bills, SHALL be rejected with `INVALID_STATE`.

#### Scenario: One-truck bill dispatched from the bill row
- **WHEN** `quickDispatch` runs on a `DRAFT` bill with one container and plate 51C-123.45
- **THEN** the bill is confirmed, one unit, one leg and one trip exist, the leg is on the trip and the bill is `PLANNED`

#### Scenario: Shared trip rejected
- **WHEN** the bill's leg is on a trip that also carries another bill
- **THEN** `quickDispatch` fails with `INVALID_STATE`

#### Scenario: Bill creator without dispatch write access
- **WHEN** a user with `tms.bill` WRITE but only `tms.dispatch` VIEW calls `quickDispatch`
- **THEN** it fails with `PERMISSION_DENIED`

### Requirement: Trip search
`search` SHALL return the company's trips, or trips of permitted companies as for bills. Filters: trip date, status, dispatch status, vehicle owner, subcontractor, vehicle and text (code, plate, driver, bill code, container no). Each trip SHALL carry labels by join, the leg and bill counts, and the route text built from its stops.

#### Scenario: Find trip by bill code
- **WHEN** `search` is called with a bill code
- **THEN** every trip carrying a leg of that bill is returned
