# Bắn Bi — demo HTML5

Trò bắn bi dân gian Việt Nam, nhìn từ trên xuống. Mở **`index.html`** bằng trình duyệt (double-click, không cần server / build).

- Chế độ: **Chơi với máy** · **2 người (chung máy)** · **Xem máy đấu** (hoặc `index.html?mode=bot|pvp|watch`).
- Bắn: kéo ngược từ viên bi đang sáng rồi thả. Bi ở vạch: bấm lên vạch hoặc ↑ ↓ để đổi chỗ. Esc huỷ.
- Luật: nút **Luật chơi** trong game, hoặc `designs/games/ban-bi.md` §3.

## Test

```bash
npm test                    # node --test tests/*.test.js  (Node >= 20, không dependency)
node tests/playtest.js 200  # 200 trận máy vs máy → bảng cân bằng
```

## Code

| File | Vai trò |
|---|---|
| `src/config.js` | mọi hằng số (ma sát, gió, lỗ, máu…) |
| `src/rng.js` | PRNG có seed |
| `src/physics.js` | vật lý: lăn, gió, dốc, xoáy, bay (cẩu), va chạm, rào, lỗ, hố sụt |
| `src/terrain.js` | địa hình: đồi + hố sụt theo seed |
| `src/powers.js` | 5 chức năng lỗ |
| `src/game.js` | luật + lượt (máy trạng thái) |
| `src/bot.js` | máy chơi |
| `src/render.js` | vẽ canvas |
| `src/ui.js` | vòng lặp, chuột/cảm ứng, HUD, âm thanh |

Thiết kế: `designs/games/ban-bi.md` · Spec: `openspec/changes/ban-bi-game/` · Skill: `.claude/skills/game-*`.

## v2

- Sân 1600×1000, camera bám bi, minimap góc phải, **M** / nút **Toàn cảnh** để xem cả sân.
- Vỡ bi → người bị vỡ đi lượt kế.
- Sự kiện ngẫu nhiên mỗi 3–5 lượt (kéo dài 3 lượt): 🎁 mưa chức năng · 🌵 bão cát · 🌧 mưa · 🌪 lốc xoáy · ⚡ sấm sét.
  Xem ngay 1 sự kiện: `index.html?event=RAIN` (SANDSTORM, TORNADO, LIGHTNING, POWER_DROP).

## v3

- **Màn hình khoá theo bi**; muốn nhìn chỗ khác: bấm / kéo trên **bản đồ nhỏ** (góc phải). Về bi: nút **◎ Về bi** hoặc **Space** (tự về khi búng / đổi lượt).
- **Búng bi cổ truyền**: bấm về **phía mục tiêu**, giữ để nén ngón (vòng lực chạy lên rồi xuống), thả để búng. Búng mạnh → tay run, lệch hướng. Phải chuột / Esc huỷ.
- **Địa hình** sinh theo seed: đồi (bi chậm khi lên, trôi khi xuống, lượn khi chạy ngang sườn) + **hố sụt** (bi lăn chậm vào → −1 máu, về vạch; hết máu → vỡ).
- **Thế tay** (nút dưới sân hoặc phím **1–4**): Thẳng · Vòng trái · Vòng phải · **Cẩu** (ném bổng qua đồi, hố, bi; rơi trúng bi = **bổ**, tính trúng).
- File mới: `src/terrain.js`. Spec: `openspec/changes/ban-bi-v3/`.

## v4 – v6

- **v4–v5 Nổ**: lần trúng đầu tiên mỗi cú gây nổ, hất bi văng xa (mạnh ×2 ở v5; **v7 giảm còn ½**: `blastPower` 840 → 420); tay run mạnh hơn khi búng mạnh.
- **v6 Nhiều thiên tai**: 2–3 cơn lốc xoáy cùng lúc (mỗi cơn trôi một hướng), 2–3 vòng sét mỗi lượt.
- **v6 Núi**: 2 dãy núi cao chắn giữa vạch và lỗ, ở giữa có thung lũng. Muốn qua: búng gần hết lực, bắn vòng, hoặc cẩu. Bi không đứng yên được trên sườn dốc.
- **v6 Hố sụt** sâu, bẻ cong cả bi lăn nhanh.
- **v6 Luật vào lỗ trước**: bi ở vạch (bi mới / bị phạt / rơi hố) phải tự bắn lọt lỗ (◌) rồi mới được tấn công (⚔).
- Spec: `openspec/changes/ban-bi-v4/`, `-v5/`, `-v6/`. Playtest: `node tests/playtest.js 200`.
