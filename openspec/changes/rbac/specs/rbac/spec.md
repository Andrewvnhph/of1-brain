## ADDED Requirements

### Requirement: Code-declared permission catalog
The system SHALL build the permission catalog from `PermissionDefinition` beans at startup, upserting `security_module` and `security_permission` (id, module, label, `kind`, `screen_id`, `assignable`, `audience`). `kind` SHALL be `SCREEN` (access to a screen), `ACTION` (a function or RPC) or `FIELD` (reserved for column permissions, not used in this change). A permission present in the database but no longer declared in code SHALL be marked `deprecated = true` and SHALL NOT be deleted. Deprecated permissions SHALL NOT appear in any effective permission set.

#### Scenario: New permission synced
- **WHEN** the app starts with a new definition `vehicle:export`
- **THEN** `security_permission` contains `vehicle:export` with `deprecated = false`

#### Scenario: Removed permission deprecated
- **WHEN** the app starts and `driver:edit` is no longer declared
- **THEN** `driver:edit` remains in the table with `deprecated = true` and is not returned by the permission loader

#### Scenario: Re-declared permission restored
- **WHEN** a deprecated permission is declared again
- **THEN** it is stored with `deprecated = false`

### Requirement: Fail fast on undeclared RPC permission
Every non-empty `@RpcMethod(permission = X)` SHALL reference a declared permission. If any does not, the application SHALL fail to start with an error naming the method and `X`.

#### Scenario: Unknown permission on RPC
- **WHEN** a service declares `@RpcMethod(permission = "vehicle:fly")` and no definition exists
- **THEN** startup fails with a message containing the method name and `vehicle:fly`

### Requirement: System roles
System roles SHALL be data rows with `company_id = NULL`, created and edited only by a platform admin (`tms-platform-admin`) through `saveRole`; no system role is seeded. A role with `grant_all_assignable = true` SHALL grant every non-deprecated permission with `assignable = true`, including permissions added later, and only system roles MAY set this flag. Non-platform-admin users SHALL only read and clone system roles.

#### Scenario: Platform admin creates a system role
- **WHEN** a platform admin saves a role without `companyId`
- **THEN** a system role is stored with `company_id = NULL` and is visible in every company

#### Scenario: Grant-all role gets new permission automatically
- **WHEN** a new assignable permission is declared and the app restarts
- **THEN** an account holding a system role with `grant_all_assignable = true` at company X has that permission at X

#### Scenario: Grant-all on custom role rejected
- **WHEN** a custom role is saved with `grant_all_assignable = true`
- **THEN** it fails with `ROLE_SYSTEM_READONLY`

#### Scenario: System role is read-only for company admins
- **WHEN** `saveRole` is called for a role with `company_id = NULL` by a non-platform admin
- **THEN** it fails with `ROLE_SYSTEM_READONLY`

### Requirement: Company custom roles
A user holding `security.role:manage` at the current company X SHALL be able to create a custom role owned by X, either empty or cloned from a system role or a custom role visible at X. Cloning SHALL copy the permission list and record `source_role_id`; the clone SHALL NOT change when the source changes later. `code` SHALL be unique within the owning company. Custom roles SHALL only contain permissions with `assignable = true` whose `audience` is compatible with the role's `audience`.

#### Scenario: Clone a system role
- **WHEN** admin of X clones system role `DISPATCHER` as `DISPATCHER_HN`
- **THEN** a role with `company_id = X`, `source_role_id` = id of `DISPATCHER` and the same permissions is created

#### Scenario: Clone does not follow source
- **WHEN** the platform admin later adds `planning:export` to `DISPATCHER`
- **THEN** the clone does not contain `planning:export` and `diffWithSource` returns it in `added`

#### Scenario: Non-assignable permission rejected
- **WHEN** a custom role is saved with `platform.company:create` (`assignable = false`)
- **THEN** it fails with `ROLE_PERMISSION_NOT_ASSIGNABLE`

