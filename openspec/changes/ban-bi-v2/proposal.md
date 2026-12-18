## Why

Dev chơi demo bắn bi thấy **quá dễ** và muốn thêm biến số: map rộng hơn, đổi lượt khi vỡ bi, và sự kiện ngẫu nhiên gồm chức năng + thời tiết cực đoan (cát, lốc xoáy, sấm sét, mưa).
EN: the demo is too easy; the dev wants a bigger map, the turn going to the player whose marble broke, and random events with extreme weather.

## What Changes

- Map 1600×1000 + camera bám bi, nhìn trước khi ngắm, minimap, nút Toàn cảnh (M); `maxSpeed` 900.
- **BREAKING (luật)**: bi vỡ → lượt về người bị vỡ (trước đây người bắn đi tiếp).
- `src/events.js`: lịch sự kiện 3–5 lượt, mỗi sự kiện 3 lượt: mưa chức năng, bão cát, mưa, lốc xoáy, sấm sét.
- Physics: `frictionMul`, lốc xoáy (xoáy + hút, di chuyển), hộp chức năng (event `pickup`), giới hạn lực ngoài < ma sát.
- Bot biết thời tiết; render + HUD thời tiết; `?event=<TYPE>` để demo.

## Capabilities

### New Capabilities
- `ban-bi-events`: sự kiện ngẫu nhiên và thời tiết cực đoan trên sân bắn bi; map lớn + camera; lượt sau khi vỡ bi.

### Modified Capabilities
(none — `ban-bi-game` chưa archive; spec của nó được sửa trực tiếp trong `openspec/changes/ban-bi-game/` cho luật vỡ bi.)

## Impact

- Chỉ `code/ban-bi/` (thêm `src/events.js`, `tests/v2.test.js`), design, brainstorm. Không đụng code sản phẩm.
