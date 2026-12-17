## ADDED Requirements

### Requirement: Code-declared app catalog
The system SHALL build the app catalog from `AppDefinition` beans at startup, upserting `security_app` (id, module, label, partner/assignee columns reserved for `rbac-data-scope`) and `security_field_group` (app_id, code, label, columns). An app or field group present in the database but no longer declared SHALL be marked `deprecated = true` and SHALL NOT be deleted; deprecated entries SHALL NOT contribute to effective access. Every `@RpcMethod(app = X)` SHALL reference a declared app, otherwise the application SHALL fail to start with a message naming the method and `X`.

#### Scenario: New app synced
- **WHEN** the app starts with a new definition `tms.trip`
- **THEN** `security_app` contains `tms.trip` with `deprecated = false`

#### Scenario: Removed app deprecated
- **WHEN** the app starts and `fleet.tyre` is no longer declared
- **THEN** `fleet.tyre` remains with `deprecated = true` and grants nothing

#### Scenario: Unknown app on RPC
- **WHEN** a service declares `@RpcMethod(app = "tms.rocket", op = VIEW)` and no definition exists
- **THEN** startup fails with a message containing the method name and `tms.rocket`

### Requirement: Department tree
A department SHALL belong to exactly one company node of type COMPANY or BRANCH and MAY have a parent department in the same company. The tree SHALL be at most 3 levels deep; `parent_path` SHALL be computed by the server. `code` SHALL be unique within the company. Each department MAY have one `manager_account_id`, which SHALL be a company user of that company and SHALL NOT affect permissions.

#### Scenario: Team under department
- **WHEN** team `DX1` is created under department `VH` of `BEE-HPH`
- **THEN** it is stored with `company_id = BEE-HPH` and `parent_path` = `VH`'s path + its own id

#### Scenario: Fourth level rejected
- **WHEN** a department is created under a node that is already at level 3
- **THEN** it fails with `DEPARTMENT_DEPTH_EXCEEDED`

#### Scenario: Parent in another company rejected
- **WHEN** a department of `BEE-HCM` is given a parent department of `BEE-HPH`
- **THEN** it fails with `DEPARTMENT_PARENT_INVALID`

#### Scenario: Deactivate with active children
- **WHEN** a department with an `ACTIVE` sub-department or members is deactivated
- **THEN** it fails with `DEPARTMENT_IN_USE`

### Requirement: Company users
`core_company_user (account_id, company_id)` SHALL be unique and SHALL hold `department_id` (nullable), `is_default` and `status`. `department_id`, when set, SHALL reference an `ACTIVE` department of the same `company_id`. An account MAY belong to different departments in different company nodes. An INTERNAL account with no department at the working company SHALL have no app access, and `getMyAccess` SHALL report it as `UNPLACED`. An EXTERNAL account SHALL have no department.

#### Scenario: Unplaced internal user
- **WHEN** INTERNAL account A is a company user of `BEE-HPH` with `department_id = NULL` and works at `BEE-HPH`
- **THEN** A has no app access and `getMyAccess` returns status `UNPLACED`

#### Scenario: Department of another company rejected
- **WHEN** A's company-user row at `BEE-HPH` is given a department of `BEE-HCM`
- **THEN** it fails with `DEPARTMENT_PARENT_INVALID`

#### Scenario: Different departments in different companies
- **WHEN** A is in department `VH` at `BEE-HPH` and department `KT` at `BEE-HCM`
- **THEN** both rows are accepted

### Requirement: Working company resolution
The working company SHALL be the `X-Company-Id` header when present; otherwise the account's `ACTIVE` company-user row with `is_default = true`, else its oldest `ACTIVE` row, else none. At most one row per account SHALL have `is_default = true`. The header SHALL name a company where the account has an `ACTIVE` company-user row. A working company whose status is `INACTIVE` SHALL be rejected with HTTP 403 `COMPANY_INACTIVE`. Company and account ids SHALL be numeric (`BIGINT`); a non-numeric header SHALL be rejected with HTTP 403.

