## ADDED Requirements

### Requirement: App visibility
Every catalog app SHALL have a visibility, `ASSIGNED` by default or `PUBLIC`. Any signed-in account with a working company SHALL have view access to every `PUBLIC` app limited to that company, including INTERNAL accounts without a department. `ASSIGNED` apps SHALL be visible only through roles or overrides.

#### Scenario: Public app without role
- **WHEN** an account with no role opens the app list
- **THEN** every `PUBLIC` app is listed and opens in view mode

#### Scenario: Unplaced user
- **WHEN** an INTERNAL account without a department in company BEE opens a `PUBLIC` app
- **THEN** the app opens instead of the "not placed" page

#### Scenario: Assigned app without role
- **WHEN** an account with no role on `ASSIGNED` app `tms.trip` opens the app list
- **THEN** `tms.trip` is not listed and a direct link shows the no-permission page

### Requirement: Public apps are read-only
For a `PUBLIC` app, write, delete, print and export SHALL NOT be granted to any account, including platform admins. Saving a role or override that grants them on a `PUBLIC` app SHALL fail with `ROLE_APP_INVALID`. The role matrix SHALL show view on and locked for `PUBLIC` apps.

#### Scenario: Grant write on a public app
- **WHEN** an admin saves a role granting write on a `PUBLIC` app
- **THEN** it fails with `ROLE_APP_INVALID`

#### Scenario: Write call on a public app
- **WHEN** any account calls a method of a `PUBLIC` app with op `WRITE`
- **THEN** the response is `PERMISSION_DENIED`

### Requirement: Every client app is declared
Every app and child page in the client registry SHALL declare an app id present in the catalog; shell pages (home, profile, sign-in, error, no-permission, own access) are exempt.

#### Scenario: Untagged client app
- **WHEN** a registry entry has no app id or an id missing from the catalog
- **THEN** the client registry check fails naming the entry

### Requirement: Every RPC is declared
Every RPC method SHALL declare exactly one of: an app present in the catalog, or a shared kind — `SELF` (only the caller's own data) or `LOOKUP` (read-only lookup of system-level reference data). A method with an app SHALL state its operation explicitly (no default). Startup SHALL fail otherwise, and when a `LOOKUP` name does not start with search, get, load, find or convert.

#### Scenario: Untagged RPC
- **WHEN** an RPC method with neither an app nor a shared kind exists at startup
- **THEN** startup fails naming the method

#### Scenario: Lookup on a write method
- **WHEN** a method named `saveLocation` is declared `LOOKUP`
- **THEN** startup fails naming the method

#### Scenario: Picker in another app
- **WHEN** an account with a role only on `fleet.vehicle` calls the location `LOOKUP` search from the vehicle form
- **THEN** the call succeeds, while saving a location returns `PERMISSION_DENIED`

#### Scenario: App without operation
- **WHEN** a method declares `app = "fleet.vehicle"` and no operation
- **THEN** startup fails naming the method

#### Scenario: System method
- **WHEN** an account with no role calls the own-access method
- **THEN** the call succeeds

### Requirement: Read operations cannot write
RPC methods with operation `VIEW` and `LOOKUP` methods SHALL run in a read-only database transaction, so nothing they attempt to insert, update or delete is stored: SQL writes and new entities fail; changes to loaded entities are discarded. A method MAY opt out of the transaction with `@Transactional(propagation = NOT_SUPPORTED)` (e.g. calls to external services); it still must not write.

#### Scenario: View method writes by mistake
- **WHEN** a method declared `op = VIEW` updates a row with SQL
- **THEN** the call fails and the row is unchanged

#### Scenario: View method changes a loaded entity
- **WHEN** a method declared `op = VIEW` changes a loaded entity
- **THEN** the change is not stored

#### Scenario: Normal read
- **WHEN** a `VIEW` method only reads
- **THEN** it returns its data as before

### Requirement: Access always enforced
App access checks on RPCs and in the client SHALL always be enforced; there SHALL be no setting that only logs denied checks. The platform admin (`tms-platform-admin`) prepares departments and roles after a deploy. (Supersedes the former "Enforcement switch", dev 2026-12-15.)

#### Scenario: Denied call
- **WHEN** an account without access calls a method of `tms.trip`
- **THEN** the response is `PERMISSION_DENIED` and the client shows no button for it

### Requirement: View-only badge
When an account can view an app but can neither write nor delete in it, the client SHALL mark the app "Chỉ xem" on its home tile, its sidebar entry and its page title. A parent app SHALL be marked only when every visible child is view-only. The mark SHALL follow company switches.

#### Scenario: View only
- **WHEN** an account has view but no write and no delete on `tms.trip`
- **THEN** the `tms.trip` tile, sidebar entry and page title show "Chỉ xem"

#### Scenario: Has write
- **WHEN** the account also has write on `tms.trip`
- **THEN** no mark is shown

### Requirement: Edit and delete on forms and lists
For a record, the client SHALL treat it as editable when the record carries `canEdit = true`, or, when it carries no such flag, when the account has write on the page's app; deletable likewise with `canDelete` and delete. A non-editable record SHALL open read-only like other read-only records, without save; a non-deletable record SHALL show no delete action. Creating SHALL need write on the app. The server SHALL still enforce access on every call.

#### Scenario: No write on the app
- **WHEN** an account with view only opens a record of `tms.trip`
- **THEN** the form is read-only, with no save and no delete, and the list has no create action

#### Scenario: Record flag wins
- **WHEN** a record carries `canEdit = false` and the account has write on the app
- **THEN** the record opens read-only

#### Scenario: Write without delete
- **WHEN** an account has write but no delete on the app
- **THEN** records open editable and show no delete action
