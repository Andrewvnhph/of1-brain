## ADDED Requirements

### Requirement: Column levels shown with access
Every screen that shows a user's or a department's access SHALL show, for each column group of a secured entity, the effective level and
its source (granting role, or the group default).

#### Scenario: My access
- **WHEN** a user with `tms_fleet_transporter#pii` granted MASKED by role ĐIỀU_VẬN opens "Quyền của tôi"
- **THEN** a "Bảo mật cột" row shows Tài xế · Thông tin cá nhân · identificationNo, phoneNumber · Che · ĐIỀU_VẬN

#### Scenario: Role list
- **WHEN** a role grants WRITE on `tms_fleet_transporter#pii`
- **THEN** the Role list shows a column-security summary containing "Tài xế · Thông tin cá nhân: Sửa"
