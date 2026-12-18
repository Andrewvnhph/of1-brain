## 1. Setup
- [x] 1.1 `code/ban-bi/` + `package.json` (`npm test` = `node --test tests/*.test.js`), `tests/helpers.js` nạp module theo thứ tự trình duyệt

## 2. Physics (TDD)
- [x] 2.1 RED `tests/physics.test.js` (9 test)
- [x] 2.2 GREEN `src/config.js`, `src/rng.js`, `src/physics.js`

## 3. Rules + powers (TDD)
- [x] 3.1 RED `tests/game.test.js` (19 test: lag, trúng, trượt, phạt dính, vỡ, thắng, lỗ, 5 chức năng, vạch, khoá, bot, tất định)
- [x] 3.2 GREEN `src/powers.js`, `src/game.js`

## 4. Bot
- [x] 4.1 `src/bot.js` (chọn mục tiêu, bù gió, dùng chức năng, ném lag)

## 5. Playtest
- [x] 5.1 `tests/playtest.js` + `tests/playtest.test.js` (bot-vs-bot: luôn kết thúc, cân bằng người đi trước)

## 6. Render + UI
- [x] 6.1 `src/render.js` (sân đất, lỗ, vạch, bi thuỷ tinh + máu + khiên, gió, ngắm, hiệu ứng) + `tests/render.smoke.test.js`
- [x] 6.2 `src/ui.js` + `index.html` (loop fixed-step, kéo-ngược bắn, trượt dọc vạch, nút chức năng, HUD, log, 3 chế độ, âm thanh WebAudio)

## 7. Review
- [x] 7.1 Review độc lập (agent mới) + sửa CRITICAL/HIGH; chạy lại toàn bộ test

## 8. Skill set
- [x] 8.1 `.claude/skills/game-studio`, `game-design`, `game-physics-2d`, `game-html5`, `game-playtest`
