## Why

of1-platform và of1-tms chạy local đều login qua Keycloak dev dùng chung (`auth.bee-dev.datatp.net`); không có cách dựng Keycloak local mà không cần dump DB `keycloak-demo` + Harbor. Dev cần môi trường độc lập để debug auth (aud, organization claim, token exchange).
EN: both apps authenticate against the shared dev Keycloak locally; there is no dump-free local setup.

## What Changes

- Realm-as-code `BeeCorp` (organizations bật, client `of1-web`, `svc-platform`, `svc-tms`, `spring-client`, `user-management`, `of1-platform`, mapper aud/account_id/access_type).
- Gộp vào repo `of1-tms-platform/of1-keycloak` (native, port 8180), nâng Keycloak 26.0.0 → 26.6.4, seed user `andrew.vnhph.of1`.
- Script bootstrap organization group (= company code) + user có thật trong datatpdb.
- Env snippet `-D` override cho `working/release-{platform,tms}/server-env/env.sh`.
- Không sửa of1-core/platform/tms/infras. EN: no product repo change.

## Capabilities

### New Capabilities
- `keycloak-local`: Keycloak local đáp ứng hợp đồng token của of1-core.

### Modified Capabilities
(none)

## Impact

- Repo `of1-keycloak` (nhánh `ai/keycloak-beecorp-realm`) + design doc. Dev opt-in bằng 1 dòng `source` trong env.sh local. Realm `of1-tms`/`of1-wms` chạy trên 26.6.4 (đã verify import OK).