#### Scenario: Duplicate code within company
- **WHEN** a second custom role with code `DISPATCHER_HN` is saved in X
- **THEN** it fails with `ROLE_CODE_DUPLICATED`

#### Scenario: Role in use cannot be deleted
- **WHEN** a custom role with active assignments is deleted
- **THEN** it fails with `ROLE_IN_USE`; setting it `INACTIVE` is allowed and removes its permissions from effective sets

### Requirement: Role assignment scoped to company tree
An assignment SHALL be `(account, role, company, include_children)`. A custom role owned by node O SHALL only be assignable at O or a descendant of O, otherwise `ROLE_SCOPE_INVALID`. A partner account SHALL only receive roles with `audience = PARTNER`, otherwise `ROLE_AUDIENCE_MISMATCH`.

#### Scenario: Custom role outside its subtree
- **WHEN** a role owned by `BEE-HPH` is assigned at `BEE-HCM`
- **THEN** it fails with `ROLE_SCOPE_INVALID`

#### Scenario: Partner gets internal role
- **WHEN** an internal-audience role is assigned to a partner account
- **THEN** it fails with `ROLE_AUDIENCE_MISMATCH`

### Requirement: Effective permissions with inheritance
The effective permissions of account A at company Y SHALL be the union of permissions of `ACTIVE` roles assigned to A at Y, plus those assigned to A at any ancestor of Y with `include_children = true`, excluding deprecated permissions.

#### Scenario: Inherited from organization
- **WHEN** A has role `VIEWER` at `BEE` with `include_children = true`
- **THEN** A's effective permissions at `BEE-HPH-HN` include every permission of `VIEWER`

#### Scenario: Not inherited without flag
- **WHEN** A has role `VIEWER` at `BEE` with `include_children = false`
- **THEN** A has no permission from it at `BEE-HPH`

### Requirement: Merge of multiple roles (highest wins)
An account MAY hold several roles at the same company and inherit more from ancestors. Permissions SHALL be grant-only (no deny): the effective set SHALL be the union of all contributing roles, so a permission granted by any one role is held, and no role SHALL reduce what another grants. A role reached through more than one path SHALL count once. Anti-escalation and RPC enforcement SHALL use the merged set.

#### Scenario: Two roles at the same company
- **WHEN** A holds `VIEWER` {`vehicle:view`} and `DISPATCHER` {`vehicle:view`, `planning:create`} at X
- **THEN** A's effective permissions at X are exactly {`vehicle:view`, `planning:create`}

#### Scenario: Direct and inherited roles merged
- **WHEN** A holds `VIEWER` at `BEE` with `include_children = true` and `DISPATCHER` at `BEE-HPH-HN`
- **THEN** A's effective permissions at `BEE-HPH-HN` are the union of both roles

#### Scenario: Narrow role does not remove permissions
- **WHEN** A holds a grant-all system role and also a custom role with only `vehicle:view` at X
- **THEN** A still holds every assignable permission at X

#### Scenario: Inactive role excluded from merge
- **WHEN** one of A's two roles at X becomes `INACTIVE`
- **THEN** A's effective permissions at X are those of the remaining role only

### Requirement: Explain effective permissions
`SecurityMemberService.getEffectivePermissions(accountId, companyId)` SHALL return each effective permission with its sources (`roleId`, `roleName`, `assignedAtCompanyId`, `inherited`). It SHALL require `security.member:manage` at the current company, or the caller asking about themself.

#### Scenario: Permission granted by two roles
- **WHEN** `vehicle:view` comes from `VIEWER` inherited from `BEE` and `DISPATCHER` assigned at `BEE-HPH-HN`
- **THEN** the result lists `vehicle:view` once with two sources, the first marked `inherited = true`

