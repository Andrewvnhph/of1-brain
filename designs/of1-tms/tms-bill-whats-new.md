# TMSBillListV2 — popup "Có gì mới trên TMS"

> TODO: `brainstorms/of1-tms/mchien.md` — `[bill,+ui] Mở TMSBillListV2 → popup hướng dẫn (iframe artifact), 7 ngày, "Không nhắc lại"`
> Ngày / Date: 2026-12-10 · Nhánh / Branch: of1-tms `ai/tms-bill-whats-new`

## 1. Vì sao không iframe link claude.ai / Why not iframe the claude.ai link
- `https://claude.ai/artifact/QZPjPRFa7nfqRBNmF3ybPd` trả `Content-Security-Policy: frame-ancestors 'self' …` → trình duyệt chặn nhúng ở domain khác.
- Link nội dung `*.frame.claudeusercontent.com` cũng `frame-ancestors` chỉ claude.ai.
- EN: both URLs forbid framing outside claude.ai.
- **Dev chốt**: tự host trong of1-tms (repo +12 MB, đổi hướng dẫn phải deploy).

## 2. Cách làm / Approach
| Thành phần | File | Ghi chú |
|---|---|---|
| Trang tĩnh | `webui/tms/static/webui/whats-new/index.html` + `gif/` (11 GIF + 1 PNG, ~12 MB) | Copy từ artifact; bỏ script runtime claude.ai, meta `claude:search`, nền demo. Thêm chế độ `?embed=1`. |
| Copy vào build | `webui/tms/webpack.config.ts` `CopyStaticPlugin` | Mọi file trong `static/` → output cùng đường dẫn → `dist/webui/whats-new/**` (release.sh deploy sẵn `dist/webui`). Không thêm dependency. |
| Logic không nhắc lại | `app/logisticsv2/tms/bill/WhatsNew.ts` | `WHATS_NEW = { version: '2026-12-10' }`; **không giới hạn ngày** (dev 2026-12-10): hiện mỗi lần mở cho tới khi có `localStorage['of1-tms-whatsnew:<version>:dismissed']`. |
| Overlay | `app/logisticsv2/tms/bill/WhatsNewOverlay.tsx` | Portal ra `document.body`, iframe phủ toàn màn hình (nền trong suốt — modal do trang tự vẽ). Nhận `postMessage` **chỉ từ chính iframe** đó. |
| Gắn vào màn hình | `TMSBillListV2Page.tsx` | `<WhatsNewOverlay />` cạnh `<TMSBillListV2 />`. |

Chế độ nhúng / Embed mode (`?embed=1`):
- Ô tick "Không hiển thị lại trong hôm nay" → **"Không nhắc lại"**; luôn mở khi load, không dùng khoá `tms_whatsnew_*_hide_date` của bản gốc.
- Đóng (×, Esc, bấm nền, "Bắt đầu sử dụng") → `parent.postMessage({ type: 'tms-whatsnew', action: 'close', dontRemind }, '*')` (TMS kiểm tra `e.source`) → TMS ẩn overlay; tải xong trang gửi `ready` (trước `ready`: nút Đóng dự phòng + tự đóng 10 s); `dontRemind` → lưu dismissed.
- Mở trực tiếp (không `embed`) → hành vi gốc (ẩn trong ngày).

## 3. Giả định / Assumptions
- assumption: "thời hạn 7 ngày" = 7 ngày kể từ ngày phát hành bản hướng dẫn (`version` 2026-12-10 → hiện tới hết 16/12/2026), giống cho mọi người; không phải 7 ngày kể từ lần đầu mỗi người xem.
- assumption: đóng mà **không** tick → lần mở TMSBillListV2 sau hiện lại.
- assumption: "không nhắc lại" lưu theo trình duyệt (localStorage), không theo tài khoản.

## 4. Bản hướng dẫn mới / Next guide
1. Sửa `static/webui/whats-new/index.html` (`WN_CONFIG.items`, `subtitle`) + ảnh trong `gif/`.
2. Đổi `WHATS_NEW.version` (yyyy-MM-dd = ngày bắt đầu hiện) → hiện lại cho mọi người.

## 5. Cập nhật 2026-12-10 — bỏ giới hạn ngày / Day limit dropped
- Dev: "có thể bỏ qua giới hạn ngày" → bỏ `days`; `shouldShowWhatsNew(cfg, storage)` không nhận ngày nữa. Popup hiện **mỗi lần mở TMSBillListV2** cho tới khi tick "Không nhắc lại" (theo `version`). Giả định §3 dòng 1 không còn áp dụng.
- EN: no date window; shown on every open until "Không nhắc lại" per version.
- of1-tms `ai/tms-bill-whats-new` `edc596223f`.
