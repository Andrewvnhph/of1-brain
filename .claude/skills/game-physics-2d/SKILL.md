---
name: game-physics-2d
description: Recipe for hand-written, deterministic 2D top-down circle physics in plain JS — rolling friction, wind, impulse collisions with restitution, fence bounce, hole/pocket capture, fixed timestep without tunneling — plus the tests that prove it. Use for marble, billiards, curling, bowling, air-hockey or any ball/disc game, or when physics feels wrong (balls never stop, pass through each other, jitter).
---

# 2D Physics — hình tròn top-down / top-down circles

Code mẫu: `code/ban-bi/src/physics.js` (≈ 100 dòng) + `code/ban-bi/tests/physics.test.js`.

## Mô hình / Model

| Hiện tượng | Công thức | Nguồn |
|---|---|---|
| Lăn có ma sát | gia tốc hãm hằng `a = μ_rr·g`, ngược hướng vận tốc; quãng dừng `d = v²/2a` | [U. Alberta pool sim](https://sites.ualberta.ca/~dnobes/Teaching_Section/NOBES_SIM_Pool.html) |
| Va chạm bi–bi | xung lực theo pháp tuyến, bỏ ma sát tiếp tuyến; `j = −(1+e)·v_rel·n / (1/m₁+1/m₂)`; thuỷ tinh e ≈ 0,92–0,98 | [arXiv 2402.13258](https://arxiv.org/abs/2402.13258) |
| Gió | gia tốc hằng chỉ lên vật **đang chuyển động**; giữ `windMax < friction` để vật vẫn dừng | (thiết kế; cơ chế gió theo lượt: [Worms wiki](https://worms.fandom.com/wiki/Wind)) |
| Game loop | fixed step + accumulator, kẹp frame dài | [Fix Your Timestep](https://gafferongames.com/post/fix_your_timestep/) |

## Thứ tự 1 bước / Step order (quan trọng)

1. Gió (nếu `speed > 0` và không `ignoreWind`).
2. Hãm: `s' = s − a·dt`; nếu `s' < restSpeed` → **snap về 0** (không có snap ⇒ bi "bò" mãi, `isAtRest` không bao giờ true).
3. Di chuyển `x += v·dt`.
4. Va chạm từng cặp: tách chồng lấn (mỗi bên ½) **trước**, rồi chỉ áp xung lực khi đang **tiến vào nhau** (`v_rel·n < 0`) → không dính/rung.
5. Rào: kẹp vị trí + đảo vận tốc × `wallRestitution`.
6. Lỗ: `dist < r_lỗ && speed < captureSpeed` → snap vào tâm, dừng, phát event. Vật xuất phát trong lỗ được `holeImmune` tới khi ra hẳn.

Trả về **event** (`collide {a,b,impulse}`, `hole {id}`) — luật game đọc event, physics không biết luật.

## Chống xuyên vật / Anti-tunneling

Điều kiện đủ đơn giản: `maxSpeed · dt < r` (bán kính nhỏ nhất). Vd 720 px/s × 1/120 s = 6 px < 11 px.
Nếu vi phạm: giảm `dt`, chia substep, hoặc swept-circle (CCD).

## Tất định / Determinism

Không `Math.random`, không thời gian thực trong physics; thứ tự duyệt bodies cố định; cùng input → cùng output (test so JSON).

## Test bắt buộc / Required tests

- Quãng lăn ≈ `v²/2a` (sai số < 3 %); vận tốc về đúng 0.
- Gió đẩy vật đang lăn; không đẩy vật `ignoreWind`; **không** đẩy vật đang đứng.
- Va chạm trực diện e = 1 trao vận tốc; e < 1 mất năng lượng đúng `(1±e)/2`.
- Rào giữ vật trong sân. Lỗ: chậm bị bắt, nhanh lăn qua, `holeImmune`.
- Không xuyên ở `maxSpeed`.
- Hàm nghịch đảo cho test/bot: lực để lăn đúng `d` (và tới nơi với tốc độ `u`): `v = √(u² + 2ad)`.

## Thời tiết & vùng lực / Weather and force fields (từ Bắn Bi v2)

- **Thời tiết = hệ số ma sát** `world.frictionMul` (cát ×1,8, mưa ×0,55): physics không cần biết loại thời tiết.
- **Trường lực** (lốc xoáy, nam châm, dốc): hàm `accel(body)` cộng vào gió, chỉ cho vật đang lăn.
- **Luôn dừng**: kẹp tổng lực ngoài `|wind + field| ≤ 0,85 · friction · frictionMul` → tốc độ luôn giảm. Test với trường hợp xấu nhất (ma sát thấp + gió max + trường cực mạnh).
- **Vật nhặt** (token/hộp): kiểm tra va chạm vật đang lăn với token, xoá token + phát event `pickup`; luật quyết định ai được thưởng.

## Địa hình, xoáy, ném bổng / Terrain, spin, lob (Bắn Bi v3)

- **Địa hình = trường độ cao** tổng các Gauss `h = Σ a·exp(−d²/2s²)`, gradient giải tích (bỏ qua ngoài 4σ). Gia tốc dốc `−slopeG·∇h`
  gộp chung **trần lực ngoài** với gió/lốc → vẫn luôn dừng. Test: bi đặt yên trên dốc vẫn yên (chỉ đẩy vật đang lăn).
- **Hố sụt / pit**: chỉ bắt khi `speed < sinkSpeed` (bi nhanh "nhảy" qua miệng hố); kiểm tra cả bước bi vừa dừng (`rolled` flag), không chỉ khi còn vận tốc.
- **Xoáy (curve)**: gia tốc vuông góc vận tốc `spin·(vy, −vx)/|v|`, tắt dần `exp(−dt/τ)` — bẻ đường mà không cộng tốc độ.
- **Ném bổng 2.5D**: thêm `z, vz`; khi bay chỉ gió tác động (×hệ số), tắt va chạm / lỗ / hố / nhặt; chạm đất giữ k·v ngang.
  Rơi trúng vật đứng yên: lúc đó vận tốc tương đối có thể đang tách → dùng xung cố định `landImpulse` để vẫn "bổ" được.
- Tầm 45°: `s = √(range·g)`, `vh = vz = s/√2`. Bot nhắm điểm rơi `d / (1 + k²·g/(4·friction))` để lăn nốt vào đích.
- Seed địa hình bằng **luồng RNG riêng** để thêm tính năng không làm lệch các replay / test cũ.

## Vụ nổ / knockback (Bắn Bi v4)

- `blast(world, at, cfg, k)`: cộng vận tốc theo hướng tâm → vật, `power·k·(1 − d/R)` (tuyến tính như Unity AddExplosionForce), chặn ở `maxSpeed` (chống xuyên), bỏ qua vật đang bay.
- Chỉ nổ **1 lần mỗi lượt** (lần trúng đầu tiên); `k` theo xung va chạm để giữ cảm giác "va mạnh văng xa".
- Kiểm tra tương tác với mọi luật "bắt" (lỗ, hố): thành tích có **sau** vụ nổ thì không thưởng (chống khai thác); tốc độ nổ so với ngưỡng bắt (`sinkSpeed`).
- Test phải **fail khi tắt tính năng** (chạy lại test với `blast:false` để chứng minh); đo cân bằng bằng playtest so sánh bật/tắt (`compare`).

## Dốc lớn hơn ma sát (Bắn Bi v6)

- Cho phép lực dốc > ma sát để địa hình thật sự chắn đường, nhưng phải giữ **"luôn dừng"**: ma sát tiêu hao năng lượng, trường dốc bảo toàn; gió/lốc vẫn chặn < ma sát.
- Bi không được đứng yên trên sườn dốc → khi định dừng thì cho lăn xuống với tốc độ **tăng dần** (`restSpeed + drop + 1 + (|a|−fric)·dt`), tránh bò 1 px/s mãi.
- Bi **tựa** vào rào / bi khác ở phía dưới dốc thì coi như được đỡ (cho đứng yên), triệt tiêu phần lực đẩy vào rào.
- **Chốt an toàn phải nằm trong `tick()`** (cả vòng lặp trình duyệt dùng), không chỉ trong hàm mô phỏng headless; khi chạm giới hạn: dừng hết và kết thúc lượt trực tiếp.
- Fuzz đo phân bố thời gian mỗi cú (< 5 s, 5–15, … , chạm giới hạn), đặc biệt khi ma sát giảm (mưa).
