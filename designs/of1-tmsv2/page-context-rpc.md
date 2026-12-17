# Backend call notifications — `HttpBackendCall.withNotify` (of1-tmsv2)

> Brainstorm: `brainstorms/of1-tmsv2/sql-query-params.md` · openspec: `openspec/changes/page-context-rpc/`
> Branch: `ai/page-context-rpc` (from `ai/rbac`), worktree `C:/OF1/.worktrees/of1-tms/page-context-rpc`

## Problem / Vấn đề
- RBAC screens used a local `rpc(pc, service, method, params, failTitle, onOk)` helper (6 positional args, ~26 calls);
  Company / Unit wrote `withFail(resp => notificationShow('danger', '… thất bại', backendFailMessage(resp)))` by hand (7 calls);
  success toasts were hand-written per screen. Three styles for one job; failure work (rollback, reload) could not be
  added without re-writing the toast.
- VN: 3 cách gọi cho cùng một việc; muốn làm thêm việc khi lỗi thì phải tự viết lại toast.

## Decisions (dev 2026-12-11)
| # | Decision |
|---|---|
| D1 | One call style: the existing builder `pageContext.createHttpBackendCall(...)`. No `pageContext.rpc` / `callHttpBackend` (rejected: a second way to do the same thing; `rpcHttpBackendCall` rejected as a name: redundant, noun-like, confusable with the builder). |
| D2 | New step `withNotify(label, { success?, fail? })`: one action label drives both messages — "`label` thất bại" + backend message (notification), "`label` thành công" (toast, opt-in). Wording in one place. |
| D3 | Success toast opt-in (`success: true`, writes only); reads stay silent. Not inferred from the method name. |
| D4 | With `withNotify`, `withFail` callbacks are extra work and do not suppress the failure notification; `fail: false` opts out. Without `withNotify` the legacy behaviour stays (`withFail` replaces the default toast) — `SessionStore`, Promise wrappers unchanged. |
| D5 | Unit screen labels moved to Vietnamese ("Tải đơn vị", "Đổi trạng thái", "Tải nhóm đơn vị") to fit the "thất bại / thành công" wording. |

## Research / Nghiên cứu
| System | How | Note |
|---|---|---|
| of1-tms (in-house) | `HttpBackendCall` builder: `withSuccessData`, `withFail`, `withEntityOpNotification` | kept; `withNotify` is the generic sibling of `withEntityOpNotification` |
| Odoo 17 OWL | `rpc` and `notification` are separate services; component notifies after the call | `unverified` (not re-checked this time) |
| Ant Design / React Query | `message.success/error` in `onSuccess`/`onError` callbacks per call | general pattern; `unverified` |

## Scope
- `webui/ui/src/app/backend/HttpBackendCall.ts` (+ `NotifyOptions` export), test `backend/__tests__/HttpBackendCall.test.ts`.
- tms: security pages (Company user, Department, Override, Role, Role editor, Effective access), `securityApi.rpc` deleted;
  Company (`CompanyEditor`, `CompanyTreeList`), Unit (`UnitList`, `UnitPage`); test fakes mirror the builder.
- Rule `rules/frontend.md` §5.

## Out of scope
- `withEntityOpNotification` (English "saved"/"deleted", used by `EntityEditor`) — could reuse `withNotify` wording later.
- Promise wrappers (`EntityEditor.save`, `AppGridBackend`, `BBRefEntityPlugin`) keep `withFail(reject)`.
