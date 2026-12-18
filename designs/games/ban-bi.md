# Design — `ban-bi` · Game Bắn Bi (demo HTML5)

> Brainstorm: [`brainstorms/games/ban-bi.md`](../../brainstorms/games/ban-bi.md) ·
> OpenSpec: [`openspec/changes/ban-bi-game/`](../../openspec/changes/ban-bi-game/) ·
> Code: [`code/ban-bi/`](../../code/ban-bi/) · Skill set: `.claude/skills/game-*`
> Ngày: 2026-12-17 · Trạng thái: code + review xong

## 1. Mục tiêu / Goal

Demo game **bắn bi** dân gian Việt Nam chạy bằng 1 file `index.html` (mở trực tiếp, không build, không server),
nhìn từ trên xuống (top-down 2D), có vật lý lăn + va chạm + gió, luật đúng ý dev, chơi được với máy hoặc 2 người chung máy.
EN: a zero-build, double-click-to-open HTML5 demo of Vietnamese marbles with rolling/collision/wind physics,
dev's rules, vs-bot or hot-seat play.

Ngoài phạm vi / Out of scope: online multiplayer, tài khoản, âm thanh dạng file, mobile app, nhiều sân.

## 2. Nghiên cứu / Research

### 2.1 Luật truyền thống & trò tương tự / Traditional rules & similar games

