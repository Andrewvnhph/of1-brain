## ADDED Requirements

### Requirement: Value bar of the focused cell
When `record.cellValueBar` is true, the table view SHALL show, while a data cell is focused, a one-row bar in its own row between the data area (whose horizontal scrollbar moves up) and the total rows, flush on the totals, with the column label and the cell's full value (same text source as the read-only cell). The value SHALL be selectable and scroll sideways when longer than the bar.

#### Scenario: Focus a long address
- **WHEN** the user clicks the sender address cell of a bill
- **THEN** a bar above the totals shows "Sender Address" and the whole address

#### Scenario: Keyboard move
- **WHEN** the user moves the focus with the arrow keys / Tab
- **THEN** the bar shows the newly focused cell

### Requirement: The bar takes its own row
While shown, the bar SHALL take one data row of height from the data area; pinned totals SHALL be pushed down below it; the focused cell SHALL be scrolled back into view if the shrink hides it. The bar SHALL use an accent look (blue background, strong top border, label chip).

#### Scenario: Pinned totals
- **WHEN** the bar appears in a grid with pinned totals
- **THEN** the data area is one row shorter, its scrollbar sits right above the bar, and the totals follow right below the bar

### Requirement: Custom bar per column
A column MAY define `cellValueBar { render, rows }`; while one of its cells is focused the bar SHALL show that content instead of the label + value, `rows` data rows high (1..5, default 5), and the data area SHALL shrink by that height.

#### Scenario: Dim shows the goods items
- **WHEN** the user focuses the Dim cell of a saved bill in TMSBillListV2
- **THEN** the bar (5 rows) shows the bill's goods items without the list toolbar, with Add / Delete / Save; Save stores the bill and refreshes the row's dim / volume / quantity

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
