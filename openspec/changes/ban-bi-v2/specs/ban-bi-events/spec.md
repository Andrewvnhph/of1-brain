## ADDED Requirements

### Requirement: Bigger map with a following camera
The field SHALL be at least 1600×1000 with the start line at least 1100 px from the hole, and the strongest shot SHALL still roll past the start line from the hole without tunneling. The view SHALL follow the shooter's marble and SHALL offer a minimap (v3 locks the view on the marble; see `ban-bi-v3`).

#### Scenario: Map size
- **WHEN** the game loads its configuration
- **THEN** the field is at least 1600×1000 and `startLineX − hole.x ≥ 1100`

#### Scenario: Reach
- **WHEN** a marble is launched at max speed
- **THEN** its stopping distance exceeds the hole-to-line distance and it moves less than one radius per physics step

### Requirement: Turn after a break
When a shot breaks an enemy marble, the turn SHALL pass to the player whose marble broke, whose next marble waits on the start line, regardless of any extra turn earned in that shot.

#### Scenario: Break gives the turn away
- **WHEN** the shooter hits and breaks the enemy's marble
- **THEN** it is the enemy's turn and their next marble is on the start line

### Requirement: Random event schedule
When events are enabled, an event SHALL start after a random 3–5 turns, SHALL last `eventTurns` turns, and SHALL then end, resetting friction, tornado and pickups; only one event SHALL be active at a time. The schedule SHALL be driven by the game's seed.

#### Scenario: Event lifecycle
- **WHEN** turns pass with events enabled
- **THEN** an event of type POWER_DROP, SANDSTORM, TORNADO, LIGHTNING or RAIN starts within 3–5 turns and ends after `eventTurns` turns

#### Scenario: Deterministic
- **WHEN** two games with the same seed receive the same shots
- **THEN** their events, friction, tornado and pickups are identical

### Requirement: Sandstorm and rain change friction
SANDSTORM SHALL multiply rolling friction by `sandFrictionMul` (> 1) and RAIN by `rainFrictionMul` (< 1) while active.

#### Scenario: Sand shortens and rain lengthens a roll
- **WHEN** the same shot is played under sand and under rain
- **THEN** it rolls about 1/`sandFrictionMul` and 1/`rainFrictionMul` of the normal distance

### Requirement: Moving tornado
TORNADO SHALL place a vortex that drifts while marbles roll and hops between turns; a rolling marble inside it SHALL be swirled and pulled toward its centre, marbles outside SHALL be unaffected, and every marble SHALL still come to rest.

#### Scenario: Deflection
- **WHEN** a marble rolls straight through the tornado
- **THEN** its path bends, while a marble rolling far from it stays straight

#### Scenario: Always stops
- **WHEN** a max-speed marble rolls in rain with max wind inside a very strong tornado
- **THEN** it comes to rest in finite time

### Requirement: Lightning removes powers
LIGHTNING SHALL show a warning circle at the start of each of its turns and strike it when the shot resolves; the owner of every marble inside SHALL lose all powers, armed powers and shields. Marbles outside SHALL keep theirs.

#### Scenario: Struck
- **WHEN** the shooter's marble ends the shot inside the warning circle
- **THEN** the shooter loses all powers and the other player keeps theirs

#### Scenario: Escaped
- **WHEN** the shooter rolls out of the circle
- **THEN** the shooter keeps the powers and a new circle is shown next turn

### Requirement: Power drop
POWER_DROP SHALL place `pickupCount` power tokens on free spots; a rolling marble touching one SHALL give that power to the marble's owner and remove the token; tokens left when the event ends SHALL disappear.

#### Scenario: Collect
- **WHEN** the shooter rolls over a token
- **THEN** the shooter gains its power and one token fewer remains
