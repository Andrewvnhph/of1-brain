# Tasks: company-switcher

## 1. Backend (TDD)
- [x] 1.1 RED AccessServiceIT getSession / setMyDefaultCompany; CompanyResolverTest platform admin header
- [x] 1.2 GREEN AccessService + UserSession; CompanyResolver(platformAdmin); ClientContextFilter

## 2. Frontend (TDD)
- [x] 2.1 RED SessionStore, RestClient header, CompanySwitcher
- [x] 2.2 GREEN ui app/session + RestClient/BackendConfig getHeaders; host AppShell + TopBar
- [x] 2.3 vitest, tsc, host build

## 3. Review
- [x] 3.1 /code-review, fix important; docs; commit (no push)

Review 2026-12-10: 6 important findings fixed in the follow-up commit (restore before mount, 403-only forget, load sequencing, failed switch, stale selection recovery, member-only default star).
