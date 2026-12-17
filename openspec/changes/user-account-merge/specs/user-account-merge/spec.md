## ADDED Requirements

### Requirement: One users screen
The admin menu SHALL offer one "Người dùng" screen listing the working company's users with their account data; adding a user SHALL pick
an existing account or create a new one and place it in a department in one flow.

#### Scenario: New person
- **WHEN** an admin with `core.member` Edit and `core.account` Edit adds an unknown username with a department
- **THEN** the account is created, becomes a member of the working company in that department, and is listed

### Requirement: Account identity needs its own right
Creating an account or editing its name / email SHALL require `core.account` Edit; a company admin SHALL edit only accounts that are
members of the working company; a platform admin SHALL edit any account.

#### Scenario: Member admin only
- **WHEN** an admin with only `core.member` Edit adds an unknown username
- **THEN** the account is not created and the admin is told the right is missing; existing accounts can still be added