#### Scenario: Default company without header
- **WHEN** A has `ACTIVE` rows at `BEE-HPH` (`is_default`) and `BEE-HCM` (older) and sends no header
- **THEN** the working company is `BEE-HPH`

#### Scenario: Inactive working company
- **WHEN** A sends `X-Company-Id` of a company with status `INACTIVE`
- **THEN** the request is rejected with 403 `COMPANY_INACTIVE`

### Requirement: Three-tier roles
A role SHALL be one of: SYSTEM (`company_id` and `department_id` NULL), company CUSTOM (`company_id` set), department CUSTOM (`company_id` and `department_id` set). SYSTEM roles SHALL be editable only by a platform admin and SHALL NOT be assigned to departments or accounts. A company CUSTOM role SHALL be usable anywhere in its company's tree; a department CUSTOM role SHALL be usable only by that department and its members. A role MAY be created empty or copied from any visible role, recording `source_role_id`; a copy SHALL NOT change when its source changes, and `compareWithSource` SHALL return per-app differences. `category` (INTERNAL / EXTERNAL) SHALL match the category of every account receiving it. `code` SHALL be unique within its owner.

#### Scenario: Copy a system role to the company
- **WHEN** the admin of `BEE` copies SYSTEM `DISPATCHER`
- **THEN** a company CUSTOM role owned by `BEE` with the same app access and `source_role_id` = `DISPATCHER` is created

#### Scenario: Copy does not follow source
- **WHEN** the platform admin later adds `tms.order` to SYSTEM `DISPATCHER`
- **THEN** the copy is unchanged and `compareWithSource` lists `tms.order` as added in the source

#### Scenario: System role cannot be assigned
- **WHEN** a SYSTEM role is added to a department or to an account
- **THEN** it fails with `ROLE_SYSTEM_NOT_ASSIGNABLE`

#### Scenario: System role read-only for company admin
- **WHEN** a non-platform admin saves a SYSTEM role
- **THEN** it fails with `ROLE_SYSTEM_READONLY`

#### Scenario: Department role used by another department
- **WHEN** a role owned by department `VH-HCM` is added to department `VH-HPH`
- **THEN** it fails with `ROLE_SCOPE_INVALID`

#### Scenario: Category mismatch
- **WHEN** an EXTERNAL role is assigned to an INTERNAL account
- **THEN** it fails with `ROLE_CATEGORY_MISMATCH`

### Requirement: Per-app access on a role
Each `security_role_app (role_id, app_id)` row SHALL hold `view_scope`, `is_write`, `write_scope`, `is_delete`, `delete_scope`, `is_print`, `is_export`. Business actions (combine, approve, cancel, lock) SHALL be covered by `is_write`. The system SHALL enforce: `is_write = (write_scope IS NOT NULL)`, `is_delete = (delete_scope IS NOT NULL)`, `is_delete ⇒ is_write`, `rank(delete_scope) ≤ rank(write_scope) ≤ rank(view_scope)`. INTERNAL roles SHALL use `OWN < DEPARTMENT < BRANCH < COMPANY < ORGANIZATION`; EXTERNAL roles SHALL use `OWN < PARTNER`. Deprecated apps SHALL NOT be added.

#### Scenario: Edit team, delete own
- **WHEN** a role sets `tms.trip` view `DEPARTMENT`, write `DEPARTMENT`, delete `OWN`
- **THEN** it is saved

#### Scenario: Delete wider than write rejected
- **WHEN** a role sets write `OWN` and delete `DEPARTMENT`
- **THEN** it fails with `ROLE_SCOPE_ORDER_INVALID`

#### Scenario: Delete without write rejected
- **WHEN** a role sets `is_delete = true` and `is_write = false`
- **THEN** it fails with `ROLE_SCOPE_ORDER_INVALID`

#### Scenario: Internal scope on external role rejected
- **WHEN** an EXTERNAL role sets view `BRANCH`
- **THEN** it fails with `ROLE_SCOPE_CATEGORY_INVALID`

