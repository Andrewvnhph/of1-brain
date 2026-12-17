## ADDED Requirements

### Requirement: Admin group beside Settings
The home screen SHALL show a "Quản trị" tile right after "Cài đặt". Cài đặt SHALL contain the catalogs Địa lý and Đơn vị tính. Quản trị SHALL contain Công ty & Phòng ban, User công ty, Tài khoản, Role and Quyền ngoại lệ, each opened directly and each declaring its own RBAC app.

#### Scenario: Admin opens roles
- **WHEN** a company admin opens Quản trị › Role
- **THEN** the path is `/admin/roles` and the page app is `core.role`

#### Scenario: Regular user
- **WHEN** a user can view `core.location` but none of the admin apps
- **THEN** the home screen shows Cài đặt but not Quản trị

### Requirement: Own access from the avatar menu
"Quyền thực tế" SHALL be reachable by every signed-in user from the avatar menu item "Quyền của tôi" at `/me/my-access`, and SHALL NOT be a home tile.

#### Scenario: Open own access
- **WHEN** a user clicks avatar › Quyền của tôi
- **THEN** the effective access page opens at `/me/my-access`

### Requirement: Read-only departments in the company editor
The company editor of a saved company SHALL show a read-only block "Phòng ban (N)" listing that company's department tree (code, name, manager, member and role counts). Departments SHALL NOT be created or edited in the company form. A "Quản lý phòng ban" button SHALL be shown only when the opened company is the working company; it SHALL close the editor and open the Phòng ban tab.

#### Scenario: Subsidiary opened from the parent company
- **WHEN** an admin working in the parent company opens a subsidiary in the company editor
- **THEN** the subsidiary's departments are listed read-only and no "Quản lý phòng ban" button is shown

#### Scenario: Manage departments of the working company
- **WHEN** the admin clicks "Quản lý phòng ban" in the editor of the working company
- **THEN** the editor closes and the Phòng ban tab is shown
