## ADDED Requirements

### Requirement: Company node type
Each `core_company` row SHALL have a `type` of `ORGANIZATION`, `COMPANY` or `BRANCH`, stored as a string. When `type` is omitted on create, the system SHALL use `COMPANY`. Every node, whatever its type, SHALL remain a valid `company_id` for `CompanyEntity` data and for `core_account_company`.

#### Scenario: Default type
- **WHEN** `save` creates a company without `type`
- **THEN** the company is stored with `type = COMPANY`

#### Scenario: Invalid type rejected
- **WHEN** `save` is called with `type = "DEPARTMENT"`
- **THEN** it fails with error code `COMPANY_TYPE_INVALID`

### Requirement: Parent–child type matrix
The system SHALL enforce these parent rules on create, update and move:

| Node type | Allowed parent |
|---|---|
| `ORGANIZATION` | none |
| `COMPANY` | none, `ORGANIZATION` |
| `BRANCH` | `COMPANY` only |

The tree therefore has at most 3 levels. A violation SHALL fail with error code `COMPANY_PARENT_INVALID`. A referenced parent that does not exist SHALL fail with `NOT_FOUND`.

#### Scenario: Branch under company
- **WHEN** `save` creates `{type: BRANCH, parentId: <COMPANY id>}`
- **THEN** the branch is created

#### Scenario: Branch under branch rejected
- **WHEN** `save` creates `{type: BRANCH, parentId: <BRANCH id>}`
- **THEN** it fails with `COMPANY_PARENT_INVALID`

#### Scenario: Branch directly under organization rejected
- **WHEN** `save` creates `{type: BRANCH, parentId: <ORGANIZATION id>}`
- **THEN** it fails with `COMPANY_PARENT_INVALID`

#### Scenario: Organization with parent rejected
- **WHEN** `save` creates `{type: ORGANIZATION, parentId: <any id>}`
- **THEN** it fails with `COMPANY_PARENT_INVALID`

#### Scenario: Branch without parent rejected
- **WHEN** `save` creates `{type: BRANCH}` with no `parentId`
- **THEN** it fails with `COMPANY_PARENT_INVALID`

#### Scenario: Company under company rejected
- **WHEN** `save` creates `{type: COMPANY, parentId: <COMPANY id>}`
- **THEN** it fails with `COMPANY_PARENT_INVALID`

#### Scenario: Standalone company allowed
- **WHEN** `save` creates `{type: COMPANY}` with no `parentId`
- **THEN** the company is created with `rootId` equal to its own `id`

### Requirement: Hierarchical company code
The client SHALL supply `localCode` (trimmed, upper-cased, matching `^[A-Z0-9_]{1,20}$`, no `-`; otherwise `COMPANY_CODE_INVALID`). The system SHALL compute `code` = `localCode` for a node without parent, else `<parent.code>-<localCode>`, and SHALL NOT accept `code` from the client. `code` SHALL be unique across `core_company` (`COMPANY_CODE_DUPLICATED`). When a node's `localCode` or parent changes, the system SHALL recompute `code` for the node and all its descendants in the same transaction, and SHALL fail with `COMPANY_CODE_DUPLICATED` (changing nothing) if any recomputed code collides.

#### Scenario: Three-level code
- **WHEN** organization `BEE`, company with `localCode = "HPH"` under it, and branch with `localCode = "hn"` under that company are created
- **THEN** their codes are `BEE`, `BEE-HPH` and `BEE-HPH-HN`

#### Scenario: Same local code under different parents
- **WHEN** a branch `HN` is created under `BEE-HPH` and another branch `HN` under `BEE-HCM`
- **THEN** both are created as `BEE-HPH-HN` and `BEE-HCM-HN`

#### Scenario: Duplicate full code rejected
- **WHEN** a second branch `HN` is created under `BEE-HPH`
- **THEN** it fails with `COMPANY_CODE_DUPLICATED`

