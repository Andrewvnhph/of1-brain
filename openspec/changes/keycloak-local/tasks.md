## 1. Analysis
- [x] 1.1 Đọc config keycloak core/platform/tms + code security of1-core (aud, claims, organization, token exchange)
- [x] 1.2 Đọc infras/docker/of1-keycloak + charts/of1-keycloak + of1-tms-platform/of1-keycloak

## 2. Local stack (TDD) — repo of1-keycloak, nhánh ai/keycloak-beecorp-realm
- [x] 2.1 `tests/test_realm_beecorp.py` (red → green, 17 test)
- [x] 2.2 `data/import/realm-BeeCorp.json` (+ user profile, user andrew.vnhph.of1)
- [x] 2.3 `setup.sh` 26.6.4 + `kc-start.sh`
- [x] 2.4 `scripts/keycloak-local.env.sh`
- [x] 2.5 `scripts/bootstrap-org-groups.sh` (+ organization group mapper)

## 3. Runtime verification
- [x] 3.1 Keycloak 26.6.4 start, import 3 realm (H2 sạch)
- [x] 3.2 bootstrap → token có aud svc-platform/svc-tms + account_id + organization {bee:{groups:[/bee]}}
- [x] 3.3 token exchange svc-tms + client_credentials + admin API spring-client
- [ ] 3.4 Chạy BE 7080/7086 + FE 3000 thật (cần ACCOUNT_ID + company code thật — dev)