### Requirement: Column group levels on a role
`security_role_field_group (role_id, app_id, field_group_code, level)` SHALL store `HIDDEN < MASKED < READ < WRITE`. A field group with no row SHALL count as `HIDDEN`. `WRITE` SHALL require `is_write` on the same app. This change SHALL store and return levels; applying them to data is out of scope (`rbac-field`).

#### Scenario: Write level without write access
- **WHEN** a role gives `tms.trip/revenue` level `WRITE` while `tms.trip` has `is_write = false`
- **THEN** it fails with `ROLE_FIELD_LEVEL_INVALID`

### Requirement: Department roles
`core_department_role (department_id, role_id)` SHALL list the roles of a department. Members of a department SHALL receive those roles live (no copy). Roles SHALL NOT be inherited by sub-departments.

#### Scenario: Member inherits live
- **WHEN** role `VIEWER_REPORT` is added to department `VH`
- **THEN** every member of `VH` has its access on their next request, without any per-account write

#### Scenario: Not inherited down the tree
- **WHEN** department `VH` has `DISPATCH_LEAD` and team `DX1` under it has `DISPATCHER`
- **THEN** a member of `DX1` gets `DISPATCHER` only

### Requirement: Personal roles with optional expiry
`security_account_role (account_id, company_id, role_id)` SHALL reference an existing company-user row and MAY set `reason` and `expires_at`; it SHALL give access only at that company, never at its subsidiaries (dev 2026-12-15, rbac-company-local-access: `include_children` removed — a personal role applies only at its company). `reason` SHALL be required when `expires_at` is set. Rows with `expires_at` in the past SHALL be ignored; a daily job SHALL delete them and evict caches. This SHALL be the only way EXTERNAL accounts receive roles.

#### Scenario: Temporary cover
- **WHEN** E gets `DISPATCH_LEAD` at `BEE-HPH` with `expires_at = 2026-12-23` and a reason
- **THEN** E has its access until that time and not after

#### Scenario: Expiry without reason
- **WHEN** a personal role is saved with `expires_at` and no `reason`
- **THEN** it fails with `ACCOUNT_ROLE_REASON_REQUIRED`

#### Scenario: Not a company user
- **WHEN** a role is assigned to A at a company where A has no company-user row
- **THEN** it fails with `MEMBER_NOT_FOUND`

### Requirement: Access overrides
`security_account_app_override` SHALL grant extra access on one app for one account at one company, with required `reason`, optional `expires_at` and status `ACTIVE` / `REVOKED`. An override SHALL only add access and SHALL obey the same scope-order rules after merge.

#### Scenario: Export for one week
- **WHEN** A gets an override `tms.trip` `is_export = true` expiring in 7 days
- **THEN** A can export trips for 7 days, and the override is ignored afterwards

### Requirement: Effective access at a working branch
The effective access of account A at company node Y SHALL be computed at runtime from: roles of A's department at Y, A's non-expired personal roles at Y (never those assigned at an ancestor of Y), and A's `ACTIVE` non-expired overrides at Y. Only `ACTIVE` roles and non-deprecated apps and field groups SHALL count. For each app the result SHALL take the highest `view_scope`, `write_scope`, `delete_scope` and field-group level, and OR the flags. Grants only; nothing SHALL reduce access. The result SHALL be cached per `(account, company)`.

#### Scenario: Department plus personal role
- **WHEN** A's department gives `tms.trip` view `DEPARTMENT`, write `OWN`, and a personal role gives view `BRANCH`, print
- **THEN** A's `tms.trip` access is view `BRANCH`, write `OWN`, print

#### Scenario: Personal role not inherited by subsidiaries
- **WHEN** A has `VIEWER_REPORT` at `BEE` and is also a placed user of `BEE-HPH`
- **THEN** A does not have `VIEWER_REPORT` at `BEE-HPH` unless it is assigned there

#### Scenario: Inactive role excluded
- **WHEN** one of A's two roles becomes `INACTIVE`
- **THEN** A's access is that of the remaining role only

### Requirement: Explain effective access
`getMyAccess` SHALL return the caller's effective access at the current company (for UI). `explainAccess(accountId, companyId)` SHALL return, per app, the merged access and each source (`DEPARTMENT` + department, `PERSONAL` + role + inherited flag + expiry, `OVERRIDE` + reason + expiry). It SHALL require `core.member` write access at the current company, or the caller asking about themself.