#### Scenario: Local code with dash rejected
- **WHEN** `save` is called with `localCode = "HP-H"`
- **THEN** it fails with `COMPANY_CODE_INVALID`

#### Scenario: Move recomputes codes
- **WHEN** company `BEE-HPH` with branch `BEE-HPH-HN` is moved under organization `ABC`
- **THEN** their codes become `ABC-HPH` and `ABC-HPH-HN`

#### Scenario: Client-supplied code ignored
- **WHEN** `save` is called with `code = "XYZ"` and `localCode = "HPH"` under `BEE`
- **THEN** the stored code is `BEE-HPH`

### Requirement: Derived root and path
On every save or move the system SHALL compute: `root_id` = id of the top ancestor (own id when no parent); `parent_path` = `/` + ids from root to the node itself joined by `/` + `/` (e.g. `/A/B/C/`); `full_name` = names from root to node joined by ` / `. These fields SHALL NOT be accepted from the client.

#### Scenario: Three-level path
- **WHEN** organization `A`, company `B` (parent `A`) and branch `C` (parent `B`) are created
- **THEN** `C.rootId = A`, `C.parentPath = "/A/B/C/"` and `C.fullName = "<A.name> / <B.name> / <C.name>"`

#### Scenario: Client-supplied path ignored
- **WHEN** `save` is called with `parentPath = "/X/"` and `rootId = "X"`
- **THEN** the stored values are the computed ones

### Requirement: Move a subtree
`move(id, newParentId)` SHALL change a node's parent (or detach it when `newParentId` is null), re-check the type matrix, and recompute `root_id`, `parent_path`, `full_name` and `code` for the node and all its descendants in one transaction. (The matrix makes a cycle impossible.) Renaming a node SHALL recompute `full_name` of its descendants.

#### Scenario: Move company with branches
- **WHEN** company `B` with branch `C` is moved from organization `A` to organization `D`
- **THEN** `B.rootId = D`, `C.rootId = D` and `C.parentPath = "/D/B/C/"`

#### Scenario: Rename propagates
- **WHEN** company `B` is renamed to `B2`
- **THEN** branch `C.fullName` becomes `"<A.name> / B2 / <C.name>"`

### Requirement: Type is fixed after creation
A node's `type` SHALL NOT change after it is created; `save` of an existing node with a different `type` SHALL fail with `COMPANY_TYPE_IMMUTABLE`.

#### Scenario: Company cannot become branch
- **WHEN** existing company `B` is saved with `type = BRANCH`
- **THEN** it fails with `COMPANY_TYPE_IMMUTABLE`

### Requirement: Vietnamese tax code
`tax_code` is optional for every type. When present, the system SHALL normalise it (trim, remove spaces) and SHALL require 10 digits or 10 digits + `-` + 3 digits (`COMPANY_TAX_CODE_INVALID`). A non-null `tax_code` SHALL be unique across `core_company` (`COMPANY_TAX_CODE_DUPLICATED`). For a `BRANCH` whose parent has a tax code, the branch tax code, when present, SHALL have the form `<parent tax code>-NNN` (`COMPANY_TAX_CODE_INVALID`).

#### Scenario: Branch tax code follows parent
- **WHEN** a branch under a company with `taxCode = "0101234567"` is saved with `taxCode = "0101234567-001"`
- **THEN** the branch is saved

#### Scenario: Branch tax code of another company rejected
- **WHEN** the same branch is saved with `taxCode = "0309999999-001"`
- **THEN** it fails with `COMPANY_TAX_CODE_INVALID`

#### Scenario: Duplicate tax code rejected
- **WHEN** a company is saved with a tax code already used by another company
- **THEN** it fails with `COMPANY_TAX_CODE_DUPLICATED`

#### Scenario: Organization without tax code
- **WHEN** an `ORGANIZATION` is saved without `taxCode`
- **THEN** it is saved

