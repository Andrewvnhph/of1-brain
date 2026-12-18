---
name: game-design
description: Turn a dev's raw game idea (rules written in prose, often Vietnamese) into a game design document — rule analysis, assumptions, core loop, state machine, data model, tuning constants, balance knobs and a researched comparison of similar games. Use in the design phase of a game TODO, or when the dev asks to analyse / phân tích luật / thiết kế game.
---

# Game Design — từ luật thô tới GDD / from raw rules to a GDD

Output: `designs/games/<slug>.md`. Mẫu thật: `designs/games/ban-bi.md`.

## 1. Phân tích luật / Rule analysis

Tách lời dev thành 4 cột — mỗi dòng về sau thành ≥ 1 test:

| Thực thể / Entity | Hành động / Action | Sự kiện / Event | Hệ quả / Consequence |
|---|---|---|---|
| bi (3 máu) | bắn từ chỗ nằm | trúng bi địch | địch −1 máu, đi tiếp |
| lỗ bi | — | bi lăn chậm qua lỗ | +1 chức năng, đi tiếp |

Rồi hỏi các câu "khe hở" — game hay vỡ ở đây:
- **Hai sự kiện cùng lúc** (lọt lỗ + trúng; trúng + bị phạt) — cộng dồn hay ưu tiên?
- **Biên** (máu = 1 khi bị phạt, hết bi, hoà khi giành lượt, ra ngoài sân).
- **Lạm dụng** (đứng trong lỗ cày chức năng, dời bi vào lỗ) — chặn bằng luật nào?
- **Phạm vi hiệu lực** của chức năng (1 cú? 1 lượt? tới khi dùng?) và có mất khi bị phạt không.
- **Ai được thưởng** khi bi đối phương gây ra sự kiện.

Mỗi câu không có trong lời dev → **giả định A1…An** (ghi rõ, kèm lý do) và đi tiếp.

## 2. Cấu trúc GDD (bắt buộc các mục)

1. Mục tiêu + ngoài phạm vi.
2. **Nghiên cứu / Research**: bảng (nguồn/hệ thống · cách làm · lấy gì · link) gồm luật ngoài đời, game cùng cơ chế
   (vd gió đổi mỗi lượt của artillery game, lag line của marbles), tài liệu kỹ thuật; + bảng phương án kỹ thuật (chọn/loại, lý do).
3. **Luật chốt** đánh số + **Giả định**.
4. **Kiến trúc**: danh sách file, ranh giới logic / render / ui.
5. **Mô hình dữ liệu** (Game, Player, World, Body, Shot, Event) dạng JS-ish.
6. **Máy trạng thái** phase (vd `lag → lagRolling → aim ⇄ rolling → over`): action nào hợp lệ ở phase nào.
7. **Hằng số chỉnh được** (bảng giá trị + lý do), gom 1 chỗ `src/config.js`.
8. Bot / AI đối thủ (nếu có).
9. Kiểm thử: bảng file test ↔ nội dung; số liệu playtest.
10. Work breakdown (theo quy tắc WP của `brainstorms/CLAUDE.md`), rủi ro, mở rộng.

## 3. Nguyên tắc thiết kế / Design heuristics

- **Core loop 1 câu**: "ngắm → bắn → xem bi lăn → luật xử lý → lượt kế". Mọi tính năng phải phục vụ vòng này.
- **Rủi ro ↔ phần thưởng** phải đọc được: đi lỗ (an toàn, lấy chức năng) vs tấn công (gây sát thương, có thể bị phạt).
- **Ngẫu nhiên có kiểm soát**: yếu tố ngẫu nhiên (gió, chức năng) phải *hiển thị trước* khi người chơi quyết định.
- **Núm cân bằng**: liệt kê hằng số ảnh hưởng cân bằng (ma sát, lực max, gió max, ngưỡng dính…) để `game-playtest` đo.
- **Luật xử lý khi mọi thứ dừng** (turn-based): gom sự kiện trong lúc mô phỏng, phân xử 1 lần ở cuối → đơn giản, test được.
- **Thuật ngữ dân gian** dev dùng (vd "cẩu") mà nguồn không xác nhận → ghi `unverified` + diễn giải trong giả định, không bịa nghĩa.
- **Input phải giống trò thật**: nghiên cứu cách chơi ngoài đời (thế tay, lực) trước khi chọn cơ chế điều khiển.
