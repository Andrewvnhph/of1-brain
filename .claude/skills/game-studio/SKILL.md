---
name: game-studio
description: Run the full game-making pipeline for a small browser game (HTML5 canvas, no build) from a brainstorm TODO — brainstorm → game design (GDD + research) → OpenSpec → TDD code → playtest + review. Use when the dev asks for a game, a game demo, a mini-game, a game mechanic, or says "làm game", "game demo", "trò chơi", "game HTML", or adds a TODO under brainstorms/games/.
---

# Game Studio — pipeline làm game / game-making pipeline

Orchestrator. Chạy trọn pipeline của `brainstorms/CLAUDE.md` cho **game**, gọi các skill con:

| Phase | Skill | Output |
|---|---|---|
| 1. Brainstorm | (file brainstorm) | `brainstorms/games/<slug>.md` — TODO dev + Summary AI |
| 2. Design | `game-design` | `designs/games/<slug>.md` — GDD: luật chốt, giả định, máy trạng thái, hằng số, **Nghiên cứu** |
| 3. Spec | `openspec-propose` | `openspec/changes/<slug>-game/` — proposal, design, specs (Requirement + Scenario), tasks |
| 4. Code | `game-html5` (+ `game-physics-2d` nếu có vật lý) | `code/<slug>/` — `index.html` + `src/*.js` + `tests/*.test.js` |
| 5. Playtest + review | `game-playtest` + `/code-review` (agent độc lập) | bot-vs-bot metrics, smoke render, screenshot, sửa CRITICAL/HIGH |
| 6. Close | — | tick `[x]`, Summary, row mới trong `brainstorms/games/overview.md` |

Ví dụ hoàn chỉnh / worked example: **Bắn Bi** — `designs/games/ban-bi.md`, `openspec/changes/ban-bi-game/`, `code/ban-bi/`.

## Quy trình / Procedure

1. **Đọc lại toàn cảnh** (review loop): `brainstorms/games/CLAUDE.md`, brainstorm file, design cũ nếu có.
2. **Phân tích luật từ lời dev** thành bảng: *thực thể* (bi, lỗ, vạch…), *hành động* (ném, bắn, dời…),
   *sự kiện* (trúng, lọt lỗ, vỡ…), *hệ quả* (máu, lượt, chức năng…). Mỗi chỗ mơ hồ → **giả định A1, A2…** ghi vào design
   + 1 dòng `assumption:` trong Summary; chỉ hỏi dev khi thật sự chặn.
3. **Nghiên cứu** (bắt buộc, có link): luật truyền thống / trò tương tự ngoài đời, game cùng thể loại (cơ chế đã được kiểm chứng),
   tài liệu kỹ thuật (vật lý, game loop). Không xác nhận được → `unverified`.
4. `game-design` → GDD. 5. `openspec-propose` → spec; `openspec validate <change> --strict` phải pass.
6. `game-html5` → TDD: test RED trước (logic thuần trong Node), rồi GREEN, rồi render/UI.
7. `game-playtest` → bot-vs-bot + smoke render + chụp màn hình headless; review bằng **agent mới** (không phải agent đã code).
8. Close: Summary + overview + nhắc dev `/rename <slug>`.

## Quy tắc cứng / Hard rules

- Game demo nằm trong `code/<slug>/` (không phải code sản phẩm) → không cần hỏi trước; **không** commit/push khi dev chưa bảo.
- Mở được bằng double-click (`file://`): **không** ES module, **không** CDN bắt buộc, **không** build step.
- Logic tách khỏi DOM, tất định theo seed (xem `game-html5`). Không `Math.random()` trong logic.
- Mọi luật của dev phải có ≥ 1 test; mọi giả định phải nằm trong design.
- Giải thích cho dev song ngữ Việt + Anh (theo `brainstorms/CLAUDE.md`).
- Không làm bản sao game có sẵn (tên, nhân vật, art, level); lấy **cơ chế** làm tham khảo là được.
