## ADDED Requirements

### Requirement: Cell border level in the Cols modal
The VGrid Columns Control modal SHALL offer "Cell borders" with three levels — Light, Normal (default), Strong — that set the colour of the row lines and the body column lines of every mounted grid. Each level SHALL be a solid colour (no alpha) at 1px. Header column lines SHALL stay unchanged.

#### Scenario: Light
- **WHEN** the user picks Light
- **THEN** every mounted grid's root gets `of1-tms-v-grid-borders-light`; row lines use `slate-4` and body column lines `slate-5` (dark theme: `#323539`)

#### Scenario: Strong
- **WHEN** the user picks Strong
- **THEN** the root gets `of1-tms-v-grid-borders-strong` and row + body column lines use `slate-7`

#### Scenario: Default
- **WHEN** nothing is stored
- **THEN** Normal is selected, the root has no level class, and lines look as before

### Requirement: Setting persists per browser
The level SHALL be stored in localStorage (`of1-tms-vgrid-cell-border-level` = `light` | `normal` | `strong`; tmsv2 `of1-v-grid-cell-border-level`) and applied to every grid when it mounts; any other value means Normal.

#### Scenario: Reload
- **WHEN** the user picked Light and reloads
- **THEN** grids mount with `of1-tms-v-grid-borders-light`
