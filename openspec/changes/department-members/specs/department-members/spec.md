## ADDED Requirements

### Requirement: Department form lists its members
The editor of a saved department SHALL show a "Thành viên" tab listing the ACTIVE company users placed in that department node.

#### Scenario: Members of TRUCKING
- **WHEN** an admin opens department TRUCKING and selects Thành viên
- **THEN** the users whose department is TRUCKING are listed, and users of other departments are not

### Requirement: Add users from the department form
A user with write access on `core.member` SHALL be able to move internal company users into the department and to add accounts that are not yet in the company directly into the department.

#### Scenario: Move a company user
- **WHEN** the admin picks a company user of another department and confirms
- **THEN** that user's department becomes this department

#### Scenario: Add a new account
- **WHEN** the admin picks an account that is not a company user
- **THEN** it is added to the company with this department

#### Scenario: No member write
- **WHEN** the user cannot write `core.member`
- **THEN** the members are listed without add buttons
