## ADDED Requirements

### Requirement: Value bar of the focused cell
When `record.cellValueBar` is true, the table view SHALL show, while a data cell is focused, a one-row bar right above the total rows with the column label and the cell's full value (same text source as the read-only cell). The value SHALL be selectable and scroll sideways when longer than the bar.

#### Scenario: Focus a long address
- **WHEN** the user clicks the sender address cell of a bill
- **THEN** a bar above the totals shows "Sender Address" and the whole address

#### Scenario: Keyboard move
- **WHEN** the user moves the focus with the arrow keys / Tab
- **THEN** the bar shows the newly focused cell

### Requirement: Hidden without a focused cell
The bar SHALL be hidden when no data cell is focused: before any focus, after focusing the control column or a footer cell, and after a mousedown outside the grid (popups of the active editor excepted).

#### Scenario: Click outside
- **WHEN** the user clicks outside the grid
- **THEN** the bar disappears

### Requirement: Opt-in
Grids without `record.cellValueBar` SHALL NOT render the bar.

#### Scenario: Other grid
- **WHEN** a grid does not set `cellValueBar`
- **THEN** no bar is rendered on focus