### Requirement: Address and contact
Each node SHALL store an optional registered address and general contact: `address` (text, ≤ 500), `countryId`, `provinceId`, `wardId` (references to `core_country` / `core_province` / `core_ward`), `phone`, `email`, `website`. On save the system SHALL trim all of them; `email`, when present, SHALL be lower-cased and SHALL be a single valid address (`COMPANY_EMAIL_INVALID`). When `provinceId` is set it SHALL belong to `countryId`, and when `wardId` is set it SHALL belong to `provinceId` (`COMPANY_GEO_INVALID`). These fields SHALL NOT be inherited from the parent.

#### Scenario: Branch with its own address
- **WHEN** a branch is saved with `address = "12 Lê Lợi"`, `provinceId = <Hà Nội>`, `email = " HN@Bee.vn "`
- **THEN** it is stored with `email = "hn@bee.vn"` and its own address, independent of the parent's

#### Scenario: Invalid email rejected
- **WHEN** a company is saved with `email = "abc@"`
- **THEN** it fails with `COMPANY_EMAIL_INVALID`

#### Scenario: Ward outside province rejected
- **WHEN** a company is saved with `provinceId = <Hà Nội>` and a `wardId` of Hải Phòng
- **THEN** it fails with `COMPANY_GEO_INVALID`

#### Scenario: Contact fields optional
- **WHEN** an `ORGANIZATION` is saved with no address, phone or email
- **THEN** it is saved

### Requirement: Deactivation guard
`changeStatus(id, INACTIVE)` SHALL fail with `COMPANY_HAS_ACTIVE_CHILDREN` when the node has at least one `ACTIVE` child. A node SHALL NOT be created or moved under an `INACTIVE` parent (`COMPANY_PARENT_INACTIVE`).

#### Scenario: Deactivate company with active branch
- **WHEN** `changeStatus(B, INACTIVE)` is called while branch `C` is `ACTIVE`
- **THEN** it fails with `COMPANY_HAS_ACTIVE_CHILDREN`

#### Scenario: Deactivate leaf
- **WHEN** `changeStatus(C, INACTIVE)` is called on a branch without children
- **THEN** `C.status = INACTIVE`

### Requirement: Query the hierarchy
`CoreCompanyService` SHALL expose, to internal users only (`AccessLevel.INTERNAL`): `getById(id)`, `search({text, type, rootId, parentId, status})` returning flat rows with `code`, `localCode`, `type`, `provinceName`, `phone`, `email`, `parentId`, `rootId`, `parentPath`, `fullName`, `taxCode`, `status`, `childCount`; and `getTree(rootId)` returning all nodes of that root ordered by `parent_path`. Descendants of a node SHALL be selectable by `parent_path LIKE '<node path>%'`.

#### Scenario: Search branches of one organization
- **WHEN** `search({type: BRANCH, rootId: A})` is called
- **THEN** only branches whose `rootId = A` are returned

#### Scenario: Partner user denied
- **WHEN** a partner user calls `search`
- **THEN** the call is rejected by RPC access control

### Requirement: Backward-compatible migration
The migration SHALL widen `code` to 255 characters and SHALL backfill every existing `core_company` row with `local_code = code`, `type = COMPANY`, `parent_id = NULL`, `root_id = id`, `parent_path = '/' || id || '/'`, `full_name = name`. `CompanyResolver`, `keycloak_org_id` lookup and `core_account_company` behaviour SHALL be unchanged.

#### Scenario: Existing company after migration
- **WHEN** the migration runs on a database with company `X`
- **THEN** `X.type = COMPANY`, `X.localCode = X.code`, `X.rootId = X.id` and users linked to `X` still resolve company `X`

#### Scenario: Legacy code kept until edited
- **WHEN** a migrated company whose code contains `-` is saved without changing `localCode`
- **THEN** it is saved (the `localCode` format check applies only to new or changed local codes)

