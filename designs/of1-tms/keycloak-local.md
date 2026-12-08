# Keycloak local cho of1-platform + of1-tms

> TODO: `brainstorms/of1-tms/mchien.md` — `[overview] Keycloak — Phân tích config keycloak of1-platform + of1-tms, dựng keycloak local`
> Code: repo `of1-tms-platform/of1-keycloak` nhánh `ai/keycloak-beecorp-realm` (commit `e1dc6d1`) · OpenSpec: `../../openspec/changes/keycloak-local/`
> Ngày: 2026-12-04 · Scope: research + Keycloak local (26.6.4). **Không sửa** of1-core / of1-platform / of1-tms / infras.

## 1. Hiện trạng / Current state

Cả 2 backend **không có config Keycloak riêng** — dùng chung `of1-core/release/src/app/server/addons/core/config/addon-core-config.yaml`
(nạp cùng mọi addon); mỗi app chỉ khai báo `datatp.security.service-client.id` + override `issuer-uri`.
EN: neither backend owns its Keycloak config; both inherit the core addon config and only set their service client id + issuer override.

| Key | Giá trị (default / profile dev) | Ai dùng / Used by |
|---|---|---|
| `keycloak.server` / `server-url` | `auth.bee-dev.datatp.net` → `https://…`; beta `auth.of1-beta.datatp.net`; prod `auth.beelogistics.cloud` | mọi key bên dưới derive từ đây |
| `keycloak.realm` | `BeeCorp` | issuer, token-uri, admin client |
| `keycloak.client-id/secret` | `spring-client` | `KeyCloakModuleConfig.keycloakAdminClient` (client_credentials, admin REST BeeCorp), `KeycloakUserLogic`, `BeeCorpKeycloakService` (password reset) |
| `keycloak.user-management.*` | `user-management`, `auth-realm: master` | `KeycloakUserManagementService` (tạo/sửa user BeeCorp, login ở realm master) |
| `keycloak.token-uri`, `user-info-uri` | `${server-url}/realms/${realm}/protocol/openid-connect/…` | `ServiceTokenProvider`, `KeycloakUserLogic` |
| `spring.security.oauth2.client.registration.keycloak` | client `of1-platform`, client_credentials | Spring OAuth2 client |
| `spring.security.oauth2.resourceserver.jwt.issuer-uri` | core: `${server-url}/realms/${realm}`; platform: `${OF1_PLATFORM_ISSUER_URI:…}`; tms: `${OF1_TMS_ISSUER_URI:…}` | validate chữ ký + `iss` của JWT |
| `datatp.security.service-client.id` | platform `svc-platform`, tms `svc-tms` | **aud check** + S2S |
| `datatp.security.service-client.secret` | env `OF1_SERVICE_CLIENT_SECRET` | `ServiceTokenProvider` |
| `datatp.security.web-auth.*` | authority = `${server-url}/realms/${realm}`, client `of1-web`, scope `openid organization:*` | `WebuiController` `/app/config.js` → FE `keycloak-js` (`AuthRoute.tsx`) |
| `server.max-http-request-header-size` | 32KB | token nhiều organization > 8KB |

Local hiện tại: `working/release-tms/server-env/env.sh` profile `dev` + `OF1_SERVICE_CLIENT_SECRET` thật của dev;
`release-platform` profile `local` → cả 2 đều login qua **auth.bee-dev.datatp.net**.
EN: today both local backends authenticate against the shared dev Keycloak.

### Hạ tầng sẵn có / Existing infra (`infras/`)
- `docker/of1-keycloak/`: image `mirror/keycloak:26.6.4` + theme `beecorp-theme` + provider `of1-idp-unique-email`, `of1-reset-link`, trusted-device. `docker-compose.test.yml` chạy local **nhưng cần dump DB** từ repo `keycloak-demo` (không có trên máy này) + Harbor.
- `charts/of1-keycloak/`: realm-import Job (keycloak-config-cli) đang `enabled: false`, chưa có realm-as-code.
- ⇒ Chưa có cách dựng Keycloak local **không cần dump/Harbor**. EN: no dump-free local setup exists.

## 2. Hợp đồng token backend yêu cầu / Token contract the backends need

Đọc từ code (`of1-core`):

