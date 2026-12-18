## ADDED Requirements

### Requirement: Camera locked on the marble
The view SHALL stay centred on the current shooter's marble (or on the marble in motion while a shot rolls) and SHALL NOT look ahead in the aiming direction. The player SHALL be able to look elsewhere only by clicking or dragging the minimap; the view SHALL return to the marble on a shot, a new turn, the "back to marble" button or Space.

#### Scenario: Free look through the minimap
- **WHEN** the player drags on the minimap
- **THEN** the view moves to that point of the field, and it returns to the marble when the player flicks

### Requirement: Traditional flick input
Shooting SHALL be done by pressing toward the target and holding while a tension meter rises and falls between 0 and 100 %; releasing SHALL flick the marble in that direction with the current tension. The direction SHALL deviate by a seeded hand tremor proportional to power² and to the technique's tremor factor.

#### Scenario: Harder flicks shake more
- **WHEN** many seeded games flick at power 1 and at power 0.3
- **THEN** the mean deviation at power 1 is more than 3× that at power 0.3 and below 0.12 rad

#### Scenario: No tremor configured
- **WHEN** `tremor` is 0
- **THEN** the marble leaves exactly at the requested angle

### Requirement: Hills
The field SHALL have seeded hills whose slope accelerates rolling marbles downhill, capped together with wind and tornado below friction so every marble stops.

#### Scenario: A hill bends the path
- **WHEN** a marble rolls past the south side of a hill
- **THEN** its path bends away from the hill

#### Scenario: Uphill is shorter
- **WHEN** the same shot is played uphill and on flat ground
- **THEN** the uphill shot stops sooner

### Requirement: Sinkholes
The field SHALL have seeded sinkholes away from the hole, the start line and the lag lane. A grounded marble that enters a pit slower than `sinkSpeed` SHALL fall in: it loses 1 HP and returns to the start line, or breaks at 0 HP. If it is the shooter's marble, the shooter SHALL not get an extra turn.

#### Scenario: Shooter sinks
- **WHEN** the shooter's marble rolls slowly into a sinkhole
- **THEN** it has 1 HP less, is on the start line, a `sink` log is written and the turn passes

#### Scenario: Fast marble jumps the pit
- **WHEN** a marble crosses a pit faster than `sinkSpeed`
- **THEN** it does not fall in

### Requirement: Hand techniques
The shooter SHALL choose STRAIGHT, CURVE_L, CURVE_R or LOB. Curves SHALL bend the path to their side. A LOB SHALL fly ballistically with range proportional to power, SHALL ignore marbles, the hole, sinkholes and pickups while airborne, and SHALL count as a hit when it lands on a marble.

#### Scenario: Curve left and right
- **WHEN** the same shot is played with CURVE_L and with CURVE_R
- **THEN** one ends left of the straight line and the other right of it

#### Scenario: Lob over a sinkhole
- **WHEN** a lob passes over a sinkhole
- **THEN** the marble does not sink and comes to rest beyond it

#### Scenario: Lob lands on the enemy
- **WHEN** a lob lands on an enemy marble
- **THEN** the enemy loses 1 HP and a hit is logged
