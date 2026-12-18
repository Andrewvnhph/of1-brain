## Context

Thiết kế đầy đủ (nghiên cứu, luật chốt, giả định, hằng số vật lý): `designs/games/ban-bi.md`. File này tóm tắt các quyết định.
EN: full design lives in `designs/games/ban-bi.md`; this file records the decisions.

## Goals / Non-Goals

**Goals:** chơi được ngay bằng `file://`; luật tất định theo seed để test; tách logic khỏi DOM.
**Non-Goals:** online, tài khoản, engine vật lý ngoài, mobile app.

## Decisions

- **D1 Canvas 2D + script cổ điển dùng chung `globalThis.BanBi`** thay vì ES module (CORS chặn `file://`) hay Phaser/Matter.js (nặng, khó test tất định).
- **D2 Vật lý tự viết**: hãm hằng `a = 260 px/s²` (mô hình rolling resistance), va chạm xung lực bằng khối lượng, e = 0,92 (bi thuỷ tinh 0,92–0,98), fixed step 1/120 s (quãng/bước < bán kính → không xuyên).
- **D3 Gió** = gia tốc hằng chỉ lên bi đang lăn, đổi mỗi lượt (như Worms), `windMax < friction`.
- **D4 Máy trạng thái** `lag → lagRolling → aim ⇄ rolling → over`; mọi luật xử lý khi toàn bộ bi dừng (`resolveShot`).
- **D5 RNG seed (mulberry32)** cho gió, chức năng, bot → cùng seed + cùng input = cùng kết quả.
- **D6 Chống cày lỗ**: bi bắn từ trong lỗ `holeImmune` tới khi ra khỏi lỗ; dời bi vào lỗ không được chức năng.
- **D7 Sau review**: chức năng lỗ chỉ khi bi còn trong lỗ lúc dừng; bi vỡ được thay ngay trên vạch; khiên tối đa 1; đặt bi trên vạch không chồng.

## Risks / Trade-offs

- [Phạt dính hiếm khi bot bắn mạnh] → `touchGap` là hằng chỉnh được; playtest đo số lần phạt mỗi trận.
- [Va chạm cặp O(n²)] → tối đa 2–4 bi trên sân, không đáng kể.
- [`requestAnimationFrame` tạm dừng khi tab ẩn] → accumulator kẹp 0,1 s/khung, không "nhảy cóc".
