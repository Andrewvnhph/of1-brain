## Why
Admins use two screens (Tài khoản, User công ty) to get one working user. Odoo / Business Central use one Users screen. Dev 2026-12-16.
## What Changes
- One "Người dùng" screen (Quản trị) for the working company's users with account columns; "Thêm người dùng" picks an existing account or
  creates one (needs `core.account` Edit) and places it in a department in one flow; platform admin filter "Tất cả tài khoản".
- Company admins edit name / email only of accounts in their company; platform admin any account. Menu "Tài khoản" removed.
## Capabilities
### New Capabilities
- `user-account-merge`: one users screen, two permissions (`core.member`, `core.account`).
## Impact
webui Quản trị menu, CompanyUserPage, account pages; core account / company-user services (create-and-add, edit scope).
