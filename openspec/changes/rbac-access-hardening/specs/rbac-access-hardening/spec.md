## ADDED Requirements

### Requirement: Grid favorites belong to their owner
Saving an existing grid favorite, deleting one and marking one as last used SHALL act only on a favorite created by the calling account. For a favorite of another account the call SHALL fail with `NOT_FOUND` (marking last used SHALL do nothing) and the favorite SHALL stay unchanged.

#### Scenario: Delete another user's favorite
- **WHEN** account A calls delete on a favorite created by account B
- **THEN** the call fails with `NOT_FOUND` and B's favorite is unchanged

#### Scenario: Own favorite
- **WHEN** account A saves a favorite it created
- **THEN** the change is stored

### Requirement: Company access limited to the working company tree
Reading, searching, loading the tree of, saving, moving and changing the status of companies SHALL be limited to the working company and its descendants; a target outside fails with `PERMISSION_DENIED`, and searches return only companies inside. Creating a company without parent and moving a company to the root SHALL be allowed only to the platform admin. The platform admin is not limited.

#### Scenario: Other tenant
- **WHEN** an account working at company X with write on `core.company` changes the status of company Y of another tenant
- **THEN** the call fails with `PERMISSION_DENIED` and Y is unchanged

#### Scenario: Search
- **WHEN** the same account searches companies
- **THEN** only X and its descendants are returned

#### Scenario: Move under a foreign parent
- **WHEN** the account moves a child of X under company Y
- **THEN** the call fails with `PERMISSION_DENIED`

#### Scenario: Platform admin
- **WHEN** a platform admin changes the status of company Y
- **THEN** the change is stored

### Requirement: Account picker for company users
The add-company-user picker SHALL call a method of the company-user app that needs write on `core.member` (not `core.account`). It SHALL return nothing until the search text has at least 2 characters, at most 50 accounts, only id, username, full name, email, category and creation time, and SHALL exclude accounts already ACTIVE members of the working company.

#### Scenario: Member admin without account app
- **WHEN** an account with write on `core.member` and no access to `core.account` searches "ngu" in the picker
- **THEN** matching accounts that are not yet members are listed

#### Scenario: Too short
- **WHEN** the search text is one character
- **THEN** no account is returned

### Requirement: Access computed with one placement lookup
Computing an account's effective access at a company SHALL read the account's membership and category once per computation, with results unchanged.

#### Scenario: Same result
- **WHEN** access is computed for placed, unplaced, external and non-member accounts
- **THEN** the results equal those before the change
