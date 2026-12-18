## ADDED Requirements

### Requirement: Several tornadoes and lightning strikes
A TORNADO event SHALL place 2–3 tornadoes, each at least one radius apart from the others and drifting with its own heading; every tornado SHALL push rolling marbles. A LIGHTNING turn SHALL warn 2–3 separate strike circles, and at the end of the shot every circle SHALL strike.

#### Scenario: Several tornadoes
- **WHEN** a TORNADO event begins
- **THEN** 2–3 tornadoes with distinct headings are on the field, and all are removed when it ends

#### Scenario: Second strike circle counts
- **WHEN** a marble rests under the second strike circle
- **THEN** its owner loses all powers and each circle is logged

### Requirement: Mountains that block
The map SHALL have tall mountains between the hole and the start line, arranged as two ridges around a valley along the hole's row. A rolling marble SHALL NOT come to rest where the hill slope is steeper than friction; it SHALL roll back. A medium straight shot SHALL NOT cross the lowest mountain, a full-power shot SHALL cross it, and a curve shot SHALL be able to reach a point behind it that straight shots of the same powers cannot.

#### Scenario: Rolls back
- **WHEN** a straight shot at power 0.7 hits the lowest mountain
- **THEN** the marble ends on the near side, on gentle ground

#### Scenario: Very strong shot crosses
- **WHEN** shots at power 0.75 and 1 hit the lowest mountain
- **THEN** only the full-power shot crosses

#### Scenario: Curve around
- **WHEN** straight and curve shots try to reach a point behind the mountain
- **THEN** the best curve ends within 130 px and at least 100 px closer than the best straight shot

### Requirement: Sinkholes bend paths
A fast marble passing about 90 px beside a sinkhole SHALL be deflected by more than 0.2 rad without falling in. A marble SHALL be able to rest on a sinkhole rim.

#### Scenario: Deflection
- **WHEN** a marble at 750 px/s passes 90 px from a sinkhole centre
- **THEN** its path turns by more than 0.2 rad and it does not sink

### Requirement: Hole first, then attack
With `holeFirst` on, a marble that starts on the start line (new, or sent back by a penalty or a sinkhole) SHALL NOT be ready. It SHALL become ready only when its own shot ends with it in the hole. A not-ready marble touching an enemy marble SHALL cause no damage, no explosion and no extra turn.

#### Scenario: Not ready
- **WHEN** a not-ready marble hits an enemy marble
- **THEN** the enemy keeps its HP, no blast happens, `notReady` is logged and the turn passes

#### Scenario: Ready after the hole
- **WHEN** the marble's own shot ends in the hole
- **THEN** it becomes ready, gets the hole power and the extra turn, and its next hit counts

#### Scenario: Back to the line
- **WHEN** a ready marble falls into a sinkhole and returns to the start line
- **THEN** it is not ready any more

### Requirement: Shots always end
Every shot SHALL end: the safety net SHALL stop all marbles and resolve the shot directly.

#### Scenario: Safety net on a steep flank
- **WHEN** the step limit is reached while a marble is on a steep flank
- **THEN** the shot is resolved and the game is back in the aim phase