#### Scenario: Two sources
- **WHEN** `tms.trip` view comes from the department role and a personal role
- **THEN** `explainAccess` lists `tms.trip` once with both sources

### Requirement: RPC enforcement
`@RpcMethod` SHALL accept `app` and `op` (`VIEW`, `WRITE`, `DELETE`, `PRINT`, `EXPORT`). After the existing `AccessLevel` check, `RpcDispatcher` SHALL reject a call with `PERMISSION_DENIED` when the method declares `app` and the caller's effective access at the current company lacks `op` on that app (VIEW = has the app; WRITE = `is_write`; DELETE = `is_delete`; PRINT / EXPORT = flags). Accounts with realm role `tms-platform-admin` SHALL pass through the access of the built-in role `PLATFORM_ADMIN` (change `rbac-builtin-admin`), not a bypass. Every method SHALL declare `app` + `op` or a shared kind (`SELF` / `LOOKUP`), and only shared methods skip the app check (change `rbac-access-ui`).

#### Scenario: Missing write
- **WHEN** an account with view-only `tms.trip` calls a method `app = "tms.trip", op = WRITE`
- **THEN** the response is `PERMISSION_DENIED`

#### Scenario: Platform admin through the built-in role
- **WHEN** a `tms-platform-admin` calls the same method
- **THEN** the call proceeds because the built-in role `PLATFORM_ADMIN` grants every app at the highest level (no bypass; change `rbac-builtin-admin`)

#### Scenario: Shared method
- **WHEN** a method declares `shared = SELF` or `LOOKUP` instead of `app`
- **THEN** no app check is made (change `rbac-access-ui`)

### Requirement: Anti-escalation and last admin
Saving a CUSTOM role, adding a role to a department, assigning a personal role and creating an override SHALL fail with `ROLE_ESCALATION_DENIED` when any resulting app attribute exceeds the actor's own effective access at the current company. Changes that leave a company with no account holding write access to `core.member` SHALL fail with `MEMBER_LAST_ADMIN`. The platform admin is checked the same way, against the full access of the built-in role (change `rbac-builtin-admin`).

#### Scenario: Grant beyond own access
- **WHEN** an actor with `tms.trip` view `DEPARTMENT` assigns a role with view `BRANCH`
- **THEN** it fails with `ROLE_ESCALATION_DENIED`

#### Scenario: Remove last admin
- **WHEN** the only account with `core.member` write at X is moved out of its department
- **THEN** it fails with `MEMBER_LAST_ADMIN`

### Requirement: Cache invalidation
Changing an account's department, a department's role list, a role or its app / field-group rows, a personal role, an override, or the app catalog SHALL evict affected cached access so the next request sees the change.

#### Scenario: Department role visible immediately
- **WHEN** a role is added to department `VH`
- **THEN** members' next requests include it without waiting for the cache TTL

### Requirement: Administration UI
The settings app SHALL provide: **Phòng ban** (tree; tab Role = role list; tab Quyền theo phòng ban = app × access matrix with sources and exceptions; warning for a department with members but no role), **User công ty** (add account, assign department, filter unplaced, personal roles with expiry), **Role** (tabs SYSTEM / Công ty / Phòng; app × access matrix with scopes, flags and field-group levels; copy; compare with source; where used; affected departments and accounts shown before save), **Override**, and **Quyền thực tế**. The sidebar, app tiles and breadcrumb SHALL hide apps the user cannot view; opening one directly SHALL show a no-permission page; an unplaced user SHALL see a "not placed yet" message. The backend remains authoritative.

#### Scenario: App hidden without view
- **WHEN** the user has no access to `tms.trip` at the current company
- **THEN** the trip app is not listed and opening its path shows "Không có quyền"

#### Scenario: Matrix enforces scope order
- **WHEN** the admin lowers view to `OWN` while write is `DEPARTMENT`
- **THEN** the editor lowers write and delete to `OWN` before saving