1. **`iss`** = `issuer-uri` (Spring resource server). → Keycloak phải có hostname cố định, browser và backend thấy cùng URL.
2. **`aud` ⊇ service-client.id** (`CustomJwtAuthenticationConverter.checkAudience`) — thiếu → 401 `The token audience does not include this application`.
   ⇒ token FE (`of1-web`) phải có aud `svc-platform` **và** `svc-tms` (FE gọi thẳng cả 2 BE).
3. **Claims user** (`TokenIdentity.apply`): `preferred_username` → loginId, `account_id` → accountId, `name`, `access_type` (enum `Employee|EmployeeApp|Partner|PartnerApp|Temporary|None`).
   ⇒ user attribute + protocol mapper; `preferred_username` phải trùng `login_id` trong **datatpdb** (BE local vẫn dùng DB dev).
4. **`organization` claim** (`TokenClaims.companyCodes`): `{ <org>: { groups: ["/<companyCode>"] } }` — group top-level của organization = company code (lowercase). Không có → `allowsCompany` false cho call có `DATATP-COMPANY`.
   ⇒ Keycloak **≥ 26.6** (organization groups — `KeycloakOrganizationGroupsResource`), scope `organization:*`.
5. **S2S** (`ServiceTokenProvider`): client `svc-*` confidential, `client_credentials` (cron/Kafka) + **standard token exchange** (`urn:ietf:params:oauth:grant-type:token-exchange`, scope `openid organization:*`) khi có user token. Token `svc-*` được trust (`OF1_SERVICE` → `/rpc/internal/**`) chỉ khi `azp` bắt đầu `svc-` và `aud` chứa client của callee.
   ⇒ `svc-tms` cần audience `svc-platform` (TMS → platform RPC) và ngược lại; `of1-web` token phải chứa `svc-*` trong aud để exchange được.
6. **Admin**: `spring-client` + `user-management` service account cần `realm-management` roles (`manage-users`, `view-users`, `query-users`, `query-groups`, `manage-realm`, `view-realm`) — `KeycloakOrganizationSyncLogic` / `KeycloakCompanyGroupLogic` (platform-federation) đọc/ghi organization + group.

## 3. Thiết kế / Design

**Quyết định (dev, 2026-12-04)**: gộp vào repo Keycloak local có sẵn `of1-tms-platform/of1-keycloak` (bản cài native, H2,
`kc-start.sh` port 8180, đã chứa realm `of1-tms` + `of1-wms`), **nâng 26.0.0 → 26.6.4**, thêm user `andrew.vnhph.of1`.
Bỏ bản docker-compose ban đầu (trùng port 8180).
EN: dev decided to merge into the existing native `of1-keycloak` repo, upgrade to 26.6.4, and seed `andrew.vnhph.of1`.

```
of1-keycloak/
  data/import/realm-BeeCorp.json     realm-as-code: organizationsEnabled, 6 client, mapper, user profile, 2 user, org "bee"
  scripts/bootstrap-org-groups.sh    admin REST: mapper organization groups + user/org member + org group = COMPANY_CODE + account_id; in claim
  scripts/keycloak-local.env.sh      -D override cho release-{platform,tms}/server-env/env.sh (KC_APP=platform|tms)
  tests/test_realm_beecorp.py        17 test tĩnh
  setup.sh                           KC_VERSION=26.6.4
  kc-start.sh                        KC_BOOTSTRAP_ADMIN_* + chờ realm BeeCorp
```

| Client | Loại | Điểm chính |
|---|---|---|
| `of1-web` | public, PKCE S256 | redirect/webOrigins `localhost:3000/3006/7080/7086`; aud mapper `svc-platform`,`svc-tms`; mapper `account_id`,`access_type`; optional scope `organization` |
| `svc-platform`, `svc-tms` | confidential, service account | `standard.token.exchange.enabled=true`; aud = chính nó + app kia; optional scope `organization` |
| `spring-client`, `user-management` | confidential, service account | realm-management roles; `user-management` local nằm ở **BeeCorp** (override `auth-realm`) |
| `of1-platform` | confidential, service account | `spring.security.oauth2.client.registration.keycloak` |

User: `andrew.vnhph.of1` (email `andrew.vnhph.of1@of1.local`, `account_id=2087` — dev cung cấp 2026-12-04), `dev.local` (`account_id=0` placeholder) — mật khẩu `Dev@123456`.

## 4. Cách chạy / How to run

