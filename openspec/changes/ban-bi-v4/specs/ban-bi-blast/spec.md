## ADDED Requirements

### Requirement: Explosion on hit
The first time in a shot that the shooter's marble collides with an enemy marble, the game SHALL apply an explosion at the midpoint of the two marbles. Every grounded marble within `blastR` SHALL get a velocity away from the centre of `blastPower · k · (1 − d/blastR)`, where `k` grows with the collision impulse within [`blastMinK`, 1]; speeds SHALL stay at or below `maxSpeed`. Airborne marbles SHALL NOT be pushed. Only one explosion SHALL happen per shot.

#### Scenario: Marbles thrown apart
- **WHEN** the shooter hits an enemy marble
- **THEN** a `blast` is logged and the two marbles come to rest more than twice as far apart as without the explosion

#### Scenario: Harder hit, bigger blast
- **WHEN** the same hit is played softly and hard
- **THEN** the hard hit leaves the marbles farther apart

#### Scenario: One blast per shot
- **WHEN** a shot hits two enemy marbles in a chain
- **THEN** exactly one `blast` is logged

#### Scenario: Marble knocked out of the hole
- **WHEN** an explosion happens near a marble resting in the hole
- **THEN** that marble is thrown out of the hole

### Requirement: Harder follow-up shot
With explosions on, the extra shot earned by a hit SHALL start farther from the nearest enemy marble and SHALL hit less often than without explosions, while the first-player win rate stays between 0.3 and 0.7.

#### Scenario: Playtest comparison
- **WHEN** bot matches are played with and without explosions
- **THEN** the mean follow-up distance is more than 2× larger and the follow-up hit rate is lower by at least 0.1
