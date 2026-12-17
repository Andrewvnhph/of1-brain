## Context
Full design: `designs/of1-tmsv2/page-context-backend.md`. Target `/c/OF1/of1-tms-platform/of1-tms/webui` (`ui`, `tms`).

## Goals / Non-Goals
**Goals:** one shared promise call on `PageContext`; list loader handles errors; typed registry factory; remove the Unit wrapper.
**Non-Goals:** changing `HttpBackendCall`; migrating every callback caller (`EntityEditor`, demos); VGrid internals.

## Decisions
1. `callBackend` is a plain function in `app/backend` so `DbEntityListPlugin` can honour `backend.backend` (explicit server) without a second `PageContext`.
2. `PageContext.call` keeps the `IGridBackend` signature, so `pageContext` is passed wherever an `IGridBackend` is expected (VGrid favorites, Unit plugins).
3. `BackendError extends Error` with `code` + `response` — screens can branch on `PERMISSION_DENIED` (rbac).
4. `withFail` is always attached, so `HttpBackendCall` does not toast; the caller decides (list loader shows a notification).

## Risks / Trade-offs
- [`ai/company-hierarchy` still imports `unitBackend`] → two-line fix at merge, recorded in `company.md`.
- [`IGridBackend` type import from `app/` into `wbootstrap/grid`] → `import type`, no runtime cycle.

## Assumptions
- A1 default load error text `Load <entityLabel ?? 'data'> failed`.
- A2 `BBRefUnitProps.appContext` kept optional for legacy API compatibility.
