## ADDED Requirements

### Requirement: Search via backend
The plugin SHALL load records by calling `IGridBackend.call(service, searchMethod, searchParams)` and SHALL apply the record filter before updating the list model.

#### Scenario: Successful search
- **WHEN** `search(backend)` resolves with an array
- **THEN** the list model contains those records minus filtered ones

#### Scenario: Missing backend config
- **WHEN** `search()` is called with no backend config or no `searchMethod`
- **THEN** it rejects with a configuration error

### Requirement: Search params helpers
The plugin SHALL set a param when the value is non-empty and remove it when the value is `undefined`, `null` or `''`; `0` and `false` SHALL be kept.

#### Scenario: Remove on empty
- **WHEN** `setSearchParam('q', '')` is called
- **THEN** `q` is absent from the params

### Requirement: Record filtering
The plugin SHALL support `withRecordFilter` and `withExcludeRecords(records)` which excludes records by `id`.

#### Scenario: Exclude records
- **WHEN** records with id 1 are excluded and `update([{id:1},{id:2}])` is called
- **THEN** only id 2 remains

### Requirement: Record sync
The plugin SHALL update an existing record by id (`updateByRecordId`, throws if missing) and add-or-update by id (`addOrUpdateByRecordId`, `addOrUpdateRecordListById`).

#### Scenario: Update unknown id
- **WHEN** `updateByRecordId({id: 99})` is called and id 99 is not loaded
- **THEN** it throws

### Requirement: Delete and change storage state
The plugin SHALL call `deleteMethod` with `{ entityIds }` and `changeStorageStateMethod` with `{ request: { entityIds, newStorageState } }`, and SHALL reject when the method is not configured.

#### Scenario: Delete
- **WHEN** `deleteRecords(backend, [1,2])` is called
- **THEN** backend receives `{ entityIds: [1,2] }` on `deleteMethod`

### Requirement: Isolation from legacy code
`DbEntityListV2` SHALL NOT modify `DbEntityList`, VGrid, or `app/*` sources.

#### Scenario: Legacy lists unchanged
- **WHEN** the change is applied
- **THEN** existing lists using `DbEntityList` compile and behave as before