### Requirement: Company access through inherited assignment
`CompanyResolver` SHALL accept `X-Company-Id = Y` for an internal account when the account has an `ACTIVE` membership at Y, or has an `ACTIVE` membership at an ancestor Z of Y together with an assignment at Z with `include_children = true`.

#### Scenario: Access branch via organization assignment
- **WHEN** A is a member of `BEE` with an inheriting assignment there and sends `X-Company-Id` of `BEE-HPH-HN`
- **THEN** the request resolves company `BEE-HPH-HN`

### Requirement: Anti-escalation and last admin
Outside platform admin, `saveRole` and `assignRole` SHALL fail with `ROLE_ESCALATION_DENIED` when the role contains any permission the actor does not hold at the current company. Revoking or deactivating SHALL fail with `MEMBER_LAST_ADMIN` when it would leave the company with no account holding `security.member:manage` there.

#### Scenario: Grant beyond own permissions
- **WHEN** an actor without `planning:approve` assigns a role containing `planning:approve`
- **THEN** it fails with `ROLE_ESCALATION_DENIED`

#### Scenario: Remove last admin
- **WHEN** the only assignment granting `security.member:manage` at X is revoked
- **THEN** it fails with `MEMBER_LAST_ADMIN`

### Requirement: RPC permission enforcement
`RpcDispatcher` SHALL, after the `AccessLevel` check, reject a call to a method with non-empty `permission` with `PERMISSION_DENIED` when the context has no company or the effective permissions lack it. Accounts with Keycloak realm role `tms-platform-admin` SHALL bypass this check. Methods with empty `permission` SHALL behave as before.

#### Scenario: Missing permission
- **WHEN** an account without `vehicle:edit` calls a method annotated `permission = "vehicle:edit"`
- **THEN** the response is an error with code `PERMISSION_DENIED`

#### Scenario: Platform admin bypass
- **WHEN** a `tms-platform-admin` account calls the same method
- **THEN** the call proceeds

#### Scenario: No permission declared
- **WHEN** a method has no `permission`
- **THEN** behaviour is unchanged

### Requirement: Screen permissions
A screen (`AppConfig` or `AppChild` in `AppRegistry`) MAY declare `permission` referencing a `SCREEN` permission. The host SHALL hide a screen from the sidebar, app tiles and breadcrumb when the user lacks its permission at the current company, and SHALL show a "no permission" page when it is opened directly. A screen without `permission` SHALL stay visible to every user. In the role editor, removing a screen's access SHALL also remove the `ACTION` permissions with the same `screen_id`.

#### Scenario: Screen hidden without permission
- **WHEN** the user lacks `tms.vehicle:screen` at X
- **THEN** the vehicle screen is not listed and opening its path shows "no permission"

#### Scenario: Screen without declared permission
- **WHEN** a screen declares no `permission`
- **THEN** every user sees it, as before

#### Scenario: Untick screen access clears its functions
- **WHEN** an admin unticks access to the vehicle screen in the role editor
- **THEN** `vehicle:create`, `vehicle:edit`, `vehicle:delete` with `screen_id = tms.vehicle` are unticked too

### Requirement: Permission cache invalidation
Any write to roles, role permissions, assignments or the catalog sync SHALL evict the `permissions` cache so the next request sees the change.

#### Scenario: Assignment visible immediately
- **WHEN** a role is assigned to A at X
- **THEN** A's next request at X includes the role's permissions without waiting for cache TTL

### Requirement: Role and member management UI
The settings app SHALL provide **Vai trò** (system roles editable only by a platform admin, read-only with a clone action for others; company roles editable with a module × action permission matrix and source diff) and **Thành viên** (members of the current company with their roles and an "apply to child units" option). Actions SHALL be hidden or disabled when the user lacks `security.role:manage` / `security.member:manage`; the backend remains authoritative.

#### Scenario: Viewer sees no edit action
- **WHEN** a user without `security.role:manage` opens Vai trò
- **THEN** create, clone and save actions are not available
