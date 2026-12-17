## ADDED Requirements

### Requirement: Cell border opacity slider in the Cols modal
The VGrid Columns Control modal SHALL show a "Cell borders" slider (0–100 %, step 5) that sets the opacity of the row lines and the body column lines of every mounted grid. Header column lines SHALL stay solid.

#### Scenario: Fade row lines
- **WHEN** the user drags "Cell borders" to 30 %
- **THEN** every mounted grid shows its row lines and body column lines at 30 % of the theme colour, and the header column lines stay solid

#### Scenario: Default
- **WHEN** nothing is stored
- **THEN** the slider shows 50 % and row + body column lines are drawn at 50 % of the theme colour

### Requirement: Setting persists per browser
The value SHALL be stored in localStorage (`of1-tms-vgrid-cell-border-opacity`; tmsv2 `of1-v-grid-cell-border-opacity`) and applied to every grid when it mounts. Stored values SHALL be clamped to 0–100; invalid values SHALL fall back to the default 50.

#### Scenario: Reload
- **WHEN** the user set 40 % and reloads the page
- **THEN** grids mount with row + body column lines at 40 %

### Requirement: No per-cell colour mixing
The faded colour SHALL be computed on the grid root through a registered `<color>` custom property so cells inherit a plain colour.

#### Scenario: Stylesheet
- **WHEN** the stylesheet is built
- **THEN** it contains `@property --of1-tms-grid-row-line` and `@property --of1-tms-grid-col-line` (`syntax: '<color>'; inherits: true`), read by `--grid-cell-border` / `--grid-cell-col-border` in light and dark themes
