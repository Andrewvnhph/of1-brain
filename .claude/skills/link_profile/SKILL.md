---
name: link_profile
description: "Link a Claude Code config folder (e.g. C:\\Users\\<me>\\.claude-xxx, one per account) to the shared projects folder so every account shares the same auto-memory and session history (--resume). Use when the dev adds a new account / config folder, or asks to nối / link / chia sẻ bộ nhớ (memory) hoặc lịch sử session giữa các tài khoản Claude."
---

# link_profile — nối tài khoản Claude vào bộ nhớ chung / link an account to the shared memory

Explain everything bilingually (Vietnamese first, then English), as `brainstorms/CLAUDE.md` requires.

**Input**: tên thư mục cấu hình, vd `.claude-xxx` (nằm trong `%USERPROFILE%`). Thiếu thì hỏi dev.
EN: the config folder name, e.g. `.claude-xxx` under `%USERPROFILE%`; ask the dev if missing.

**Bối cảnh / Background**: mỗi tài khoản dùng `CLAUDE_CONFIG_DIR=%USERPROFILE%\.claude-<name>`.
Auto-memory và transcript nằm ở `<config>\projects\`. Thư mục chung là
`%USERPROFILE%\.claude-shared\projects`; mỗi `<config>\projects` là **junction** trỏ về đó
(đã làm 2026-12-16 cho `.claude`, `.claude-chien`, `.claude-lam`, `.claude-quan`).
EN: each account's `<config>\projects` is a junction to the shared folder.

## Steps

1. **Dry run** (không đổi gì / changes nothing):
   ```powershell
   powershell -NoProfile -File C:\OF1\of1-platform\of1-brain\.claude\skills\link_profile\link-profile.ps1 -Profile .claude-xxx
   ```
   Báo dev: đã là junction chưa, số file mới sẽ copy, các file CONFLICT.
   EN: report whether it is already linked, how many files will be copied, and any conflicts.
2. **Trước khi apply / Before applying**: nhắc dev tắt mọi session Claude đang chạy bằng tài khoản đó
   (session đang chạy có thể tạo lại thư mục `projects` hoặc giữ file khiến rename lỗi).
   Nếu chính session hiện tại chạy bằng tài khoản đó (`$env:CLAUDE_CONFIG_DIR`), **dừng** và bảo dev
   chạy lệnh ở bước 3 từ một terminal khác, không phải trong session này.
   EN: have the dev close that account's sessions; if this session runs under that account, stop and let the dev run step 3 from another terminal.
3. **Apply** (thêm `-Apply`), dev đã đồng ý ở bước 2 thì chạy luôn:
   ```powershell
   powershell -NoProfile -File C:\OF1\of1-platform\of1-brain\.claude\skills\link_profile\link-profile.ps1 -Profile .claude-xxx -Apply
   ```
4. **Verify**: `Get-Item $env:USERPROFILE\.claude-xxx\projects | Select LinkType, Target` → `Junction`,
   và thư mục memory của dự án hiện cùng các file như ở `.claude-shared\projects`.
5. Báo dev đường dẫn backup `projects.bak-<timestamp>` (xoá sau khi dùng ổn) và các file CONFLICT
   (bản trong thư mục chung được giữ; bản kia chỉ còn trong backup — xem tay nếu cần).

## Rules

- Script **không bao giờ ghi đè** file đã có trong thư mục chung; chỉ copy file còn thiếu.
  (Lần đầu, robocopy `/XO` từng đè transcript lớn bằng bản mới tạo nhỏ — đừng dùng lại cách đó.)
  EN: never overwrite a file already in the shared folder; only copy missing ones.
- Không xoá backup, không xoá thư mục cấu hình, không đụng `settings.json` / thông tin đăng nhập.
- Muốn bỏ liên kết / unlink: `cmd /c rmdir "<config>\projects"` — chỉ xoá junction, không xoá dữ liệu chung;
  rồi đổi tên backup về `projects` nếu cần.
  **KHÔNG** dùng `Remove-Item -Recurse` lên junction: trên Windows PowerShell 5.1 nó có thể xoá luôn nội dung
  thư mục chung. EN: never `Remove-Item -Recurse` a junction on PS 5.1 — it can delete the shared contents.
