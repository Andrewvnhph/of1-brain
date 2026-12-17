## ADDED Requirements

### Requirement: Backend calls from the page context
`PageContext.createHttpBackendCall(service, method, params)` SHALL return an `HttpBackendCall` on the page context's backend server (`getBackendServer()`, default config when empty); popups SHALL use the opener's server. `PageContext.getBackend()` SHALL return an `AppGridBackend` that reads the page server on every call. `AppGridBackend(appContext, name | () => name)` SHALL return a Promise resolving with the response data, SHALL reject (never throw synchronously) when the server is not registered, and SHALL reject failures with a `BackendError` whose `message` is `errorMessage`, else `errorCode`, else `backend error`, and whose `code` is `errorCode`.

#### Scenario: Callback call on the page server
- **WHEN** a page context with server `tms` runs `createHttpBackendCall('TMSVendorRatingService', 'getTMSVendorRatingByTMSBillId', { tmsBillId })`
- **THEN** the call is built on config `tms`

#### Scenario: Failure carries the error code
- **WHEN** an `AppGridBackend` call fails with `errorCode = PERMISSION_DENIED` and no message
- **THEN** it rejects with a `BackendError` with `code = PERMISSION_DENIED` and message `PERMISSION_DENIED`

#### Scenario: Popup uses the opener's server
- **WHEN** a popup page context created from a page context with server `tms` builds a call
- **THEN** config `tms` is used

### Requirement: Entity list uses the page context
`DbEntityList` SHALL set `VGridConfig.backend` to an `AppGridBackend` on `plugin.backend.backend` or the page's server. `DbEntityListPlugin.loadData` SHALL call `backend.service.searchMethod(searchParams)` on `backend.backend` or the page's server; on success it SHALL load `data ?? []`; on failure it SHALL empty the list and show a danger notification `Load <entityLabel or 'data'> failed`; in both cases it SHALL end the loading state and re-render.

#### Scenario: Search fails
- **WHEN** the search call fails
- **THEN** the list is empty, a danger notification is shown and the list is no longer loading

#### Scenario: Search succeeds
- **WHEN** the search returns two records
- **THEN** the list model holds them and the list is no longer loading

### Requirement: Typed page factory
`AppConfig.renderUI` and `AppChild.renderUI` SHALL be typed `(appContext: AppContext, pageContext: PageContext) => ReactElement`.

#### Scenario: Registry factory type
- **WHEN** a module registers `renderUI: (ac, pc) => …` without annotations
- **THEN** `pc` is typed `PageContext`

### Requirement: Screens call the backend through the page context
Screen code under `tms/src` SHALL call the backend with `pageContext.createHttpBackendCall(...)` and SHALL NOT call `appContext.createHttpBackendCall(...)`, which always targets the default server.

#### Scenario: convention guard
- **WHEN** the convention test scans `tms/src` (excluding `__tests__`)
- **THEN** it finds no `appContext.createHttpBackendCall(` call