```bash
cd /c/OF1/forgejo/of1-tms-platform/of1-keycloak
./setup.sh                    # lần đầu / máy còn 26.0.0 (bin/, lib/ gitignore)
./kc-start.sh -d
LOGIN=andrew.vnhph.of1 COMPANY_CODE=<code> ACCOUNT_ID=<id datatpdb> bash scripts/bootstrap-org-groups.sh   # sau mỗi lần import mới
# cuối working/release-platform/server-env/env.sh:
KC_APP=platform source /c/OF1/forgejo/of1-tms-platform/of1-keycloak/scripts/keycloak-local.env.sh
# cuối working/release-tms/server-env/env.sh:
KC_APP=tms      source /c/OF1/forgejo/of1-tms-platform/of1-keycloak/scripts/keycloak-local.env.sh
# FE dev 3000: of1-platform/webui/host/public/app/config.js (gitignore, copy từ config-sample.js) sửa:
#   auth: { authority: 'http://localhost:8180/realms/BeeCorp', clientId: 'of1-web', scope: 'openid organization:*' }
# FE tms (of1-tms/webui/tms) là remote trong host platform → không có config auth riêng.
```

Không sửa code platform/core/tms: mọi thứ là `-D` trong `env.sh` + `config.js` local, cả hai đều không commit.
EN: no platform/core/tms code change — only `-D` overrides in `env.sh` and the local `config.js`, neither committed.

Re-import realm: dừng KC → xoá `data/h2` → start (`--import-realm` bỏ qua realm đã có).

## 5. Giả định / Assumptions

- **A1** BE local vẫn dùng DB dev ⇒ `LOGIN` = login_id thật, `ACCOUNT_ID` = id thật trong datatpdb. AI không truy vấn được DB
  dev (bị chặn quyền) ⇒ dev cung cấp `account_id=2087` cho `andrew.vnhph.of1` (commit `4bca9c4`); user khác set qua `ACCOUNT_ID=` khi bootstrap.
- **A2** Company code `bee` là placeholder; phải là code công ty thật (lowercase) mà FE gửi trong header `DATATP-COMPANY`.
- **A3** `user-management` local ở realm BeeCorp (override `keycloak.user-management.auth-realm`).
- **A4** Bản native upstream 26.6.4: không theme beecorp / provider of1-* (chỉ ảnh hưởng UI login, first-broker IdP, reset-link API).

## 6. Kết quả verify trên 26.6.4 / Verified on 26.6.4 (H2 sạch)

| Hạng mục | Kết quả |
|---|---|
| Import 3 realm `BeeCorp`, `of1-tms`, `of1-wms` | ✅ |
| Client scope `organization` tự tạo khi `organizationsEnabled` | ✅ (Q1 resolved) |
| Claim `organization` | ❌ mặc định chỉ `["bee"]` → ✅ sau khi thêm mapper `oidc-organization-group-membership-mapper` (mới ở 26.6) vào scope: `{"bee":{"groups":["/bee"]}}` (Q2 resolved — script làm idempotent) |
| Token `of1-web`: `iss`, `aud` [svc-platform, svc-tms], `account_id`, `access_type` | ✅ |
| Token exchange `svc-tms` (scope `openid organization:*`) | ✅ azp=svc-tms, giữ user + organization (Q3 resolved) |
| client_credentials `svc-tms` | ✅ `preferred_username=service-account-svc-tms`, aud đúng |
| `spring-client` admin API users / organizations | ✅ 200 / 200 |
| Bootstrap chạy 2 lần | ✅ idempotent (409 lần 2) |

Bẫy gặp khi verify / Pitfalls found:
- KC 26 declarative user profile **drop attribute chưa khai báo** → realm có component `UserProfileProvider` khai `account_id`, `access_type`.
- User profile bắt buộc `email` → thiếu thì password grant báo `Account is not fully set up`.
- Windows: dừng `kc.sh` không dừng JVM con (Quarkus) → `kc-kill.sh` (`pgrep kc.sh` + `lsof`) có thể để lại process giữ port 8180; kiểm tra bằng `netstat -ano | grep 8180`.

Chưa verify / Not yet verified: chạy BE 7080/7086 + FE 3000 thật với Keycloak này (cần `ACCOUNT_ID` + company code thật).
Không có thay đổi cần làm ở repo read-only (of1-core/platform/webui). EN: no read-only repo changes required.
