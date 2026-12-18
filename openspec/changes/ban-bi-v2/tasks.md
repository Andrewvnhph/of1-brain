## 1. Map + camera
- [x] 1.1 RED test kích thước map, tầm bắn, chống xuyên → GREEN `config.js` (1600×1000, maxSpeed 900)
- [x] 1.2 Camera bám bi + nhìn trước + Toàn cảnh (M) + minimap; input màn hình → thế giới (`ui.js`, `render.js`)

## 2. Lượt sau khi vỡ bi
- [x] 2.1 RED (sửa 2 test cũ + 1 test mới) → GREEN `resolveShot` trả lượt cho người bị vỡ

## 3. Physics thời tiết
- [x] 3.1 RED `frictionMul`, lốc xoáy (bẻ hướng, xa không ảnh hưởng, luôn dừng, trôi), hộp chức năng → GREEN `physics.js`

## 4. Sự kiện
- [x] 4.1 RED lịch sự kiện, cát/mưa, lốc xoáy, sét trúng/thoát, mưa chức năng, tất định → GREEN `src/events.js` + nối `game.js`

## 5. Bot + playtest
- [x] 5.1 Bot dùng ma sát hiệu dụng, nhắm hộp, dùng chức năng khi bị khoanh sét
- [x] 5.2 Playtest thêm chỉ số + assert (bắt được hộp không ai nhặt → sửa)

## 6. Render + HUD
- [x] 6.1 Vẽ lốc xoáy, vòng sét + tia sét, hộp chức năng, phủ màu mưa/cát; ô sự kiện; `?event=`; smoke test 5 sự kiện × 3 camera

## 7. Review
- [x] 7.1 Review độc lập + sửa CRITICAL/HIGH, chạy lại toàn bộ test