| Nguồn / Hệ thống | Cách làm | Lấy gì cho game | Nguồn |
|---|---|---|---|
| Bắn bi lỗ (VN) | Lỗ Ø 20–30 cm, vạch ("kim") cách lỗ 1,5–2 m; bắn từ vạch về lỗ, bi gần lỗ nhất (chưa lọt) đi trước; bi trong lỗ gọi là "cọp" | Bố cục sân: 1 lỗ + 1 vạch; tỉ lệ lỗ ≈ 2× bi | [mytour — cách chơi bi](https://mytour.vn/vi/blog/bai-viet/cach-choi-bi.html), [mytour — đánh bi](https://mytour.vn/vi/blog/bai-viet/danh-bi.html) |
| Bi trong hòm (VN) | Đứng từ vạch mốc bắn về phía hòm, góp bi bằng nhau | Vạch mốc là điểm xuất phát mọi cú bắn mở đầu | [Báo Pháp Luật — bắn bi](https://baophapluat.vn/ban-bi-post121804.html) |
| Marbles "lagging" (Ringer, US/UK) | Ném bi về **lag line**, ai gần vạch nhất đi trước, không tung đồng xu | Pha **giành quyền đi trước** = lag (dev mô tả đúng kiểu này) | [Masters of Games — Marbles rules](https://www.mastersofgames.com/rules/marbles-rules.htm), [NPR — glossary marbles](https://www.npr.org/sections/ed/2014/08/12/336094739/glossary-marbles-edition), [National Marbles Tournament](https://www.nationalmarblestournament.org/_files/ugd/6cc3d0_ab8897ab0ffe4fa7871eecd8ae5a61b3.pdf) |
| Ringer — bắn từ chỗ bi dừng | Trượt thì cú sau bắn từ chỗ bi đang nằm | Bi nằm đâu bắn từ đó (trừ bi mới / bị phạt → về vạch) | [Ducksters — Marbles](https://mail.ducksters.com/games/marbles.php) |
| Worms (artillery) | Gió 0–10, trái/phải, **đổi mỗi lượt**, chỉ tác động vũ khí bay | Gió đổi mỗi lượt, hiển thị thang 0–10 + mũi tên; chức năng "bỏ qua gió" | [Worms wiki — Wind](https://worms.fandom.com/wiki/Wind), [Artillery game](https://en.wikipedia.org/wiki/Artillery_game) |
| Bi-a (pool) mô phỏng | Ma sát lăn = gia tốc hãm hằng `a = μ_rr·g`; va chạm bi–bi gần như không ma sát, hệ số hồi phục e ≈ 0,92–0,98 | Mô hình vật lý: hãm hằng + xung lực với e = 0,92 | [arXiv 2402.13258 — billiard collision](https://arxiv.org/abs/2402.13258), [U. Alberta pool sim](https://sites.ualberta.ca/~dnobes/Teaching_Section/NOBES_SIM_Pool.html), [Jim137/2D_Billiard](https://github.com/Jim137/2D_Billiard) |
| Game loop chuẩn | Fixed timestep + accumulator; bước nhỏ tránh xuyên vật (tunneling) | `dt = 1/120 s`, quãng tối đa / bước 6 px < bán kính 11 px | [Gaffer on Games — Fix Your Timestep](https://gafferongames.com/post/fix_your_timestep/), [Unity — fixed updates](https://docs.unity3d.com/Manual/fixed-updates.html) |

Ghi chú: luật bắn bi VN khác nhau theo vùng, nguồn chủ yếu là báo / blog → các con số cụ thể (máu, chức năng lỗ, phạt dính bi)
là **luật của dev**, không phải luật truyền thống "chuẩn". `unverified`: không có văn bản luật chính thống cho bắn bi VN.
EN: Vietnamese rules vary by region and sources are press/blogs; HP, hole powers and the touch penalty are the dev's house rules.

### 2.2 Phương án kỹ thuật / Technical options

| Phương án | Ưu | Nhược | Chọn? |
|---|---|---|---|
| **Canvas 2D + JS thuần, script cổ điển** | Mở bằng double-click (`file://`), 0 dependency, test bằng `node --test` | Tự viết vật lý | ✅ Chọn — đúng "demo trên html", vật lý chỉ cần hình tròn |
| ES modules (`type=module`) | Import gọn | Bị chặn CORS khi mở `file://` → phải chạy server | ❌ |
| Matter.js / Planck.js | Vật lý sẵn | Phụ thuộc CDN/bundle; khó kiểm soát lăn-hãm-gió, khó test tất định | ❌ (để dành cho game có hình phức tạp) |
| Phaser 3 | Engine đầy đủ | Nặng cho 1 màn; cần build/server | ❌ |

## 3. Luật chốt / Final rules (house rules)

1. **Giành lượt (lag)**: mỗi người đứng ngang lỗ (x = lỗ), ném bi về vạch xuất phát; |x − vạch| nhỏ hơn đi trước; chênh < 0,5 px → ném lại.
2. **Bi & máu**: 3 bi × 3 máu. Mỗi lúc chỉ **1 bi đang dùng** trên sân; bi mới / bị phạt bắt đầu **ở vạch**, được trượt dọc vạch trước khi bắn.
3. **Lỗ bi**: bi người bắn lăn qua lỗ với tốc độ < `captureSpeed` → rơi vào lỗ; nếu khi mọi bi dừng nó **vẫn nằm trong lỗ** → nhận **1 chức năng ngẫu nhiên + thêm lượt**.
   Bắn ra từ trong lỗ không bị bắt lại cho tới khi ra khỏi lỗ (chống "cày" chức năng).
4. **Chức năng** (dồn vào túi, dùng lúc đến lượt):
   `FREE_MOVE` dời bi trong bán kính 110 px · `NO_WIND` cú tới bỏ qua gió · `SHIELD` đỡ 1 cú trúng (tối đa 1 khiên) ·
   `POWER_SHOT` cú tới trúng gây 2 sát thương · `HEAL` +1 máu (tối đa 3).
5. **Trúng**: bi người bắn chạm trực tiếp bi đối phương → −1 máu (−2 nếu bắn mạnh), người bắn **đi tiếp**. Lực va chạm = xung lực vật lý → bi văng xa / gần.
6. **Dính bi**: sau cú trúng, khi mọi bi dừng mà tâm 2 bi cách ≤ `2r + 4 px` → bi tấn công **−1 máu (không phạt nếu còn 1)**, về vạch, **mất hết chức năng** (kể cả khiên / đã kích hoạt), **mất lượt**.
7. **Vỡ / thua**: 0 máu → vỡ, viên kế tiếp **vào vạch ngay** (để lượt thêm của người bắn có mục tiêu); vỡ cả 3 → thua.
8. **Gió**: hướng + độ mạnh ngẫu nhiên (seed) **mỗi lượt**, là gia tốc hằng chỉ tác động bi đang lăn, luôn nhỏ hơn ma sát (bi vẫn dừng).

### Giả định / Assumptions (dev chưa nói rõ)

- A1: sân có **rào** (bi dội lại thành, e = 0,5) thay vì ra ngoài sân. EN: fenced yard, marbles bounce.
- A2: chỉ **bi người bắn** lọt lỗ mới nhận chức năng; bi đối phương bị đẩy vào lỗ chỉ nằm đó.
- A3: lọt lỗ + trúng cùng 1 cú → vẫn chỉ +1 lượt. Dính bi thì huỷ cả chức năng vừa nhận từ lỗ.
- A4: `SHIELD` chỉ chặn sát thương từ cú trúng, không chặn phạt dính bi.
- A5: cú trúng tính 1 lần / bi mục tiêu / cú bắn (va nhiều lần trong 1 cú vẫn −1).
- A6: điều khiển = **kéo ngược kiểu ná cao su** (pull-back), lực tối đa ở 170 px kéo.

## 4. Kiến trúc / Architecture

```
index.html ── <script> theo thứ tự ──┐
src/config.js   hằng số (1 chỗ)       │  LOGIC THUẦN (Node test được, tất định theo seed)
src/rng.js      mulberry32 seed       │
src/physics.js  bước vật lý + sự kiện │
src/powers.js   danh mục chức năng    │
src/game.js     máy trạng thái luật   │
src/bot.js      AI đối thủ            ┘
src/render.js   vẽ canvas (chỉ đọc state)      ┐ TRÌNH DUYỆT
src/ui.js       loop fixed-step, input, HUD, âm thanh, hiệu ứng ┘
```

Ranh giới cứng: logic **không** chạm DOM / `Math.random` / thời gian thực → test tất định, replay được.
Renderer **không** sửa state. UI chỉ gọi API công khai của `BanBi.game`.
EN: logic never touches DOM, Math.random or wall-clock; renderer is read-only; UI uses the public game API only.

### 4.1 Mô hình dữ liệu / Data model

```js
Game   { cfg, seed, rng, phase: 'lag'|'lagRolling'|'aim'|'rolling'|'over', players[2], world, turn, lagTurn,
         lagResults, shot, log[], winner, shotCount }
Player { id, name, color, isBot, marbles[3]{hp, broken}, active, powers: Code[], armed{NO_WIND, POWER_SHOT} }
World  { bodies: Body[], wind{x,y}, hole|null }
Body   { id, owner, idx, x, y, r, vx, vy, hp, shield, ignoreWind, holeImmune, inHole, atStart }
Shot   { shooter, bodyId, hits: id[], hole: bool, powerShot: bool }
Event  { type:'collide', a, b, impulse } | { type:'hole', id }
```

### 4.2 Máy trạng thái / State machine

```
lag --lagShoot--> lagRolling --rest--> lag (P2 / hoà) | aim (người gần vạch)
aim --shoot--> rolling --rest/resolveShot--> aim (đi tiếp hoặc đổi lượt) | over
aim: usePower / freeMove / placeOnStart (không đổi phase)
```

### 4.3 Vật lý / Physics (đơn vị px, s)

| Hằng | Giá trị | Lý do |
|---|---|---|
| `friction` | 260 px/s² | hãm hằng (mô hình rolling resistance); cú mạnh nhất lăn ≈ 1000 px ≈ chiều ngang sân |
| `maxSpeed` | 720 px/s | |
| `restitution` | 0,92 | bi thuỷ tinh (0,92–0,98 theo arXiv 2402.13258) |
| `windMax` | 60 px/s² | < friction ⇒ bi luôn dừng; hiển thị thang 0–10 như Worms |
| `dt` | 1/120 s | 6 px/bước < r = 11 ⇒ không xuyên bi |
| `hole` | r = 20, captureSpeed = 260 | lỗ ≈ 2× bi như ngoài đời |
| `touchGap` | 4 px | "dính" = gần như chạm |

Thứ tự 1 bước: gió → hãm (snap về 0 khi < `restSpeed`) → di chuyển → va chạm từng cặp (tách chồng lấn + xung lực) → rào → lỗ.

## 5. Bot

Chọn mục tiêu: không có địch → lỗ; đang ở vạch + chưa có chức năng → 45 % đi lỗ; còn lại tấn công.
Lực = `√(2·a·d)` (+140 px khi tấn công để bi đối phương văng xa, tránh dính); bù gió ước lượng; nhiễu ±0,035 rad, ±4 % lực.
Tự dùng HEAL / SHIELD / NO_WIND, POWER_SHOT khi tấn công, FREE_MOVE để tiến lại gần mục tiêu.

## 6. Kiểm thử / Testing (TDD)

| File | Nội dung |
|---|---|
| `tests/physics.test.js` | 9 test: quãng lăn = v²/2a, gió, bi đứng yên không trôi, va chạm đàn hồi / e<1, rào, bắt lỗ chậm / bỏ qua nhanh, holeImmune, không xuyên ở tốc độ max |
| `tests/game.test.js` | 23 test (gồm 4 test từ review): lag thắng / hoà, trúng + đi tiếp, trượt + đổi gió, phạt dính (cả khi 1 máu), vỡ + bi kế tiếp, thắng, lỗ → chức năng, 5 chức năng, trượt dọc vạch, khoá khi đang lăn, bot, tất định |
| `tests/playtest.test.js` | 60 trận bot-vs-bot: trận nào cũng kết thúc, tỉ lệ thắng người đi trước 0,3–0,7, < 150 cú |
| `tests/render.smoke.test.js` | vẽ mọi phase của 1 trận trên ctx giả, không lỗi |

Số liệu playtest 200 trận (`node tests/playtest.js 200`, sau sửa review): 200/200 kết thúc · người đi trước thắng 45 % · TB 14,9 cú / trận ·
11,2 cú trúng · 0,1 lần phạt dính · 0,9 lần lấy chức năng.

## 7. Work breakdown

Không kích hoạt quy tắc chia WP + nhiều agent: 1 module (JS thuần, không DB/BE), < 1 ngày, 8 nhóm task.
Một agent làm tuần tự + **1 agent review độc lập** (đợt cuối).
EN: WP/multi-agent rule not triggered (single layer, < 1 day); sequential build + one independent reviewer.

## 8. Rủi ro & mở rộng / Risks & next

- Cân bằng: phạt dính hiếm (0,2/trận) vì bot cố bắn mạnh — người chơi bắn nhẹ sẽ gặp nhiều hơn; có thể tăng `touchGap` nếu muốn phạt "đau" hơn.
- Có thể thêm: nhiều sân / chướng ngại (đá, rễ cây), replay theo seed, online (WebRTC), skin bi.

## 9. Review (agent độc lập) / Independent review

0 CRITICAL · 1 HIGH · 1 MEDIUM · 3 LOW — **đã sửa hết**, mỗi lỗi logic có test RED trước:

| Mức | Lỗi | Sửa |
|---|---|---|
| HIGH | Timer xem trước 600 ms của bot không bị huỷ khi bấm ván mới → bắn hộ người chơi ở ván mới | lưu vào `botTimer` (`ui.js` `fireBot`) |
| MEDIUM | `placeOnStart` cho đặt bi chồng lên bi khác trên vạch → xuyên qua, không tính trúng | dùng `freeStartY` (né chồng) |
| LOW | Lọt lỗ rồi bị bi khác hất ra vẫn được chức năng | chỉ thưởng khi `me.inHole` lúc dừng |
| LOW | Phá vỡ bi → lượt thêm không có mục tiêu | bi kế tiếp vào vạch ngay khi vỡ |
| LOW | Khiên cộng dồn không giới hạn | tối đa 1 khiên |

---

# v2 — Map lớn · lượt sau khi vỡ bi · sự kiện & thời tiết cực đoan (2026-12-17)

> OpenSpec: [`openspec/changes/ban-bi-v2/`](../../openspec/changes/ban-bi-v2/) · 3 TODO mới trong `brainstorms/games/ban-bi.md`.

## v2.1 Nghiên cứu / Research

| Nguồn / Hệ thống | Cách làm | Lấy gì | Nguồn |
|---|---|---|---|
| Worms Armageddon — camera | Camera tự bám vật đang bay (bật/tắt bằng Scroll Lock); người chơi than camera "mất" đạn khi tự di chuyển | Camera **bám bi người bắn** khi lăn, nhìn trước theo hướng ngắm; nút **Toàn cảnh** thay cho cuộn tay | [Worms KB — Controls](https://worms2d.info/Controls), [Team17 forum](https://t17forum.worms2d.info/index.php/t-38791.html), [Camera following projectile](https://giantbomb.com/wiki/Concepts/Camera_Following_Projectile) |
| Mario Golf: Super Rush — thời tiết | Mưa làm fairway/green ướt → bóng **lăn ít** hơn, phải đánh mạnh hơn | Thời tiết = **hệ số ma sát** của mặt sân (1 núm duy nhất, dễ đọc) | [TheGamer — weather](https://www.thegamer.com/mario-golf-super-rush-guide-weather-conditions/) |
| EA Sports PGA Tour | Độ cứng mặt sân + tốc độ lăn là đầu vào vật lý chính, chỉnh theo sân | Xác nhận cách làm "đổi ma sát theo điều kiện" | [EA — gameplay deep dive](https://www.ea.com/news/ea-sports-pga-tour-gameplay-deep-dive) |
| Vật lý cát | Cát có rolling resistance lớn hơn bề mặt cứng, ít phụ thuộc vận tốc | Cát = ma sát ×1,8 (hằng, không phụ thuộc tốc độ) | [Wikipedia — Rolling resistance](https://en.wikipedia.org/wiki/Rolling_resistance), [UBC — rolling on sand](https://personal.math.ubc.ca/~njb/Research/rollit.pdf) |
| Board game tornado (BGDF) | Lốc xoáy di chuyển theo hướng nối tiếp nước trước, có mũi tên chỉ hướng; xác suất lệch hướng | Lốc xoáy có **vận tốc + mũi tên hướng**, mỗi lượt lệch hướng ngẫu nhiên ±0,6 rad | [BGDF — tornado mechanic](https://bgdf.com/forum/game-creation/mechanics/track-and-intercept-tornado-mechanic) |
| Stormbinders (dev diary) | Bão toàn cục đánh vào lượt định trước, có cảnh báo | Sét **cảnh báo trước** (vòng vàng đầu lượt), đánh cuối cú bắn → người chơi có thể bắn thoát | [Stormbinders dev diary 7](https://www6.slitherine.com/news/stormbinders-dev-diary-7-combining-magic-schools-with-dynamic-storm-effects) |

**Khác biệt với ngoài đời**: trong golf, mưa làm bóng lăn *chậm* (cỏ ướt). Dev chọn **mưa = trơn, giảm ma sát** → giữ theo dev,
diễn giải là sân đất nện ướt thành bùn trơn. EN: real golf rain slows the ball; the dev wants slippery rain — kept as the dev's rule.
`unverified`: không có số đo hệ số lăn của bi thuỷ tinh trên đất ướt / cát → hệ số ×1,8 và ×0,55 là chọn theo cảm giác chơi.

## v2.2 Luật mới / New rules

1. **Map** 1600 × 1000 (cũ 960 × 600); lỗ (260, 500), vạch x = 1380 → lỗ cách vạch 1120 px (cũ 600). Lỗ và bi giữ kích thước
   → mục tiêu nhỏ hơn so với quãng bắn = **khó hơn**. `maxSpeed` 720 → 900 để vẫn ném tới vạch (tầm ≈ 1560 px; 7,5 px/bước < r).
2. **Vỡ bi → lượt về người bị vỡ** (viên mới chờ ở vạch). Ghi đè "trúng thì đi tiếp" trong trường hợp này.
3. **Sự kiện ngẫu nhiên**: cứ 3–5 lượt (seed) có 1 sự kiện, kéo dài **3 lượt**, hết thì mọi hiệu ứng về bình thường.

| Sự kiện | Hiệu ứng | Cách đối phó |
|---|---|---|
| 🎁 Mưa chức năng | 2 hộp chức năng rơi xuống chỗ trống; bi **đang lăn** chạm hộp (bán kính 22) → chủ bi nhận chức năng | Bắn xuyên qua hộp; bi bị đẩy cũng nhặt được |
| 🌵 Bão cát | ma sát ×1,8 | Bắn mạnh hơn, khó tới lỗ xa |
| 🌧 Mưa | ma sát ×0,55 | Bắn nhẹ, dễ trôi quá, va mạnh → bi địch văng xa |
| 🌪 Lốc xoáy | vùng r = 130 di chuyển 90 px/s khi bi lăn + nhảy 1,5 s mỗi lượt; bi lăn qua bị cuốn (xoáy + hút tâm) | Né vùng hoặc lợi dụng để bẻ cong đường bi |
| ⚡ Sấm sét | đầu mỗi lượt khoanh vòng cảnh báo r = 90 (60 % nhắm gần 1 viên bi); cuối cú bắn sét đánh: bi trong vòng → **chủ mất hết chức năng** (cả đã kích hoạt + khiên) | Bắn thoát khỏi vòng, hoặc dùng hết chức năng trước |

### Giả định v2 / v2 assumptions
- A7: "lỗ bi sau các turn có ngẫu nhiên các sự kiện lấy chức năng" → hiểu là **sự kiện toàn sân** sau vài lượt, trong đó có "mưa chức năng"; lỗ vẫn cho chức năng như cũ.
- A8: mỗi lúc chỉ **1 sự kiện**; không có sự kiện trong pha giành lượt.
- A9: gió + lốc xoáy bị giới hạn ≤ 85 % ma sát hiệu dụng → bi luôn dừng (kể cả khi mưa).
- A10: sét chỉ làm mất chức năng, **không** trừ máu.
- A11: camera bám bi; muốn xem cả sân dùng **Toàn cảnh (M)** hoặc minimap; kéo-ngắm đo bằng pixel màn hình nên camera chạy không làm rung tay.

## v2.3 Kiến trúc

- `src/events.js` (mới, thuần): `init`, `onTurnStart` (đếm lượt, bắt đầu/kết thúc, lốc nhảy, chọn điểm sét), `begin/end`, `strike` (gọi trong `resolveShot`).
- `World` thêm `frictionMul`, `tornado {x,y,r,vx,vy,strength}`, `pickups [{id,x,y,code}]`. Physics đọc 3 trường này; event mới `{type:'pickup', id, pickup}`.
- `Game.events = { nextIn, active: {type, turnsLeft, strike?, lastStrike?} | null, count }`.
- Render: lớp world qua camera; lớp màn hình: phủ màu thời tiết (mưa, cát, sét), minimap, ô sự kiện, gió. `?event=<TYPE>` để xem ngay 1 sự kiện.
- Bot: dùng ma sát hiệu dụng; nhắm hộp chức năng (70 % khi có); bị khoanh sét thì dùng hết chức năng trước.

## v2.4 Kiểm thử

`tests/v2.test.js` (15 test): kích thước map + tầm bắn + chống xuyên; lượt sau khi vỡ; ma sát cát/mưa; lốc xoáy bẻ hướng / không ảnh hưởng xa / luôn dừng /
trôi; nhặt hộp; lịch sự kiện 3–5 lượt + kéo dài 3 lượt; cát/mưa reset; lốc xoáy xuất hiện + di chuyển; sét trúng / thoát; mưa chức năng; tất định.
`render.smoke` vẽ đủ 5 sự kiện × 3 kiểu camera. Playtest thêm chỉ số sự kiện / nhặt hộp / sét.

Playtest 200 trận sau v2: 200/200 kết thúc · người đi trước thắng **49 %** · 19,2 cú/trận · 2,7 sự kiện/trận · nhặt hộp 0,9 · sét trúng 0,6.
Playtest bắt được 1 cơ chế "chết": ban đầu **không ai nhặt hộp** (0,0/trận) → bot biết nhắm hộp + bán kính nhặt 14 → 22.

## v2.5 Review (agent độc lập) / Independent review

0 CRITICAL · 0 HIGH · 3 MEDIUM · 5 LOW. Agent tự fuzz 400 trận với sự kiện mỗi 1–2 lượt: không lỗi, không NaN, không kẹt.

| Mức | Lỗi | Xử lý |
|---|---|---|
| MEDIUM | Sét đánh trúng viên bi **vừa sinh ra** ở vạch do vỡ bi cùng cú → người bị vỡ mất oan chức năng | Sét đánh **trước** khi xử lý trúng/vỡ (test RED xác nhận fail trên code cũ) |
| MEDIUM | Lỗ bắt bi rồi kéo vào tâm đè lên bi đang nằm sát mép lỗ | Bi nằm ở mép **chặn lỗ** — không bắt (test RED) |
| MEDIUM | `?event=` bật sự kiện ngay pha giành lượt (hộp bị bi lag nhặt mất, ma sát lệch, chỉ còn 2 lượt) | Hoãn tới lượt đầu của trận |
| LOW | Camera kẹp sai trong 0,3 s khi đổi Toàn cảnh | Dùng zoom đang vẽ |
| LOW | Bấm gần vạch (zoom 0,6) dời bi thay vì ngắm | Ưu tiên cầm bi trước |
| LOW | Overlay thắng hiện đè ván mới | Huỷ timer khi ván mới |
| LOW | Nhặt hộp rồi bị phạt dính → mất luôn chức năng vừa nhặt | **Giữ** — đúng luật "mất hết chức năng" |
| LOW | Vỡ bi + lọt lỗ cùng cú: được chức năng nhưng lượt về người bị vỡ | **Giữ** — đúng luật v2 |

Sau sửa: **52/52 test** · playtest 200 trận: 200/200 kết thúc, người đi trước thắng 48 %, 19,1 cú/trận, 2,7 sự kiện, nhặt hộp 0,9, sét trúng 0,7.

---

# v3 — Camera khoá · búng bi cổ truyền · địa hình · thế tay (2026-12-17)

TODO dev: (1) màn hình khoá ở vị trí bi, muốn nhìn chỗ khác thì tương tác trên màn hình con; (2) cơ chế kéo lực đang giống bi-a →
làm theo cách bắn bi cổ truyền; (3) map có đồi núi, hố sụt; (4) thế tay bắn thẳng, vòng, cẩu vượt địa hình.

## v3.1 Nghiên cứu / Research

| Nguồn | Nội dung rút ra | Dùng / loại |
|---|---|---|
| [vi.wikipedia — Đánh bi](https://vi.wikipedia.org/wiki/%C4%90%C3%A1nh_bi) | Kẹp bi bằng ngón cái + ngón trỏ cong, **búng** bằng lực ngón tay; có lối kẹp giữa ngón trỏ – giữa | Dùng: input = nén ngón rồi búng, không phải kéo cơ |
| [SGGP — Tết chơi đánh bi](https://thethao.sggp.org.vn/tet-choi-danh-bi-post368405.html) | Kiểu miền Nam: tay kia làm "bệ tỳ", ngón cái chống đất, chính xác tới ~10 m; người giỏi **"bắn bi xoáy theo đường cong"** để tránh vật cản | Dùng: thế **vòng trái / phải** (spin) |
| [nhilinhblog — công ăn cống thắng ăn thắng](http://nhilinhblog.blogspot.com/2017/06/cong-an-cong-thang-an-thang.html), [mytour — đánh bi](https://mytour.vn/vi/blog/bai-viet/danh-bi.html) | Đặt tay đúng chỗ bi nằm, đưa tay ra trước là phạm luật | Dùng: điểm búng = vị trí bi, không có "kéo dây" |
| [NPR glossary](https://laist.com/news/npr-news/glossary-marbles-edition), [Ducksters](https://mail.ducksters.com/games/marbles.php), [House of Marbles](https://shop.houseofmarbles.com/puzzle-solutions/marble-games-instructions/) | "Knuckling down": đốt tay chạm đất khi búng; "histing" = nhấc tay lên khỏi đất (ném bổng) | Dùng: **cẩu** = ném bổng, kém chuẩn hơn |
| [PGA 2K25 — how to swing](https://pgatour.2k.com/2k25/up-your-game/how-to-swing), [EA PGA — shot types](https://www.ea.com/games/ea-sports-pga-tour/pga-tour/news/shot-types-deep-dive) | Đồng hồ lực + chọn kiểu cú (draw/fade/lob); lực cao thì sai số lớn | Dùng: thước lực **ping-pong** + run tay theo lực²; chọn thế tay bằng nút |
| [Illinois Physics Q&A](https://van.physics.illinois.edu/qa/listing.php?id=183), [gamedev.net golf slope](https://gamedev.net/forums/topic/679244-golf-ball-physics-involving-3d-slopes/5295669) | Bi trên dốc chịu gia tốc = g·sinθ theo hướng dốc xuống (≈ −g·∇h) | Dùng: `a = −slopeG·∇h` |
| [Giant Bomb — camera following projectile](https://giantbomb.com/wiki/Concepts/Camera_Following_Projectile) | Camera bám vật đang bay là chuẩn chung của artillery game | Dùng: camera khoá bi + minimap để xem nơi khác |

- "**Cẩu**" không tìm thấy trong nguồn nào (choibi.com lỗi DNS) → `unverified`, hiểu theo dev là **ném bổng vượt địa hình**.
- Loại: giữ kéo-ngược (dev chê giống bi-a); đường ngắm dài tới đích (bi cổ truyền tự ước lượng) → chỉ vẽ hướng ngắn.

## v3.2 Luật & giả định / Rules & assumptions

- **A12** Camera khoá vào bi của người đang chơi (đang lăn thì bám bi lăn); bỏ nhìn trước theo hướng ngắm và bỏ Toàn cảnh (M).
  Bấm / kéo **bản đồ nhỏ** để nhìn chỗ khác; tự về bi khi bắn, khi đổi lượt, hoặc nút "◎ Về bi" / Space.
- **A13** Búng: bấm về **phía mục tiêu** và giữ → vòng lực chạy 0→100→0 % (chu kỳ `flickPeriod` 1,1 s); thả để búng.
  Run tay: góc lệch `±tremor·power²·hệ số thế tay` (seed RNG, tái lập được).
- **A14** Địa hình sinh từ seed: 6 đồi Gauss + 3 hố sụt, tránh lỗ, vạch, làn giành lượt. Dốc đẩy bi đang lăn (gộp trần cùng gió, lốc).
- **A15** Hố sụt: bi lăn **chậm** (< `sinkSpeed`) vào miệng hố thì rơi → −1 máu, về vạch (hết máu → vỡ, lượt về người bị vỡ);
  bi của người bắn rơi → **lượt luôn chuyển cho đối thủ** (kể cả cùng cú làm vỡ bi đối thủ). Bi lăn nhanh vượt qua. Bi đang bay không rơi.
  Không dời bi (FREE_MOVE) vào miệng hố; hộp chức năng không rơi gần hố.
- **A16** Thế tay: Thẳng (run ×1) · Vòng trái / phải (spin ngang `curveSpin`, tắt dần, run ×1,3) · **Cẩu** (bay 45°, tầm = power·`lobMaxRange`,
  gió ×1,5, run ×1,5; khi bay bỏ qua bi, hố, lỗ, hộp; rơi xuống giữ 35 % tốc độ; **rơi trúng bi = bổ** → tính trúng).
- **A17** Pha giành lượt chỉ búng thẳng và **không có địa hình** (2 làn ném khác y, dốc sẽ làm lệch công bằng).

## v3.3 Kiến trúc / Architecture

- `src/terrain.js` (mới): `generate(cfg, rng)`, `height`, `grad` (giải tích, bỏ qua ngoài 4σ).
- `physics.js`: body thêm `z, vz, spin, justLanded`; `fly()` / `roll()`; collide bỏ qua bi bay, rơi trúng dùng `landImpulse`; `sinkCheck`.
- `game.js`: `TECHNIQUES`, `shoot({angle,power,technique})` + run tay; terrain dùng RNG riêng (không xê dịch gió / chức năng); `resolveShot` xử lý hố sụt
  trước phạt dính; kiểm tra thua cho cả 2 bên.
- `bot.js`: `pathBlocked` (hố / đồi cao trên đường thẳng) → cẩu nếu trong tầm.
- `render.js`: hillshade + đường đồng mức nướng 1/4 độ phân giải, hố sụt, bóng + phóng to bi bay, bàn tay búng + vòng lực, tâm rơi của cẩu, minimap có địa hình.
- `ui.js`: camera khoá + minimap kéo để nhìn; input búng; nút / phím 1–4 thế tay; bot hiện tay nén lực.

## v3.4 Kiểm thử / Tests

`tests/v3.test.js` viết **RED trước** (16 test): terrain tất định + vùng trống; đồi bẻ hướng; lên dốc dừng sớm; bi nằm yên trên dốc; hố bắt bi chậm / bi nhanh vượt;
người bắn rơi hố (−1 máu, về vạch, mất lượt); đối thủ bị đẩy xuống hố; 1 máu rơi hố → vỡ; run tay tăng theo lực; tremor 0 chính xác; vòng trái / phải;
cẩu bay qua hố; cẩu rơi trúng = trúng; bi bay không chạm bi / hộp. `render.smoke` thêm terrain + 4 thế tay + bi đang bay.

Playtest 200 trận: 200/200 kết thúc · đi trước thắng 56 % · 19,7 cú · hố sụt 0,6/trận · cẩu 1,1/trận (trúng 0,8).

## v3.5 Review (agent độc lập) / Independent review

1 HIGH · 4 MEDIUM · 7 LOW. Agent fuzz 300 trận / 7 664 cú (982 cẩu, ~660 vòng mỗi bên): không NaN, không kẹt, không bi lơ lửng, không bi đè nhau.

| Mức | Lỗi | Xử lý |
|---|---|---|
| HIGH | Esc / chuột phải lúc tay máy đang nén lực → máy không bao giờ bắn, ván treo | Huỷ chỉ khi **người** đang nén |
| MEDIUM | Địa hình tác động pha giành lượt: 2 làn khác dốc, 6/300 trận bi lag rơi hố | Tắt địa hình khi chưa có lỗ (pha lag) — test RED |
| MEDIUM | FREE_MOVE đặt bi vào miệng hố → cú kế rơi ngay | Từ chối vị trí trong hố — test RED |
| MEDIUM | Người bắn rơi hố + vỡ, cùng cú làm vỡ bi đối thủ → người bắn vẫn đi tiếp | Người bắn rơi hố → lượt luôn chuyển — test RED |
| MEDIUM | Đang nhìn minimap lúc máy bắn → không thấy cú bắn | Mọi cú bắn đưa màn hình về bi |
| LOW | Hộp chức năng rơi trong / sát hố | `freeSpot` tránh hố — test RED |
| LOW | Bi về vạch đặt sát bi khác trong ngưỡng "dính" | Khoảng cách tối thiểu `touchGap + 1` |
| LOW | Phím 1–4 đổi nhãn thế tay của máy | Chỉ đổi khi người đang nén |
| LOW | Không xử lý `pointercancel` (cảm ứng) | Thêm: huỷ nén + thả minimap |
| LOW | Ván mới còn nút "Về bi" | `newGame` gọi `backToMarble` |
| LOW | Sét xét bi rơi hố tại tâm hố (trước khi về vạch) | **Giữ** — đúng "nơi bi dừng" |
| LOW | Máy chỉ cẩu khi mục tiêu < ~617 px | **Giữ** — cân bằng (hố 0,6/trận) |

Sau sửa: **73/73 test** · playtest 200 trận: 200/200, đi trước thắng 52 %, 19,6 cú, hố sụt 0,6, cẩu 1,1 (trúng 0,8) · fuzz lại 300 trận: 0 lỗi, 0 bi lag rơi hố.

---

# v4 — Va chạm tạo vụ nổ, cú bắn thứ 2 khó hơn (2026-12-17)

TODO dev: "Đổi lại khi va chạm tạo ra 1 vụ nổ làm các bi văng ra xa. Tạo độ khó cho cú bắn thứ 2."

## v4.1 Nghiên cứu / Research

| Nguồn | Nội dung | Dùng / loại |
|---|---|---|
| [Unity — Rigidbody.AddExplosionForce](https://docs.unity3d.com/ScriptReference/Rigidbody.AddExplosionForce.html) | Lực nổ trong 1 hình cầu bán kính r; ngoài bán kính không bị ảnh hưởng; lực **giảm theo khoảng cách** tới tâm | Dùng: đẩy theo hướng tâm → bi, giảm tuyến tính tới 0 ở `blastR` |
| [Worms 3D weapon list (Almar's Guides)](https://almarsguides.com/retro/walkthroughs/gamecube/games/worms3d/misc/lists/weapons/) | Mỗi vũ khí có **"blast push radius"** riêng, tách khỏi bán kính sát thương | Dùng: bán kính đẩy riêng; sát thương vẫn theo luật trúng (−1 máu) |
| [Worms Knowledge Base — Explosion Bias](https://worms2d.info/Explosion_Bias) | Hạ tâm nổ để nhân vật bay lên | Loại: game nhìn từ trên xuống, không cần hất lên |
| [Doom Wiki — Blast damage](https://doomwiki.org/wiki/Blast_damage) | Sát thương / đẩy giảm dần theo khoảng cách | Xác nhận mô hình tuyến tính là chuẩn phổ biến |

Công thức giảm dần cụ thể của Worms: không tìm được nguồn → `unverified`, chọn tuyến tính theo Unity.

## v4.2 Luật & giả định / Rules & assumptions

- **A18** Chỉ **lần trúng bi đối phương đầu tiên** của mỗi cú bắn gây nổ (va chạm dây chuyền không nổ tiếp). Nếu va chạm nào cũng nổ, sân sẽ hỗn loạn và không ai đoán được kết quả.
- **A19** Tâm nổ = trung điểm 2 bi. Mọi bi **đang nằm đất** trong `blastR` 170 px đều bị đẩy, kể cả bi người bắn và bi trong lỗ (bị hất ra khỏi lỗ). Bi đang bay (cẩu) không bị đẩy.
  Thực tế mỗi người chỉ có **1 bi trên sân** nên vụ nổ thường chỉ đẩy 2 bi (fuzz: 3 986/3 986 lần nổ). Code vẫn hỗ trợ nhiều bi để sau này dùng.
  Nếu vụ nổ hất **bi người bắn** vào lỗ thì **không** được chức năng.
- **A20** Độ lớn = `blastPower 420 · k · (1 − d/blastR)`, với `k = clamp(xung va chạm / 300, 0,5, 1)`: **va càng mạnh nổ càng to**, giữ đúng luật v1 "tuỳ lực va chạm mà bi văng xa hay gần". Tốc độ bị chặn ở `maxSpeed` nên bi không xuyên qua bi khác.
- **A21** Sát thương không đổi: vẫn −1 máu, khiên vẫn đỡ được. Nổ chỉ làm bi văng ra xa.
- **A22** Luật **dính bi** của v1 vẫn còn, nhưng vụ nổ gần như luôn đẩy 2 bi rời nhau nên luật này hiếm khi xảy ra (playtest: 0,1 → 0,0 lần/trận). Tôi giữ luật để phòng trường hợp bi dội thành rồi quay lại dính. Hệ quả: cú chạm nhẹ trúng đích giờ gần như không còn rủi ro bị phạt.
- **A23** Tốc độ do nổ (≤ 420) luôn dưới `sinkSpeed` (420), nên bi bị hất qua hố sụt sẽ rơi. Trong 200 trận, hố sụt tăng từ 0,5 lên 1,0 lần/trận và tác động lên cả 2 bên như nhau.
  Tôi coi đây là **chủ đích**: đánh gần hố sụt là có rủi ro. Dev có thể giảm `blastPower` nếu thấy quá gắt.

## v4.3 Kiến trúc

- `physics.blast(world, at, cfg, k)`: hàm thuần, trả về các id bị đẩy.
- `game.collect` gọi `explode` khi trúng lần đầu. `explode` đẩy thêm event `{type:'blast', x, y, r, k}` vào danh sách event `tick` trả về, và ghi log `blast`.
- UI: vòng sóng xung kích, lõi lửa, tia lửa + khói, rung màn hình, tiếng nổ, chữ "BÙM!".

## v4.4 Kiểm thử / Tests

`tests/v4.test.js` (7 test, viết RED trước): `blast` đẩy theo hướng tâm, gần tâm mạnh hơn, ngoài bán kính và bi đang bay không bị đẩy, tốc độ bị chặn; trúng thì 2 bi cách nhau > 2 lần so với khi tắt nổ và > 300 px;
va mạnh thì nổ to hơn; mỗi cú chỉ nổ 1 lần; không trúng thì không nổ; bi trong lỗ bị hất ra; `tick` trả về event `blast`. Hai test dính bi của v1 chạy với `blast:false`.

Playtest so sánh 200 trận (`node tests/playtest.js 200 compare`):

| Chỉ số | Không nổ | **Có nổ** |
|---|---|---|
| Khoảng cách tới bi địch ở cú bắn thứ 2 | 132 px | **413 px** |
| Tỉ lệ trúng của cú bắn thứ 2 | 87 % | **63 %** |
| Số cú / trận | 19,6 | 23,7 |
| Người đi trước thắng | 52 % | 57 % |
| Phạt dính / trận | 0,1 | 0,0 |

`playtest.test.js` assert: khoảng cách lớn hơn 2 lần, tỉ lệ trúng thấp hơn ít nhất 0,1, tỉ lệ thắng của người đi trước trong khoảng 0,3–0,7.

## v4.5 Review (agent độc lập)

0 CRITICAL · 0 HIGH · 2 MEDIUM · 5 LOW. Fuzz 300 trận / 7 162 cú / 3 955 lần nổ: không NaN, không ra ngoài sân, không bi đè nhau, không kẹt, kết quả lặp lại được theo seed.

| Mức | Lỗi | Xử lý |
|---|---|---|
| MEDIUM | Vụ nổ hất bi người bắn vào lỗ → được thêm chức năng (35 lần / 300 trận, không lần nào có thể xảy ra nếu không nổ) | Lỗ chỉ tính khi bi vào **trước** vụ nổ. Test RED; fuzz lại: 0 |
| MEDIUM | Bi bị nổ hay rơi hố sụt hơn (tốc độ nổ ≤ `sinkSpeed`) | **Giữ, có ghi chép** (A23); dev quyết |
| LOW | 2 test pass ngay cả khi tắt nổ | So sánh `k` trong log; bi đứng ngoài đặt lệch khỏi đường va chạm |
| LOW | Chỉ có 2 bi trên sân, nên "bi đứng ngoài cũng văng" không xảy ra khi chơi thật | Sửa câu chữ A19 |
| LOW | Bi bị hất khỏi vạch vẫn mang cờ `atStart` (lỗi có từ trước, nổ làm nó xảy ra nhiều hơn) | Bi lăn thì xoá `atStart`. Test RED |
| LOW | Luật phạt dính gần như không còn xảy ra | **Giữ** (A22) |
| LOW | Bot không tính tới vụ nổ khi chọn mục tiêu | **Giữ**; bot đơn giản |

Sau sửa: **84/84 test** · playtest 200 trận có nổ: 200/200 trận kết thúc, người đi trước thắng 56 %, khoảng cách ở cú bắn thứ 2 **416 px** (không nổ: 132), tỉ lệ trúng **62 %** (không nổ: 87 %).

---

# v5 — Nổ mạnh gấp đôi · bắn khó hơn (2026-12-17)

TODO dev: "Nổ mạnh gấp đôi" · "Tăng độ khó của bắn".

## v5.1 Nghiên cứu / Research

| Nguồn | Nội dung | Dùng |
|---|---|---|
| [PGA 2K25 — how to swing](https://pgatour.2k.com/2k25/up-your-game/how-to-swing) | Độ khó cao hơn = đồng hồ lực / vùng chuẩn hẹp hơn, sai số lớn hơn | Vòng lực nhanh hơn (1,1 → 0,8 s); run tay lớn hơn |
| [EA PGA — gameplay deep dive](https://www.ea.com/games/ea-sports-pga-tour/pga-tour/news/ea-sports-pga-tour-gameplay-deep-dive) | Cú mạnh hơn → rủi ro lệch lớn hơn; sai số ảnh hưởng cả hướng lẫn khoảng cách | Run tay làm lệch **cả lực** (`powerJitter`) |
| [SGGP — Tết chơi đánh bi](https://thethao.sggp.org.vn/tet-choi-danh-bi-post368405.html) | Người giỏi mới chuẩn xa; bắn bi đòi hỏi kỹ năng | Cú búng nhẹ cũng có sai số nền (`tremorFloor`) |
| [Unity — AddExplosionForce](https://docs.unity3d.com/ScriptReference/Rigidbody.AddExplosionForce.html) | Lực nổ là tham số tuyến tính | Nổ ×2 = `blastPower` ×2, công thức giữ nguyên |

## v5.2 Thay đổi / Changes (chỉ hằng số + 2 dòng công thức)

| Hằng số | v4 | **v5** |
|---|---|---|
| `blastPower` | 420 | **840** (×2) |
| `blastMaxSpeed` (mới) | — | **1300**: trần tốc độ riêng cho bi bị nổ (2·1300/120 < 2r → không xuyên) |
| `lobJitter` (mới) | (0,5 cố định) | **0,5**: tách thành hằng số riêng |
| `tremor` | 0,08 | **0,14** |
| `tremorFloor` (mới) | — | **0,15**: góc lệch = `tremor · (0,15 + lực²) · hệ số thế tay` |
| `powerJitter` (mới) | — | **0,35**: lực thật = lực · (1 ± tremor·lực·0,35), tối đa ±5 % ở lực 100 % |
| `flickPeriod` | 1,1 s | **0,8 s** |

- **A24** Nổ mạnh làm bi văng rất xa: bi bị nổ thường bay **qua** hố sụt gần tâm nổ, vì tốc độ lúc đó > `sinkSpeed`, nhưng có thể rơi ở chỗ xa hơn khi đã chậm lại. Số lần rơi hố tăng 1,0 → 1,4 lần/trận.
- **A25** Máy cũng chịu run tay như người, nên độ khó công bằng cho cả hai. Nhưng máy vốn có sai số riêng (±0,035 rad), nên run tay khó hơn chủ yếu **người chơi** cảm nhận được; phần khó hơn của máy đến từ vụ nổ.

## v5.3 Kiểm thử / Tests

`tests/v5.test.js` (6 test, RED trước): nổ ở tâm > 800 px/s; lệch góc ở lực 0,6 lớn hơn 1,6 lần so với v4; búng nhẹ (0,2) vẫn lệch; lực dao động 2–8 %; `flickPeriod` ≤ 0,8;
playtest v4 vs v5 (80 trận): tỉ lệ trúng giảm ≥ 0,05, cú bắn thứ 2 trúng ít hơn ≥ 0,15, người đi trước thắng trong 0,3–0,7. Test hố sụt v3 chạy với `blast:false` (nổ mạnh ném bi qua hố).

Playtest 200 trận:

| Chỉ số | v4 | **v5** |
|---|---|---|
| Tỉ lệ trúng / cú | 55 % | **46 %** |
| Cú bắn thứ 2: cách bi địch | 416 px | **787 px** |
| Cú bắn thứ 2: trúng | 62 % | **27 %** |
| Số cú / trận | 23,8 | 29,9 |
| Người đi trước thắng | 56 % | 52 % |
| Hố sụt / trận | 1,0 | 1,4 |

## v5.4 Review (agent độc lập)

0 CRITICAL · 0 HIGH · 3 MEDIUM · 4 LOW. Fuzz 300 trận / 8 899 cú / 4 134 lần nổ: không NaN, không ra ngoài sân, không bi đè nhau, không dùng tới chốt an toàn, kết quả lặp lại được theo seed.

| Mức | Lỗi | Xử lý |
|---|---|---|
| MEDIUM | Trần `maxSpeed` 900 làm vụ nổ chỉ ×1,84 và nổ nhẹ / mạnh như nhau khi gần tâm | Trần riêng `blastMaxSpeed` 1300 (vẫn không xuyên). Test RED |
| MEDIUM | Test playtest chỉ chứng minh vụ nổ; riêng run tay chỉ đổi tỉ lệ trúng của máy 0,02 | **Ghi chép** (A25): run tay chủ yếu tác động lên người; unit test đã khoá từng thông số |
| MEDIUM | Bi bị nổ bay qua hố gần, rơi vào hố xa hơn (hố sụt 1,0 → 1,5/trận) | **Giữ, có ghi chép** (A24) |
| LOW | Ở lực 100 % run lực chỉ làm bi ngắn đi (bị chặn ở 1) | Run lực áp **sau** bước chặn lực. Test RED |
| LOW | Độ lệch tầm cẩu là số cố định trong code | Hằng số `lobJitter`. Test RED |
| LOW | Vòng lực 0,8 s: ~0,02 lực mỗi khung hình | **Giữ**: khó hơn nhưng vẫn chơi được |
| LOW | Cú cẩu lực 100 % có thể lệch tới ~14° | **Giữ**: cần chỉnh khi chơi thử |

Fuzz lại sau sửa: 0 NaN, 0 bi đè nhau, 0 lần xuyên qua bi (đã loại trường hợp đặt lại bi sau khi cú bắn kết thúc).
Sau sửa: **93/93 test** · playtest 200 trận: 200/200 kết thúc, người đi trước thắng 52 %, 30,7 cú/trận, cú bắn thứ 2 cách bi địch **795 px**, trúng **26 %**.

---

# v6 — Nhiều lốc xoáy / sét · núi cao chắn đường · hố sụt bẻ quỹ đạo · vào lỗ trước mới được tấn công (2026-12-17)

TODO dev:
1. Lốc xoáy và sét xuất hiện nhiều vị trí, không phải 1 vị trí mỗi lần như hiện tại.
2. Địa hình phải tác động nhiều đến ván đấu: núi phải búng rất mạnh mới qua được, hoặc phải bắn vòng.
3. Hố sụt thay đổi quỹ đạo bi mạnh.
4. Luật mới: bi xuất phát từ vạch phải vào lỗ trước rồi mới được tấn công người chơi khác.

## v6.1 Nghiên cứu / Research

| Nguồn | Nội dung | Dùng / loại |
|---|---|---|
| [AimPoint — How the ball breaks](https://makeeverything.aimpointgolf.com/videos/how-the-ball-breaks) | Bi bẻ hướng do trọng lực khi lăn ngang dốc. Độ dốc quyết định bẻ nhanh hay chậm; bi lăn càng lâu thì bẻ càng nhiều | Hố sụt và sườn núi bẻ quỹ đạo theo `−slopeG·∇h`; lực dốc không còn bị chặn dưới mức ma sát |
| [GOLF.com — over-reading breaking putts](https://golf.com/instruction/over-read-breaking-putts-mistake/) | Cùng một lực, xuống dốc đi xa hơn lên dốc | Lên núi phải dùng lực rất lớn; xuống dốc thì trôi xa |
| [Illinois Physics Q&A](https://van.physics.illinois.edu/qa/listing.php?id=183) (v3) | Gia tốc dọc dốc = g·sinθ. Dốc lớn hơn ma sát lăn thì bi không đứng yên được | Luật "sườn dốc": bi không dừng trên sườn núi mà lăn ngược lại |
| [Wikipedia — Cherokee marbles](https://en.wikipedia.org/wiki/Cherokee_marbles) | Bi phải đi qua các lỗ trước rồi mới được hạ bi người khác | Luật **vào lỗ trước** (`holeFirst`) |
| Tìm "luật bắn bi phải vào lỗ mới được bắn" ([Báo Pháp luật](https://baophapluat.vn/ban-bi-post121804.html)) | Bài báo tả kiểu bi hòm, không nêu luật này | Luật VN cụ thể: **`unverified`**, dùng theo lời dev |
| [Worms 3D weapons](https://almarsguides.com/retro/walkthroughs/gamecube/games/worms3d/misc/lists/weapons/) (v4) | Nhiều vật thể nguy hiểm cùng lúc trên bản đồ | 2–3 lốc xoáy / vùng sét cùng lúc, cách xa nhau |

## v6.2 Luật & giả định / Rules & assumptions

- **A26** Mỗi lần có lốc xoáy xuất hiện **2–3 cơn**, mỗi cơn trôi theo hướng riêng và cách nhau ít nhất 2r. Sét có **2–3 vòng** cảnh báo mỗi lượt. Bi nằm trong bất kỳ vòng nào cũng bị đánh; nếu nằm trong 2 vòng thì bị ghi log 2 lần, nhưng chỉ mất chức năng 1 lần.
- **A27** **Núi**: có 4 ngọn, cao 260–330, đứng thành **2 dãy** phía trên và phía dưới. Ở giữa là **thung lũng** chạy dọc hàng của lỗ, từ vạch xuất phát tới lỗ; không có hố sụt trên lòng thung lũng.
  - Lực dốc của núi được phép lên tới 3,5 lần ma sát. Sườn dốc hơn mức ma sát thì **bi không dừng được** mà lăn ngược lại.
  - Đỉnh núi gần như phẳng nên bi **có thể đỗ lại trên đỉnh**.
  - Rào đỡ bi: phần lực dốc đẩy vào rào bị triệt tiêu.
  - Ngọn núi thấp nhất mà bản đồ sinh ra: búng lực 0,75 không qua được, lực tối đa thì qua.
- **A28** **Bắn vòng** mạnh hơn (`curveSpin` 800, giảm dần trong 2,5 s), đủ để lượn quanh chân núi. Cẩu vẫn bay qua núi.
- **A29** **Hố sụt**: sâu hơn nhưng hẹp hơn (`sinkA` 160, `sinkS` 65). Lực hút được phép lên tới 2,5 lần ma sát, nên bẻ quỹ đạo cả bi lăn nhanh (≈ 0,2 rad khi đi ngang cách tâm 90 px). Bi vẫn **đứng yên được trên miệng hố**; luật "sườn dốc" chỉ áp cho núi. Số hố giảm từ 3 xuống 2 để không quá phạt.
  - Phần lớn số lần rơi hố là do **vụ nổ (v5) hất bi**.
- **A30** **Vào lỗ trước** (`holeFirst`):
  - Bi mới, hoặc bi bị đưa về vạch (do phạt dính hay rơi hố sụt), có trạng thái `ready = false`.
  - Bi chỉ được `ready` khi **chính cú bắn của mình** đưa nó vào lỗ. Bị nổ hất vào lỗ hay dùng "Dời bi" vào lỗ thì không tính.
  - Bi chưa `ready` chạm bi đối phương thì **không tính trúng**: không mất máu, không nổ, không được đi thêm. Game ghi log `notReady`.
  - Vào lỗ vẫn được chức năng và thêm lượt như cũ.
- **A31** Chốt an toàn khi cú bắn quá dài: dừng mọi bi và **kết thúc cú bắn ngay**. Trước đây chốt này chạy thêm 1 bước vật lý, và luật sườn dốc có thể làm bi chạy tiếp.

## v6.3 Kiến trúc

- `terrain.generate` sinh 2 dãy núi + thung lũng, đồi thấp, hố sụt. `terrain.grad(t, x, y, kind)` có thể tính riêng cho núi hoặc cho hố.
- `physics.slopeAccel` tính riêng cho núi và hố, mỗi loại có mức chặn riêng, kèm cờ `steep` và xử lý rào đỡ bi. `world.tornadoes` là danh sách.
- `game.launch` được tách khỏi `shoot` để bot dùng lại. Thêm cờ `ready`, xử lý `holeFirst` trong `collect` và `resolveShot`.
- `bot.searchShot` / `trySim`: thử khoảng 70 cú trên bản sao của sân, có tính cả vụ nổ, và chỉ chọn cú vẫn thành công khi lệch lực / lệch góc.
- Render: vẽ nhiều lốc xoáy và nhiều vòng sét trên sân lẫn bản đồ nhỏ; dấu ◌ trên bi chưa vào lỗ và nhãn "VÀO LỖ TRƯỚC"; đường đồng mức cách nhau 50 đơn vị độ cao.

## v6.4 Kiểm thử / Tests

`tests/v6.test.js` (27 test, viết RED trước, gồm 5 test từ review):
- **Sự kiện**: 2–3 lốc xoáy, mỗi cơn một hướng; cơn lốc thứ 2 cũng cuốn bi; 2–3 vòng sét; vòng thứ 2 cũng đánh trúng; mỗi vòng ghi 1 log.
- **Núi và thung lũng**: luôn có núi cao, nằm giữa lỗ và vạch, thung lũng thông; lực 0,7 lăn ngược lại; lực 0,75 không qua, lực tối đa qua; bi đặt trên sườn núi tự trượt xuống; bắn vòng tới được đích sau núi còn bắn thẳng thì không; rào đỡ bi; chốt an toàn kết thúc cú bắn.
- **Hố sụt**: bi lăn nhanh đi ngang bị bẻ > 0,2 rad mà không rơi; bi nằm yên được trên miệng hố.
- **Bot**: biết vượt núi.
- **Luật vào lỗ trước** (7 test): bi xuất phát chưa được tấn công; chạm bi khi chưa vào lỗ thì không tính; vào lỗ xong thì trúng được tính; rơi hố sụt về vạch thì phải vào lỗ lại; bi mới sau khi vỡ chưa được tấn công; bot nhắm lỗ khi chưa vào lỗ; không có hố sụt trên đường thung lũng.
- **Playtest**: mọi trận kết thúc; người đi trước thắng trong khoảng 0,3–0,7; dưới 120 cú/trận; trung bình vào lỗ ≥ 1 lần/trận.

Các test v2 đã chuyển sang `tornadoes` / `strikes` dạng danh sách. Các test cũ chạy với `holeFirst: false`.

Playtest 200 trận (luật v6 đầy đủ):

| Chỉ số | v5 | **v6** |
|---|---|---|
| Số trận kết thúc | 200/200 | 200/200 |
| Người đi trước thắng | 52 % | 55 % |
| Số cú / trận | 30,7 | **50,1** (phải vào lỗ trước) |
| Vào lỗ (nhận chức năng) / trận | 0,2 | **5,5** |
| Tỉ lệ trúng / cú | 45 % | 19 % |
| Rơi hố sụt / trận | 1,5 | 4,7 (khoảng 9 % số cú; phần lớn do nổ hất) |
| Lần chạm khi chưa vào lỗ / trận | — | 4,2 |

## v6.5 Review độc lập / Independent review

| Mức | Phát hiện | Xử lý |
|---|---|---|
| CRITICAL | Trong trình duyệt, cú bắn có thể **không bao giờ kết thúc**: chốt an toàn chỉ có trong `simulateUntilRest` (chạy headless), vòng lặp UI không có. Bi trên sườn dốc bị kẹp (vào rào / vào bi khác) bò mãi ~1 px/s | **Sửa**: giới hạn bước chuyển vào `tick()` (`maxShotSteps`) → `settle()`; bi dốc không dừng được thì lăn xuống với tốc độ tăng dần (không bò); bi tựa vào bi / rào phía dưới dốc thì được đứng yên. Test RED: cap trong tick, cặp bi kẹp rào, dốc vừa > ma sát |
| HIGH | Lúc MƯA ~4 % trận có cú chạm giới hạn bước, bi bị đóng băng trên sườn dốc | **Sửa** cùng gốc với CRITICAL; fuzz 300 trận: 13 → **0** |
| MEDIUM | Núi sát vạch làm vạch xuất phát dốc (bi chờ ở vạch tự trôi) | **Sửa**: núi cách vạch ≥ 3,2·s; test: vạch không dốc trên 40 seed |
| MEDIUM | "Thung lũng" không phẳng (trung bình 21 % hàng của lỗ là dốc) | **Sửa**: núi cách hàng lỗ ≥ 2,6·s; khoảng cách trong cùng dãy nới lại để vẫn đủ 4 núi; test kiểm tra độ dốc thật |
| MEDIUM | Bot nghĩ tới 404 ms | **Sửa**: mô phỏng tối đa 900 bước → TB 9,5 ms, tối đa 321 ms (chấp nhận) |
| LOW | Chỉ vẽ 1 tia sét khi có nhiều vòng | **Sửa**: `ui.bolts[]` |
| LOW | `ev.lastStrikes` không dùng | **Sửa**: xoá |
| LOW | Test "chưa ready" pass cả khi không có tính năng; thiếu test phạt → mất ready | **Thêm** test phạt dính bi → `ready=false` |
| LOW | Bi địch nằm trong lỗ chặn bi chưa ready vào lỗ | Giữ (luật "lỗ bị chiếm" có từ v1; bắn văng bi địch ra là chiến thuật) |
| LOW | `spread()` hiếm khi cho < 2 lốc / vòng sét | Giữ (rất hiếm, không ảnh hưởng luật) |

Fuzz 300 trận sau sửa: không NaN, không ra ngoài sân, không chồng bi, tất định; còn một số bi đứng yên trên chỗ dốc nhưng là **được đỡ** bởi bi khác / rào (đúng thiết kế).

---

# v7 — Giảm độ nẩy khi va chạm một nửa (2026-12-17)

TODO dev: "Giảm độ nẩy khi va chạm 1 nửa".

## v7.1 Phân tích & giả định

- Sau cú trúng, hai bi tách xa nhau do 2 phần: (1) va chạm đàn hồi (`restitution` 0,92, giống bi thuỷ tinh thật), (2) **vụ nổ** từ v4 (`blastPower`, v5 tăng ×2 lên 840).
- **A32** "Độ nẩy" = phần **nổ hất** → `blastPower` 840 → **420** (bằng mức v4). Không đổi `restitution`: giảm hệ số này làm bi mục tiêu chạy chậm và bi bắn không dừng tự nhiên, khác với "nẩy". Nghiên cứu nguồn vụ nổ xem §v4.1 (Unity AddExplosionForce, Worms 3D); hệ số nảy bi thuỷ tinh ~0,92–0,98 (§v1).
- Các hằng khác giữ nguyên: `blastMaxSpeed` 1300 vẫn an toàn chống xuyên; `blastMinK` 0,5.

## v7.2 Kiểm thử

- `tests/v7.test.js` (RED trước): lực nổ tâm = ½ v5; tốc độ tách thêm do nổ ngay sau cú trúng ≈ ½ v5 (tỉ lệ 0,4–0,6); playtest vẫn kết thúc + công bằng.
- Test lịch sử v5 cố định `blastPower: 840` để vẫn kiểm đúng hành vi v5.

| Chỉ số (200 trận) | v6 (840) | **v7 (420)** |
|---|---|---|
| Kết thúc | 200/200 | 200/200 |
| Người đi trước thắng | 50 % | 58 % |
| Số cú / trận | 42,5 | 36,7 |
| Tỉ lệ trúng | 23 % | 28 % |
| Khoảng cách sau cú trúng | 815 px | 489 px |
| Cú bắn thứ 2 trúng | 34 % | 56 % |
| Rơi hố sụt / trận | 4,5 | 3,4 |

## v7.3 Review độc lập

| Mức | Phát hiện | Xử lý |
|---|---|---|
| MEDIUM | Luật chơi (`index.html`) vẫn nói vụ nổ "rất mạnh … văng rất xa" | **Sửa** → "văng ra xa" |
| LOW | README chưa ghi v7 | **Sửa** |
| LOW | Comment cũ trong `tests/v3.test.js` | **Sửa** |
| LOW | Cú trúng hết lực: v5 bị trần 1300 che bớt nổ, nên bi bị trúng chỉ giảm ~14 % (bi bắn vẫn giảm ½); lực thường 0,3–0,6 giảm đúng ½ | Giữ, ghi chép |

Cách hiểu A32 được review đồng ý: giảm `restitution` sẽ làm bi "như đất sét", bi bắn chạy theo bi bị trúng và bị phạt dính bi nhiều hơn.
