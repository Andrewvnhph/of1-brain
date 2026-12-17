## 1. Registry
- [x] 1.1 RED: registry test — settings = geo, unit; admin = company, company-users, accounts, roles, overrides; me = my-access; admin right after settings
- [x] 1.2 Init: settings / admin / me groups; registerSecurity split (SECURITY_ADMIN_CHILDREN, MY_ACCESS_CHILD); revert v1 grouped tiles
## 2. Host
- [x] 2.1 `ALL_APPS` tile Quản trị; avatar menu "Quyền của tôi" → `/me/my-access`
## 3. Verify
- [x] 3.1 vitest tms 238 / ui 473; tsc baseline (tms 30, ui 28, host 37); guide paths
## 4. Phòng ban chỉ xem trong form công ty
- [x] 4.1 RED: companyDepartmentSummary.test — search by companyId, lines, button only for working company, page switches tab + closes popup
- [x] 4.2 CompanyDepartmentSummary + companyPageNav; CompanyEditor shows it for saved companies; CompanyPage controlled tab
- [x] 4.3 vitest tms 242; tsc tms 30 (baseline)
