## ADDED Requirements

### Requirement: Caller context injected by type
The RPC dispatcher SHALL pass the current `ClientContext` to a parameter of type `ClientContext` and the caller's working company as `ICompany` to a parameter of type `ICompany`, never reading them from the request body. When an `ICompany` parameter is declared and no working company is resolved, the call SHALL fail with `COMPANY_REQUIRED`, except for a platform admin, who receives `null`.

#### Scenario: Company injected
- **WHEN** an internal user working at company BEETRAN-DAD calls a method `(ClientContext client, ICompany company, Long id)`
- **THEN** `company.getId()` is BEETRAN-DAD's id and `client.getAccountId()` is the caller's account

#### Scenario: Body cannot override the company
- **WHEN** the request body contains `company: { id: 99 }`
- **THEN** the method still receives the working company

#### Scenario: No working company
- **WHEN** a non platform admin without working company calls a method declaring `ICompany`
- **THEN** the call fails with `COMPANY_REQUIRED`

### Requirement: Company context carries the caller's department
`ICompany` SHALL expose id, parent id, code, label, parent path, and the caller's department id and department path at that company (null when the caller has no department there), loaded per request (not cached, so a department change or company move is visible at once).

#### Scenario: User placed in a team
- **WHEN** the caller belongs to team TO_1 (under TRUCKING) at BEETRAN-DAD
- **THEN** `getDepartmentId()` is TO_1's id and `getDepartmentPath()` is TO_1's parent path

### Requirement: Service signature convention checked at startup
Every `@RpcMethod` SHALL declare `ClientContext` as its first parameter and, when it declares `ICompany`, as its second. The application SHALL refuse to start otherwise.

#### Scenario: Wrong order
- **WHEN** a method is declared `(Long id, ClientContext client)`
- **THEN** startup fails naming the method

### Requirement: Selects through GroovySql
SQL SELECT statements in services and the security infrastructure SHALL be Groovy SQL scripts executed through `SqlQueryManager.queryForListCamel(<PATH>_SQL, SqlQueryParams.toParams())` (a path constant, parameters built with `SqlQueryParams`); inline `jdbc.query*` SELECTs SHALL NOT remain in `module/core/src/main/java/com/of1/tms/core/security`, and no main code outside `SqlQueryManager` SHALL call `SqlQueryManager.query` or `queryForList`.

#### Scenario: One call pattern
- **WHEN** main code under module/core and module/tms is searched for `.query(` / `.queryForList(` on `SqlQueryManager`
- **THEN** only `queryForListCamel` calls with a `*_SQL` constant are found

#### Scenario: No inline select left
- **WHEN** the security package is searched for `jdbc.query` / `jdbc.queryFor`
- **THEN** no match is found
