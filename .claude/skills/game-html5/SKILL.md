---
name: game-html5
description: Code structure and TDD workflow for a zero-build browser game (one index.html + plain classic scripts + canvas 2D) whose rules are tested in Node with node:test — shared namespace, pure logic vs renderer vs UI, seeded RNG, fixed-step loop, slingshot input, HUD, WebAudio sounds, headless screenshot check. Use in the code phase of a game TODO or when building any small HTML/canvas game or interactive demo.
---

# HTML5 game code — cấu trúc + TDD

Mẫu thật: `code/ban-bi/` (mở `index.html` trực tiếp; `npm test`).

## Cấu trúc / Layout

```
code/<slug>/
  index.html          CSS + HUD + <script src> theo thứ tự phụ thuộc
  package.json        "test": "node --test tests/*.test.js"   (không dependency)
  src/config.js       mọi hằng số chỉnh được (Object.freeze)
  src/rng.js          PRNG có seed (mulberry32)
  src/physics.js      (nếu có) — xem skill game-physics-2d
  src/<rules>.js      máy trạng thái luật — THUẦN
  src/bot.js          AI đối thủ — THUẦN (đọc state, gọi API công khai)
  src/render.js       vẽ canvas — CHỈ ĐỌC state
  src/ui.js           loop, input, HUD, âm thanh, hiệu ứng — gọi API công khai
  tests/helpers.js    require các file logic theo thứ tự trình duyệt + helper dựng tình huống
  tests/*.test.js
```

Mỗi file logic dùng chung namespace để chạy được cả `file://` lẫn Node:

```js
(function (BB) {
  BB.physics = { /* ... */ };
})((globalThis.BanBi = globalThis.BanBi || {}));
if (typeof module !== 'undefined') module.exports = globalThis.BanBi;
```

Không dùng `type="module"` (bị CORS chặn khi mở `file://`), không CDN bắt buộc.

## Ranh giới / Boundaries

- **Logic thuần**: không DOM, không `Math.random`, không `Date`/`performance` → seed vào `createGame({seed})`.
- API luật dạng lệnh: `createGame`, `shoot/lagShoot`, `tick(dt)`, `simulateUntilRest`, `usePower`… trả `false` khi không hợp lệ ở phase hiện tại (khoá input khi đang lăn).
- Luật phân xử **khi mọi vật dừng** (`resolveShot`) dựa trên event đã gom trong cú bắn.
- Giữ `log[]` có cấu trúc `{type, text, player, ...}` → UI hiển thị toast/float/âm thanh từ log, test assert trên log.
- Helper chỉ cho test/dev (`skipLag`, `placeBody`) để dựng tình huống nhanh.

## TDD

1. Viết `tests/*.test.js` theo từng **Scenario** trong spec (tên test = câu luật). Chạy → RED (module chưa có).
2. Viết logic tối thiểu → GREEN. Tính lực/tốc độ trong test bằng công thức (vd `powerFor(d, arrive)`) thay vì số ma thuật.
3. Thêm render/UI sau khi logic xanh; renderer có **smoke test** với ctx giả (Proxy) chạy qua mọi phase.

## UI patterns

- Loop: `requestAnimationFrame` + accumulator, `dt` thật kẹp ≤ 0,1 s, gọi `tick(cfg.dt)` nhiều lần.
- Input kéo-ngược (slingshot): pointerdown gần vật → pointermove tính `angle = atan2(from − pointer)`, `power = min(len/PULL_MAX, 1)`
  → pointerup bắn. Dùng `setPointerCapture`, `touch-action: none` (chạy cả cảm ứng). Toạ độ: scale theo `getBoundingClientRect`.
- Bot: `setTimeout` có huỷ khi ván mới; hiển thị đường ngắm của bot ~0,6 s trước khi bắn.
- Âm thanh: WebAudio oscillator (không file), bọc `try`. Hiệu ứng: hạt, rung màn hình, chữ bay, vệt lăn — chỉ trong `ui`.
- HUD bằng HTML bên cạnh canvas (dễ đọc, dễ bấm), không vẽ nút lên canvas.
- Chế độ: `?mode=bot|pvp|watch` (watch = máy vs máy, dùng để demo + chụp kiểm tra).

## Kiểm tra trong trình duyệt / Browser check

```bash
"/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" --headless=new --disable-gpu \
  --window-size=1320,760 --virtual-time-budget=4000 --screenshot="<scratchpad>/shot.png" \
  "file:///C:/OF1/of1-platform/of1-brain/code/<slug>/index.html"
```

Rồi `Read` ảnh để xem. (Headless chạy ít khung rAF → dùng để kiểm bố cục, còn diễn biến trận thì dựa vào test + playtest.)

## Map lớn hơn màn hình / Maps larger than the screen

- `cfg.view` = kích thước canvas; `ui.cam = {x, y, zoom}`; render: `scale(zoom)` + `translate(-cam)` cho lớp world, HUD vẽ sau ở toạ độ màn hình.
- Camera bám vật đang lăn (ưu tiên bi người bắn), khi ngắm thì **nhìn trước** theo hướng + lực; lerp mượt; kẹp trong sân; nút **Toàn cảnh** (zoom vừa sân) + minimap.
- Input: `toScreen` → `toField = cam + screen/zoom`. **Kéo ngắm đo bằng pixel màn hình** từ điểm bắt đầu kéo, không đo bằng toạ độ world (camera chạy sẽ làm rung).
- Hook demo `?event=<TYPE>` / `?mode=` để xem nhanh và chụp headless từng trạng thái.

## Input kiểu "búng" + camera khoá (Bắn Bi v3)

- Dev chê kéo-ngược "giống bi-a" → nghiên cứu cách chơi thật trước khi chọn input. Búng: **bấm về phía mục tiêu + giữ**, thước lực
  **ping-pong** (0→1→0, chu kỳ ~1,1 s), thả để bắn; sai số (run tay) theo lực², rút từ RNG của game lúc bắn → tái lập được.
- Thế tay = tham số `technique` của `shoot()`; nút + phím số; hiển thị khác nhau (đường cong, tâm rơi) nhưng **không** vẽ đường dẫn tới đích.
- Camera "khoá": bỏ nhìn trước + toàn cảnh; nhìn nơi khác chỉ qua minimap (`pointerdown` trong khung minimap → `freeLook`), tự về khi bắn / đổi lượt.
  Hình chữ nhật minimap phải **cùng 1 công thức** ở render và ui (hit-test).
- Địa hình tĩnh: nướng hillshade 1/4 độ phân giải bằng `createImageData` vào cache nền (key = JSON địa hình); smoke test mock phải có `createImageData`.
