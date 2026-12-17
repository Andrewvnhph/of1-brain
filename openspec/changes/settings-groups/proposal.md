## Why
Cài đặt có 8 ô trộn danh mục, tổ chức và phân quyền. Dev 2026-12-14: tách phần quản trị thành group riêng đồng cấp Cài đặt. Chi tiết: `designs/of1-tmsv2/settings-groups.md`.
EN: split organization + access admin into its own home group beside Settings.

## What Changes
- Cài đặt chỉ còn danh mục (Địa lý, Đơn vị tính).
- Ô mới **Quản trị**: Công ty & Phòng ban, User công ty, Tài khoản, Role, Quyền ngoại lệ.
- Quyền thực tế → `/me/my-access`, mở từ menu avatar "Quyền của tôi".
- **BREAKING** (UI chưa phát hành): đường dẫn `/settings/<màn quản trị>` đổi sang `/admin/<màn>`.

## Capabilities
### New Capabilities
- `settings-groups`: bố cục Cài đặt / Quản trị / Quyền của tôi.
### Modified Capabilities
(none)

## Impact
webui `host` (apps, TopBar), `tms` (Init, registerSecurity). Backend không đổi.
