## ADDED Requirements

### Requirement: Backend call notifications from one action label
`HttpBackendCall.withNotify(label, opts)` SHALL derive the failure and success messages from `label`.

#### Scenario: failure
- **WHEN** a call with `withNotify('Đặt mặc định')` fails with `errorMessage` "trùng mã"
- **THEN** one danger notification "Đặt mặc định thất bại" with detail "trùng mã" is shown and no generic error toast

#### Scenario: failure with extra work
- **WHEN** the call also has `withFail(cb)` and fails
- **THEN** `cb` receives the response AND the failure notification is still shown

#### Scenario: network error
- **WHEN** the request rejects
- **THEN** the same "`label` thất bại" notification is shown and `withFail` callbacks run

#### Scenario: success
- **WHEN** the call succeeds without `{ success: true }`
- **THEN** no toast is shown; with `{ success: true }` a success toast "`label` thành công" is shown

#### Scenario: opt-out
- **WHEN** `withNotify(label, { fail: false })` fails
- **THEN** only `withFail` callbacks run

#### Scenario: legacy
- **WHEN** a call has no `withNotify`
- **THEN** `withFail` replaces the default error toast, and without `withFail` the default `errorCode` toast is shown
