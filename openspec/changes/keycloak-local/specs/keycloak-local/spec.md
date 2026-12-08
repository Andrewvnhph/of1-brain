## ADDED Requirements

### Requirement: Local realm satisfies the of1-core token contract
The local Keycloak realm `BeeCorp` SHALL issue tokens whose `iss` equals `http://localhost:8180/realms/BeeCorp` and whose access tokens from client `of1-web` contain `aud` ⊇ {`svc-platform`, `svc-tms`}, and claims `preferred_username`, `account_id`, `access_type`.

#### Scenario: Web token accepted by both backends
- **WHEN** a user logs in through `of1-web` with scope `openid organization:*`
- **THEN** of1-platform (service-client `svc-platform`) and of1-tms (`svc-tms`) accept the token without `audience does not include this application`

### Requirement: Organization claim carries company groups
The token SHALL contain `organization.<alias>.groups` with `/<companyCode>` for each company group the user belongs to.

#### Scenario: Company allowed
- **WHEN** the user is in organization group `<companyCode>` and calls with header `DATATP-COMPANY: <companyCode>`
- **THEN** `TokenClaims.allowsCompany` returns true

### Requirement: Service clients support S2S
Clients `svc-platform` and `svc-tms` SHALL be confidential with service accounts and standard token exchange enabled, and their tokens SHALL include their own id and the other backend's id in `aud`.

#### Scenario: TMS calls platform on behalf of a user
- **WHEN** of1-tms exchanges a user token via `ServiceTokenProvider`
- **THEN** the exchanged token has `azp=svc-tms`, `aud` contains `svc-platform`, and keeps the user's organization claim

### Requirement: Opt-in local switch
Backends SHALL switch to the local Keycloak only when `env/keycloak-local.env.sh` is sourced with `KC_APP=platform|tms`; secrets in that file SHALL match the realm JSON.

#### Scenario: Secret drift detected
- **WHEN** a client secret differs between realm JSON and env file
- **THEN** `tests/test_realm.py::test_secrets_match_env` fails
