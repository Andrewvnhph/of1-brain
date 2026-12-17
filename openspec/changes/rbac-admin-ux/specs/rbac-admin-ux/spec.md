## ADDED Requirements

### Requirement: Role screen shows company roles
The Role screen SHALL open on the company tab listing CUSTOM roles of the working company that belong to no department. The system tab SHALL be shown only to a platform admin. The screen SHALL NOT have a department tab.

#### Scenario: Company admin
- **WHEN** a non platform admin opens Cài đặt › Role
- **THEN** only the company role list is shown, with "+ Role" and "Sao chép role hệ thống", and no tab bar

#### Scenario: Platform admin
- **WHEN** a platform admin opens Cài đặt › Role
- **THEN** tabs Công ty and Hệ thống are shown, and no Phòng ban tab

### Requirement: Department roles managed on the department
The department editor's Role tab SHALL list every role of the department (company roles and the department's own roles, with their kind) and SHALL let a user with `core.company` WRITE add company roles by selecting several in a select list and remove a role. With `core.role` WRITE it SHALL also let the user create a department role (assigned to the department on save), edit a department role, and customise a company role.

#### Scenario: Pick several company roles
- **WHEN** the admin selects roles DISPATCHER and VIEWER in "+ Chọn role công ty"
- **THEN** `addRole` is called once per role and one summary notification is shown

#### Scenario: New department role is assigned
- **WHEN** the admin saves a role created from "+ Role riêng của phòng"
- **THEN** the role belongs to the department and is added to its role list

#### Scenario: Customise a company role
- **WHEN** the admin clicks "Tuỳ chỉnh" on company role DISPATCHER of department D
- **THEN** one transaction (`DepartmentService.customiseRole`, needs `core.company` and `core.role` WRITE) copies DISPATCHER as a role of D (source kept), adds the copy to D and removes DISPATCHER from D, and the copy's editor opens

#### Scenario: Customise again
- **WHEN** "Tuỳ chỉnh" is pressed again for the same role and department
- **THEN** the existing copy is reused (no duplicate code error)

#### Scenario: Inactive or built-in role
- **WHEN** the company role is INACTIVE or built-in
- **THEN** "Tuỳ chỉnh" is not offered and the backend rejects it

### Requirement: Department access lists its source roles
`DepartmentService.departmentAccessDetail(departmentId)` SHALL return, per app, the merged access of the department's ACTIVE roles and the codes of the roles granting that app, readable with `core.company` VIEW within the actor's company scope.

#### Scenario: Two roles grant one app
- **WHEN** department D has ACTIVE roles A (view `fleet.vehicle` OWN) and B (view `fleet.vehicle` COMPANY)
- **THEN** the row for `fleet.vehicle` has view COMPANY and roles [A, B]

#### Scenario: Inactive role ignored
- **WHEN** role B of department D is INACTIVE
- **THEN** B is in no row of `departmentAccessDetail(D)`

### Requirement: Personal roles and overrides are advanced
For an internal company user, the user panel SHALL group personal roles and access overrides in a collapsible "Nâng cao" section, collapsed unless the user already has a personal role or an active override. For an external user personal roles SHALL stay visible. The section SHALL list the user's active overrides at the company and open the override editor with the user preset.

#### Scenario: Internal user without exceptions
- **WHEN** the panel of an internal user with no personal role and no active override opens
- **THEN** the "Nâng cao" section is collapsed

#### Scenario: Grant an override from the user
- **WHEN** the admin clicks "Cấp quyền ngoại lệ" in the panel of user U
- **THEN** the override editor opens with U selected and the user choice locked
