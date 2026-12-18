## ADDED Requirements

### Requirement: Stronger explosion
The explosion on hit SHALL be twice as strong as in v4: a marble at the centre SHALL get a push of more than 800 px/s at full strength. Blasted marbles SHALL be capped at `blastMaxSpeed` (above `maxSpeed`, still tunnel-safe), so a harder hit still blasts harder than a soft one.

#### Scenario: Blast at the centre
- **WHEN** a full-strength blast hits a marble at the centre
- **THEN** its speed is greater than 800 px/s and at most `blastMaxSpeed`

### Requirement: Harder shooting
A ground flick SHALL deviate in angle by a seeded tremor of `tremor · (tremorFloor + power²) · technique factor`, and its launch power SHALL be scaled by a seeded jitter proportional to `tremor · power · powerJitter`. The flick meter SHALL complete 0→100 % in at most 0.8 s.

#### Scenario: More stray than v4
- **WHEN** many seeded flicks at power 0.6 are compared with v4 tuning
- **THEN** the mean angle error is more than 1.6× larger

#### Scenario: Soft taps are not perfect
- **WHEN** many seeded flicks at power 0.2 are made
- **THEN** the mean angle error is above 0.008 rad

#### Scenario: Distance is less exact
- **WHEN** the same flick at power 0.8 is repeated with different seeds
- **THEN** the launch speed varies by 2–8 % (relative standard deviation)

#### Scenario: Harder but fair
- **WHEN** bot matches are played with v4 and v5 tuning
- **THEN** v5 hits less often per shot, its follow-up shots hit less often, and the first-player win rate stays within 0.3–0.7
