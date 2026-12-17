## ADDED Requirements

### Requirement: User session
`AccessService.getSession` SHALL return the caller's account (id, username, full name, email, category), working company, the companies they may work in (ACTIVE company-user rows of ACTIVE companies, with `isDefault`; every ACTIVE company for a platform admin), access status and apps.

#### Scenario: Two branches
- **WHEN** A is an ACTIVE user of `BEE-HPH` (default) and `BEE-HCM`, and of `BEE-OLD` whose company is INACTIVE
- **THEN** `companies` lists `BEE-HPH` (default) and `BEE-HCM` only

### Requirement: Own default company
`AccessService.setMyDefaultCompany(companyId)` SHALL make that ACTIVE membership the caller's only default; a company without such a membership SHALL fail with `MEMBER_NOT_FOUND`.

#### Scenario: Change default
- **WHEN** A sets `BEE-HCM` as default
- **THEN** A has exactly one default row, at `BEE-HCM`

### Requirement: Selected company on every request
The UI SHALL send `X-Company-Id` of the selected company on every RPC; with no selection it SHALL send none. A stored selection that the backend rejects SHALL be cleared and the call retried without it. A platform admin MAY select any ACTIVE company.

#### Scenario: Switch company
- **WHEN** the user picks `BEE-HCM` in the switcher
- **THEN** the session and access are reloaded with `X-Company-Id: <BEE-HCM id>`, the app returns to the home page and the choice is remembered for the next login

### Requirement: Tree and remembered choice
The switcher SHALL list companies parents first, indented by the ancestors present in the list. Without a default membership the working company SHALL be the first company in tree order. The resolved company SHALL be remembered per login and the last session cached, so a reload keeps the switched company.

#### Scenario: Reload after a switch
- **WHEN** the user switched to `BEE-HCM` and reloads the page
- **THEN** the switcher shows `BEE-HCM` immediately and every RPC carries its id
