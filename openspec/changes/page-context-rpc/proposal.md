## Why
Three styles for one backend call (local `rpc` helper, hand-written `withFail` + `notificationShow`, manual success toasts) make
screens inconsistent and hard to maintain; failure side-effects cannot be added without re-writing the toast.

## What Changes
- `HttpBackendCall.withNotify(label, { success?, fail? })`: "`label` thất bại" + backend message on failure, opt-in "`label` thành công".
- With `withNotify`, `withFail` callbacks run in addition to the notification.
- Security, Company and Unit screens migrated; `securityApi.rpc` removed; rule frontend §5.

## Impact
- webui `ui` (HttpBackendCall) and `tms` (settings screens + tests). No backend change.
