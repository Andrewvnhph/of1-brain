## ADDED Requirements

### Requirement: Softer bounce after a hit
The explosion on the first enemy hit of a shot SHALL add half the knock-back speed of v5 (420 px/s at the centre instead of 840), so marbles fly apart about half as fast; collision restitution SHALL stay unchanged.

#### Scenario: Half the blast
- **WHEN** a marble sits at the centre of a full-size blast
- **THEN** it gains about 420 px/s, half of the v5 value

#### Scenario: Half the extra separation
- **WHEN** a shot hits an enemy marble
- **THEN** the separation speed added by the blast is 40–60 % of the v5 value
