## Purpose

Tách một bill thành các phần tách (mỗi phần đi 1 xe / 1 container) và chặng (danh sách điểm dừng giao cho 1 chuyến), để điều vận lập kế hoạch xe.
EN: split a bill into freight units (truck-loads) and legs (ordered stop lists handed to one trip).

## ADDED Requirements

### Requirement: Default unit on confirm
`confirm` SHALL create the default freight units of a bill: one per container for `FCL`, otherwise one unit holding the whole bill quantity, each with one default leg and `split_source = DEFAULT`. It SHALL never split a bill across several trucks by itself.

#### Scenario: FCL bill confirmed
- **WHEN** a bill with two containers is confirmed
- **THEN** two units exist, one per container, each with one `OPEN` leg

#### Scenario: LCL bill confirmed
- **WHEN** an LCL bill of 27 CBM is confirmed
- **THEN** one unit of 27 CBM exists

### Requirement: Split suggestion
When a unit's quantity exceeds the capacity of its required vehicle type (`tms_vehicle_type`: payload kg, volume CBM × fill rate, length), `getSplitSuggestion` SHALL return a computed, unsaved proposal: n = max(⌈kg / payload⌉, ⌈CBM / (volume × fill rate)⌉) units, items allocated first-fit-decreasing (splittable items may be cut), and the smallest vehicle type that fits each part. `applySplitSuggestion` SHALL replace the unit with the proposed units (`split_source = SPLIT`) only while its legs are `OPEN`.

#### Scenario: Over-capacity suggestion
- **WHEN** a unit of 27 CBM / 6,300 kg requires type 5T (22.5 CBM effective)
- **THEN** the suggestion has two units and nothing is saved until `applySplitSuggestion`

#### Scenario: Fits one truck
- **WHEN** the unit fits its vehicle type
- **THEN** `getSplitSuggestion` returns no proposal

### Requirement: Split strategies
`split` SHALL create freight units for a bill in `CONFIRMED`, `PLANNING` or `PLANNED`. Strategies:
- `BY_CONTAINER`: one unit per container not yet in a unit;
- `BY_COPIES{n}`: n units with the bill quantities divided evenly;
- `BY_DELIVERY_STOP`: one unit per `DELIVERY` stop;
- `BY_QUANTITY{parts}`: one unit per given part.

Concurrent splits SHALL never put one container in two units. A strategy other than `BY_CONTAINER` SHALL replace the bill's `DEFAULT` units whose legs are all `OPEN`.

#### Scenario: Split by container
- **WHEN** three containers are added to a confirmed bill and `split(BY_CONTAINER)` runs
- **THEN** three units are created, each linked to one container; running it again creates none

#### Scenario: Split by copies
- **WHEN** `split(BY_COPIES{3})` runs on a confirmed bill of 12,000 kg with one default unit
- **THEN** the default unit is replaced by three units of 4,000 kg

#### Scenario: Over-allocation warns
- **WHEN** `split(BY_QUANTITY)` parts total more weight than the bill
- **THEN** the units are created and the result carries warning `FREIGHT_UNIT_OVER_ALLOCATED`

#### Scenario: Draft bill rejected
- **WHEN** `split` runs on a `DRAFT` or `CANCELLED` bill
- **THEN** it fails with `INVALID_STATE`

#### Scenario: Concurrent container split
- **WHEN** two `split(BY_CONTAINER)` calls run on the same bill at the same time
- **THEN** each container ends in exactly one unit

### Requirement: Default leg covers all of the unit's stops
`split` SHALL give each unit exactly one leg, status `OPEN`, holding the unit's stops in bill `seq` order. For `BY_DELIVERY_STOP` the unit's stops are every non-`DELIVERY` stop plus its own `DELIVERY` stop. For the other strategies the unit's stops are all bill stops.

#### Scenario: FCL import default leg
- **WHEN** a bill has stops 10 PICKUP (port), 20 DELIVERY (warehouse), 30 EMPTY_RETURN (depot) and is split by container
- **THEN** each unit has one leg with leg stops port, warehouse, depot in that order

