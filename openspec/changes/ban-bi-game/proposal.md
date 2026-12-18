## Why

Dev muốn 1 demo game **bắn bi** dân gian Việt Nam chạy trên HTML, đồng thời dùng nó làm mẫu cho 1 bộ skill làm game theo pipeline brainstorm → design → spec → code → review (như of1-tms).
EN: the dev wants a playable HTML demo of Vietnamese marbles, and a reusable game-making skill set built on the same pipeline.

## What Changes

- Demo `code/ban-bi/`: `index.html` + 8 script cổ điển (`config`, `rng`, `physics`, `powers`, `game`, `bot`, `render`, `ui`), mở bằng double-click, không build.
- Vật lý top-down: hãm lăn hằng, va chạm xung lực (e = 0,92), gió đổi mỗi lượt, rào dội, lỗ bắt bi chậm.
- Luật: giành lượt bằng ném tới vạch, 3 bi × 3 máu, lọt lỗ → chức năng + thêm lượt, trúng → đi tiếp, dính bi → phạt, vỡ hết 3 bi → thua.
- 5 chức năng lỗ: dời bi, bỏ qua gió, bất tử (khiên), bắn mạnh, hồi máu.
- Chế độ: chơi với máy, 2 người chung máy, xem máy đấu.
- Test `node --test`: vật lý, luật, playtest bot-vs-bot, smoke renderer.
- Bộ skill `.claude/skills/game-*` (pipeline, design, physics 2D, code HTML5, playtest).

## Capabilities

### New Capabilities
- `ban-bi-game`: luật, vật lý, chức năng lỗ, bot và giao diện của demo bắn bi.

### Modified Capabilities
(none)

## Impact

- Chỉ thêm file mới trong `code/ban-bi/`, `designs/games/`, `brainstorms/games/`, `.claude/skills/game-*`. Không đụng code sản phẩm.
- Không dependency ngoài (Node ≥ 20 chỉ để chạy test).
