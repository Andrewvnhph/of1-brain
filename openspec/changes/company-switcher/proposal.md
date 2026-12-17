# Proposal: company-switcher

## Why
RBAC computes access per working company, but the UI never sends `X-Company-Id`, so users with several companies / branches cannot switch, and screens have no shared account / company info.

## What changes
- Backend `AccessService.getSession` (account, working company, allowed companies, access) and `setMyDefaultCompany`; platform admins may pick any ACTIVE company.
- Frontend `SessionStore` + `SessionContext`; every RPC carries `X-Company-Id` of the selected company; TopBar company switcher; account info in the avatar menu.

## Impact
- Depends on `rbac` (core_company_user, CompanyResolver). Design: `designs/of1-tmsv2/company-switcher.md`.
