# games — grounding bắt buộc trước pipeline

> Claude Code tự load file này khi làm việc trong `brainstorms/games/`. Đọc trước mọi phase.

## Project overview

**games** — các game demo chạy trên trình duyệt (HTML5 canvas, JS thuần, không build). Project thử nghiệm,
**không phải code sản phẩm** → code nằm trong `code/<slug>/` của of1-brain, AI chạy pipeline không cần hỏi trước.

## Bộ skill / Skill set (`.claude/skills/`)

| Skill | Dùng khi |
|---|---|
| `game-studio` | Điều phối toàn pipeline cho 1 TODO game |
| `game-design` | Phân tích luật thô → GDD (giả định, máy trạng thái, hằng số, Nghiên cứu) |
| `game-physics-2d` | Game có bi / đĩa / bóng lăn, va chạm, gió, lỗ |
| `game-html5` | Cấu trúc code + TDD + UI + kiểm tra headless |
| `game-playtest` | Bot-vs-bot, cân bằng, smoke render, checklist luật biên, review độc lập |

## Cấu trúc thư mục / Layout

- Brainstorm: `brainstorms/games/<slug>.md` (1 file / game, mỗi session 1 file).
- Design: `designs/games/<slug>.md` · OpenSpec: `openspec/changes/<slug>-game/` · Code: `code/<slug>/`.
- Lịch sử TODO đã đóng: `brainstorms/games/overview.md`.

## Format TODO

```
- [ ] [<scope>] <ý tưởng>
```
`<scope>` ∈ `{rules, physics, ui, bot, art, audio, balance, overview}`; nhiều scope → `[rules,physics]`.

## Quy ước / Conventions

- Mở được bằng double-click `index.html` (`file://`): script cổ điển, không ES module, không CDN bắt buộc.
- Logic thuần + tất định theo seed; test `node --test` (Node ≥ 20), không dependency.
- Không commit / push khi dev chưa bảo. Giải thích song ngữ Việt + Anh.
- Không làm bản sao 1 game thương mại cụ thể (tên, nhân vật, art, level).
