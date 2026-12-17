## ADDED Requirements

### Requirement: Cell border width in the Cols modal
The VGrid Columns Control modal SHALL offer "Cell borders" with three levels — Thin (0.5px), Normal (1px, default), Thick (2px) — that set the width of the row lines and the body column lines of every mounted grid. Header column lines SHALL stay 1px. Lines SHALL always be shown in a solid theme colour (no alpha, no hiding).

#### Scenario: Thick
- **WHEN** the user picks Thick
- **THEN** every mounted grid's root gets `--grid-cell-border-width: 2px` and its row + body column lines are drawn 2px wide; header column lines stay 1px; row height is unchanged

#### Scenario: Default
- **WHEN** nothing is stored
- **THEN** Normal is selected and lines are 1px as before

### Requirement: Setting persists per browser
The level SHALL be stored in localStorage (`of1-tms-vgrid-cell-border-width` = `0.5` | `1` | `2`; tmsv2 `of1-v-grid-cell-border-width`) and applied to every grid when it mounts; any other value means 1.

#### Scenario: Reload
- **WHEN** the user picked Thin and reloads
- **THEN** grids mount with `--grid-cell-border-width: 0.5px`
