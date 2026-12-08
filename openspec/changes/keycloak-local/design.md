## Context

Phân tích đầy đủ: `designs/of1-tms/keycloak-local.md` (§1 hiện trạng config, §2 hợp đồng token, §6 kết quả verify).

## Decisions

- **Gộp vào repo `of1-tms-platform/of1-keycloak`** (dev chốt 2026-12-04): 1 Keycloak native port 8180 phục vụ `BeeCorp` + `of1-tms` + `of1-wms`; bỏ docker-compose riêng (trùng port). EN: single local Keycloak for all realms.
- **Nâng 26.0.0 → 26.6.4** (`setup.sh`): cần organization groups + standard token exchange.
- **Realm JSON + `--import-realm`**; user profile khai `account_id`, `access_type` (KC 26 drop attribute chưa khai).
- **Mapper `oidc-organization-group-membership-mapper` + org group thêm qua admin REST** (`bootstrap-org-groups.sh`, idempotent) vì scope `organization` được tạo tự động lúc import, không khai trong JSON.
- **`user-management` ở realm BeeCorp** (override `auth-realm`).
- **Override bằng `-D`** trong env.sh local; `keycloak.server-url` kéo theo issuer, token-uri, web authority.

## Risks / Trade-offs

- BE local vẫn dùng DB dev → `LOGIN`/`ACCOUNT_ID`/company code phải là giá trị thật (đang placeholder `0` / `bee`).
- Bootstrap phải chạy lại sau mỗi lần xoá `data/h2`.
