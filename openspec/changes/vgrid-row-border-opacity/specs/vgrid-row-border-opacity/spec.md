## ADDED Requirements

### Requirement: Cell borders show / hide in the Cols modal
The VGrid Columns Control modal SHALL show a "Cell borders" checkbox that shows or hides the row lines and the body column lines of every mounted grid. Header column lines SHALL stay. Hidden lines SHALL be transparent at the same width (no layout shift).

#### Scenario: Hide
- **WHEN** the user unticks "Cell borders"
- **THEN** every mounted grid's root gets `of1-tms-v-grid-borders-hidden` and its row + body column lines become transparent, header lines unchanged

#### Scenario: Default
- **WHEN** nothing is stored
- **THEN** the checkbox is ticked and lines are solid slate as before

### Requirement: Setting persists per browser
The value SHALL be stored in localStorage (`of1-tms-vgrid-cell-borders` = `show` | `hide`; tmsv2 `of1-v-grid-cell-borders`) and applied to every grid when it mounts; anything other than `hide` means shown.

#### Scenario: Reload
- **WHEN** the user hid the borders and reloads
- **THEN** grids mount with borders hidden

### Requirement: No semi-transparent lines
Cell lines SHALL be either a solid theme colour or `transparent`; the stylesheet SHALL NOT use `color-mix`, `@property` or alpha for them.

#### Scenario: Stylesheet
- **WHEN** the stylesheet is built
- **THEN** it has no `color-mix` / `@property`, and the hidden class only sets `--grid-cell-border` and `--grid-cell-col-border` to `transparent`