### Requirement: Company settings list
The TMS web app SHALL provide **Cài đặt › Công ty** for internal users: a tree of all nodes (by `parentId`) with columns code, name, type, tax code, province, status, plus text search and an Active / Inactive / All filter. The toolbar SHALL offer only **+ Tổ chức** (new `ORGANIZATION`) and **+ Công ty** (new standalone `COMPANY`). Clicking a row SHALL open the editor for that node's type. Children SHALL be created only from the editors below.

#### Scenario: No branch creation from the list
- **WHEN** the user looks at the list toolbar
- **THEN** there is no action to create a branch

#### Scenario: Open editor by type
- **WHEN** the user clicks a `BRANCH` row
- **THEN** the branch editor opens

### Requirement: Common editor form
Every editor SHALL show: general info (local code with read-only full-code preview, name, tax code, type read-only, parent read-only) and address & contact (address, country / province / ward selects cascading through `CoreGeoService`, phone, email, website), plus Save and Activate / Deactivate. Backend error codes SHALL be shown as notifications. After a save in a child editor, the parent editor's child list SHALL reload.

#### Scenario: Code preview
- **WHEN** the user types local code `hn` in a branch editor whose parent is `BEE-HPH`
- **THEN** the editor previews `BEE-HPH-HN`

#### Scenario: Geo cascade
- **WHEN** the user changes the province
- **THEN** the selected ward is cleared and ward options reload for the new province

### Requirement: Organization editor
The `ORGANIZATION` editor SHALL contain a **Công ty & chi nhánh** tree listing its child companies and, under each, that company's branches. It SHALL offer **+ Công ty**, which opens a company editor with parent fixed to the organization, and **+ Chi nhánh**, which SHALL be enabled only when the selected tree row is a `COMPANY` that already has an `id`; it opens a branch editor with parent fixed to that company. While the organization itself has no `id` (not yet saved), the tree and both create actions SHALL be disabled with the hint "Lưu tổ chức trước". Clicking a tree row SHALL open that node's editor.

#### Scenario: Add company to organization
- **WHEN** the user clicks **+ Công ty** in the editor of saved organization `BEE`
- **THEN** a company editor opens with parent `BEE` and, after saving `HPH`, the tree shows `BEE-HPH`

#### Scenario: Branch requires a selected company
- **WHEN** no row, or a `BRANCH` row, is selected in the organization tree
- **THEN** **+ Chi nhánh** is disabled

#### Scenario: Add branch to selected company
- **WHEN** company `BEE-HPH` is selected and the user clicks **+ Chi nhánh**
- **THEN** a branch editor opens with parent `BEE-HPH`

#### Scenario: Unsaved organization
- **WHEN** the user is creating a new organization that has not been saved
- **THEN** the **Công ty & chi nhánh** tree, **+ Công ty** and **+ Chi nhánh** are disabled

### Requirement: Company editor
The `COMPANY` editor SHALL contain a **Chi nhánh** list of its branches and SHALL offer only **+ Chi nhánh**, which opens a branch editor with parent fixed to this company. It SHALL NOT offer creating a company. While the company has no `id`, the list and **+ Chi nhánh** SHALL be disabled with the hint "Lưu công ty trước".

#### Scenario: Only branches from a company
- **WHEN** the user opens the editor of company `BEE-HPH`
- **THEN** the only create action is **+ Chi nhánh**

#### Scenario: Unsaved company
- **WHEN** the user is creating a new company that has not been saved
- **THEN** **+ Chi nhánh** is disabled until the company is saved

### Requirement: Branch editor
The `BRANCH` editor SHALL only allow updating the branch's own information (common form). It SHALL have no child list and no create action; its parent company SHALL be shown read-only.

#### Scenario: Branch is a leaf
- **WHEN** the user opens the editor of branch `BEE-HPH-HN`
- **THEN** there is no child list and no create action, and the parent `BEE-HPH` cannot be changed
