## ADDED Requirements

### Requirement: Opt-in editor mount mode
`RecordConfig.editorMount` SHALL accept `'always'` or `'active'`. When it is absent or `'always'`, every editable, unlocked data cell SHALL mount its editor (current behaviour). When it is `'active'`, an editable, unlocked data cell SHALL mount its editor only while it is the active (selected) cell, except cells whose editor type is `boolean`, which SHALL always mount.

#### Scenario: Default unchanged
- **WHEN** a grid has no `editorMount` and 30 rows × 40 editor columns are visible
- **THEN** every visible editable cell renders its editor

#### Scenario: Active mode renders text
- **WHEN** a grid has `editorMount: 'active'` and no cell is selected
- **THEN** no non-boolean data cell renders an editor and each shows its display content

#### Scenario: Locked cell never mounts
- **WHEN** the active cell's field is in the record's `_vgridLockFields`
- **THEN** the cell renders read-only content

### Requirement: Selecting a cell mounts and focuses its editor
In `'active'` mode, selecting a cell by click, Tab, Shift+Tab or Shift+arrow SHALL mount the editor of that cell, focus its input, and unmount the editor of the previously active cell.

#### Scenario: Click
- **WHEN** the user clicks the `customerFullName` cell of row 5
- **THEN** that cell shows its editor with the input focused and the previously active cell shows text

#### Scenario: Tab
- **WHEN** the active cell is row 5 column 3 and the user presses Tab
- **THEN** row 5 column 4 mounts its editor with focus and row 5 column 3 shows text

### Requirement: No data loss when leaving a cell
Before unmounting the editor of the previously active cell, the grid SHALL blur its focused input so the editor commits the typed value and fires `onInputChange`.

#### Scenario: Type then click elsewhere
- **WHEN** the user types "ABC" into an active string editor and clicks another cell
- **THEN** the record field equals "ABC", the row is marked modified and the old cell shows "ABC"

### Requirement: Active state survives re-render and scrolling
The active cell SHALL be tracked per grid outside React state. A re-render of the row (edit redraw, fill-down) or a remount after scrolling out and back SHALL keep the editor mounted on the active cell.

#### Scenario: Scroll away and back
- **WHEN** the active cell is scrolled out of the virtual window and back
- **THEN** it renders its editor again

### Requirement: Display content of non-active editable cells
A non-active editable cell SHALL render, in order of precedence: `field.editor.renderDisplay`, `field.onClick` cell, `field.customRender`, the read-only cell. It SHALL NOT carry the `cell-input` class.

#### Scenario: Custom display
- **WHEN** a field defines `editor.renderDisplay` returning the customer label
- **THEN** the non-active cell shows the customer label

### Requirement: TMSBillListV2 uses active mode
TMSBillListV2 SHALL set `editorMount: 'active'`, and every editor column SHALL display the same text a user sees in its editor.

#### Scenario: Reference column
- **WHEN** a bill has a customer selected
- **THEN** the non-active customer cell shows the customer name, not an id
