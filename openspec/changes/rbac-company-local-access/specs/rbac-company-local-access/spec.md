## ADDED Requirements

### Requirement: Personal roles apply only at their company
A personal role assigned to an account at a company SHALL give access only at that company, never at its subsidiaries or branches.

#### Scenario: Role at the parent company
- **WHEN** an account has a personal role at BEE and is also a placed user of the branch BEE-HPH
- **THEN** its access at BEE-HPH does not include that role

### Requirement: Access tables are readable
Access tables SHALL show a one-line message instead of an empty grid, statuses in Vietnamese, and the effective access sources by name with the per-source access in a tooltip.

#### Scenario: Empty personal roles
- **WHEN** a company user has no personal role
- **THEN** the panel shows "Chưa có role cá nhân." instead of a grid

#### Scenario: Status label
- **WHEN** a role is INACTIVE
- **THEN** its status column shows "Ngừng hoạt động"