#### Scenario: Multi-drop LCL
- **WHEN** a bill has stops 10 PICKUP, 20 DELIVERY D1, 30 DELIVERY D2 and is split `BY_DELIVERY_STOP`
- **THEN** unit 1's leg is [PICKUP, D1] and unit 2's leg is [PICKUP, D2]

### Requirement: Split, merge, cancel legs
`splitLeg(legId, atLegStopSeq)` SHALL split an unassigned leg into two: the first ends at the given stop and the second starts there. `mergeLegs` SHALL join two consecutive unassigned legs of one unit. `cancelLeg(legId, reason)` SHALL set a leg with no finished stop to `CANCELLED` and detach it from its trip. Changing the stops of a leg on a trip SHALL fail with `LEG_ALREADY_ASSIGNED`.

#### Scenario: Empty return on another truck
- **WHEN** `splitLeg` is called on leg [port, warehouse, depot] at the warehouse stop
- **THEN** the unit has legs [port, warehouse] and [warehouse, depot], both `OPEN`

#### Scenario: Split at an end rejected
- **WHEN** `splitLeg` is called at the first or last stop of a leg
- **THEN** it fails with `LEG_SPLIT_INVALID`

#### Scenario: Split of an assigned leg rejected
- **WHEN** `splitLeg` is called on a leg assigned to a trip
- **THEN** it fails with `LEG_ALREADY_ASSIGNED`

#### Scenario: Cancelled leg ignored
- **WHEN** a unit's empty-return leg is cancelled and its cargo leg is `DONE`
- **THEN** the unit's cargo status is `DELIVERED` and it is not waiting for an empty return

### Requirement: Set leg stops
`setLegStops(legId, billStopIds)` SHALL replace the stops of an `OPEN` leg with the given stops of the same bill, in bill order. Stops of another bill SHALL fail with `LEG_STOP_INVALID`.

#### Scenario: Add a pickup to a redelivery leg
- **WHEN** a redelivery leg [Quận 3] gets stops [DC, Quận 3]
- **THEN** the leg's stops are DC then Quận 3

### Requirement: Failed delivery and redelivery
`redeliver(legId)` on a `FAILED` leg SHALL create a new `OPEN` leg in the same unit. The new leg SHALL hold the failed leg's unfinished stops in order and SHALL reference the failed leg. The failed leg SHALL keep its trip and history.

#### Scenario: Redeliver after failed delivery
- **WHEN** leg [port, warehouse, depot] failed at the warehouse after the port stop was done, and `redeliver` is called
- **THEN** a new `OPEN` leg [warehouse, depot] is created with `redelivery_of_leg_id` set to the failed leg

#### Scenario: Redeliver a non-failed leg rejected
- **WHEN** `redeliver` is called on a `PLANNED` leg
- **THEN** it fails with `INVALID_STATE`

### Requirement: Edit, merge and delete freight units
`save` SHALL update a unit's quantities, required vehicle type, planned subcontractor override (role SUBCONTRACTOR required), driver instruction and dispatcher. `merge` SHALL combine units of one bill whose legs are all unassigned and none of which is linked to a container. `delete` SHALL remove a unit only when none of its legs is on a trip.

#### Scenario: Override planned subcontractor
- **WHEN** one unit of a bill planned with A is saved with override B
- **THEN** that unit's effective planned subcontractor is B and the others stay A

#### Scenario: Merge container units rejected
- **WHEN** `merge` is called with two units each linked to a container
- **THEN** it fails with `FREIGHT_UNIT_MERGE_INVALID`

#### Scenario: Delete assigned unit rejected
- **WHEN** `delete` is called on a unit with a leg on a trip
- **THEN** it fails with `LEG_ALREADY_ASSIGNED`

### Requirement: Unassigned legs list
`searchUnassignedLegs` SHALL return the company's `OPEN` legs of non-cancelled bills, with:
- bill code and customer;
- first and last stop locations with time windows;
- container number and type, quantities and required vehicle type;
- effective planned subcontractor (the unit override, otherwise the bill's).

It SHALL be filterable by date, province, vehicle type and planned subcontractor.

#### Scenario: Assigned legs hidden
- **WHEN** a leg is assigned to a trip
- **THEN** it no longer appears in the list

#### Scenario: Failed leg's redelivery listed
- **WHEN** `redeliver` creates a new leg
- **THEN** the new leg appears in the list
