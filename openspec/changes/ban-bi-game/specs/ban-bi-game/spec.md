## ADDED Requirements

### Requirement: Lag phase decides who moves first
The game SHALL start in a lag phase where each player in turn throws a marble from a spot level with the hole toward the start line. When both lag marbles have stopped, the player whose marble is closer to the start line (absolute horizontal distance) SHALL move first. If the distances differ by less than `lagTieEps`, the lag SHALL be replayed.

#### Scenario: Closer marble moves first
- **WHEN** player 1's lag marble stops 150 px short of the line and player 2's stops 10 px short
- **THEN** the phase becomes `aim`, it is player 2's turn and player 2's marble waits on the start line

#### Scenario: Tie is replayed
- **WHEN** both lag marbles stop at the same distance from the line
- **THEN** the phase stays `lag`, the lag turn returns to player 1 and the lag marbles are removed

### Requirement: Marbles and health
Each player SHALL own 3 marbles with 3 HP each, with only one active marble on the field at a time. A new marble SHALL enter on the start line and MAY slide along it before its first shot.

#### Scenario: New game
- **WHEN** a game is created
- **THEN** both players have 3 unbroken marbles with 3 HP and the phase is `lag`

#### Scenario: Slide along the start line
- **WHEN** the active marble is on the start line and the player places it at y = 150
- **THEN** the marble stays at x = startLineX with y = 150, clamped inside the field

### Requirement: Physics
Rolling marbles SHALL decelerate at the constant `friction` rate, SHALL be pushed by the turn's wind unless they ignore wind, SHALL collide with impulse and restitution, SHALL bounce off the fence, and SHALL be simulated with a fixed timestep that does not let a marble at max speed pass through another. A marble at rest SHALL NOT be moved by wind.

#### Scenario: Rolling distance
- **WHEN** a marble is launched at speed v with no wind
- **THEN** it stops after about v² / (2 · friction) px (within 3 %)

#### Scenario: Collision transfers momentum
- **WHEN** a moving marble hits a resting one head-on with restitution 1 and no friction
- **THEN** the shooter stops and the target leaves with the shooter's speed, and a `collide` event is emitted

### Requirement: Hole gives a power and an extra turn
A marble crossing the hole slower than `captureSpeed` SHALL fall in and stop at the hole centre. If it is the shooter's marble and it is still in the hole when all marbles stop, the shooter SHALL receive one random power and an extra turn. A marble shot from inside the hole SHALL NOT be captured again until it has left the hole.

#### Scenario: Shooter stops in the hole
- **WHEN** the shooter's marble rolls into the hole slowly
- **THEN** the shooter gets one power from {FREE_MOVE, NO_WIND, SHIELD, POWER_SHOT, HEAL} and keeps the turn

#### Scenario: Fast marble rolls over the hole
- **WHEN** a marble crosses the hole at max speed
- **THEN** no `hole` event is emitted

### Requirement: Powers
Powers SHALL be kept by the player and used on their turn while aiming: HEAL adds 1 HP up to the max; SHIELD absorbs the next hit (at most one shield at a time); NO_WIND makes the next shot ignore wind; POWER_SHOT makes the next hit deal 2 damage; FREE_MOVE moves the active marble to a free spot within `freeMoveRadius`.

#### Scenario: Shield absorbs a hit
- **WHEN** a marble with an active shield is hit
- **THEN** it keeps its HP and the shield is consumed

#### Scenario: Free move out of range
- **WHEN** the player tries to move the marble farther than `freeMoveRadius`
- **THEN** the move is rejected and the power is kept

### Requirement: Hit and continue
When the shooter's marble directly hits an enemy marble, the enemy SHALL lose 1 HP (2 with POWER_SHOT) once per shot and the shooter SHALL keep the turn. A miss SHALL pass the turn; every new turn SHALL roll a new wind.

#### Scenario: Hit keeps the turn
- **WHEN** the shooter hits the enemy marble and they end apart
- **THEN** the enemy has 2 HP and it is still the shooter's turn

#### Scenario: Miss passes the turn
- **WHEN** the shot hits nothing and does not end in the hole
- **THEN** the turn passes to the other player with a newly rolled wind

### Requirement: Touch penalty
If after a hit the attacker and the hit marble stop with centres at most `2r + touchGap` apart, the attacker SHALL lose 1 HP unless it has only 1 HP left, SHALL return to the start line, SHALL lose all powers (including armed ones and shield) and the turn SHALL pass.

#### Scenario: Marbles stop touching
- **WHEN** a soft shot hits the enemy and both stop touching
- **THEN** the enemy still loses 1 HP, the attacker goes from 3 to 2 HP, is back on the start line with no powers, and the turn passes

#### Scenario: Last HP is never taken by the penalty
- **WHEN** the attacker has 1 HP and the touch penalty applies
- **THEN** the attacker keeps 1 HP and returns to the start line

### Requirement: Breaking and winning
A marble at 0 HP SHALL break and leave the field; its owner's next marble SHALL enter on the start line immediately (free of overlap) and the owner SHALL take the next turn. A player whose 3 marbles are broken SHALL lose and the game SHALL end.

#### Scenario: Last marble broken
- **WHEN** the shooter breaks the enemy's third marble
- **THEN** the phase is `over` and the shooter is the winner

### Requirement: Determinism and bot
Given the same seed and the same inputs the game SHALL produce the same result. A bot SHALL be able to play either side, and bot-vs-bot matches SHALL always finish.

#### Scenario: Bot-vs-bot playtest
- **WHEN** 60 bot-vs-bot matches are simulated
- **THEN** every match ends and the first mover wins between 30 % and 70 % of them
