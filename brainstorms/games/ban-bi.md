# games · ban-bi — Game bắn bi truyền thống Việt Nam

> Convention + bộ skill: xem `./CLAUDE.md`.

## TODO (dev)

- [x] [overview,rules,physics,ui,bot] **Demo game bắn bi trên HTML** + bộ kỹ năng làm game (brainstorm → phân tích → design → spec → code):
    - **Map**: có lỗ bi và vạch xuất phát (vạch dùng ném bi xác định quyền đi trước); **gió + chiều gió** tác động lên bi.
    - **Bắt đầu**: đứng ngang lỗ bi ném tới vạch xuất phát, ai gần vạch hơn đi trước.
    - Đứng tại vạch ném bi tới lỗ; **lọt lỗ** → nhận chức năng + thêm 1 lượt (di chuyển tự do trong 1 bán kính để lấy góc, bỏ qua gió, bất tử bi, …).
    - Mỗi bi **3 máu**; bị bi đối phương bắn trúng −1 máu; hết máu vỡ bi.
    - Mỗi người **3 viên bi**; bi vỡ → ra vạch xuất phát ném bi, tùy chiến thuật chọn ném vào lỗ lấy chức năng hay tấn công.
    - Vỡ hết 3 bi → thua.
    - **Bắn trúng** → đi tiếp; lực va chạm quyết định bi văng xa / gần. Nếu 2 bi dừng **chạm sát** nhau → bi tấn công bị phạt 1 máu
      (còn 1 máu thì không phạt), quay lại vạch xuất phát + mất hết chức năng.
    - Dựa vào mô hình of1-tms, viết **bộ kỹ năng làm game** như này.
- [x] [physics,ui,balance] **Mở rộng map** — đang quá dễ.
- [x] [rules] **Khi vỡ bi, lượt chơi cho người bị vỡ bi.**
- [x] [rules,physics,ui] **Sự kiện ngẫu nhiên sau các turn**: lấy chức năng + thời tiết cực đoan:
    - **Cát sa mạc** — tăng ma sát, bi di chuyển khó khăn.
    - **Lốc xoáy** di chuyển — bi đi qua vị trí lốc xoáy bị ảnh hưởng.
    - **Sấm sét** — đánh trúng bị mất chức năng.
    - **Mưa** — trơn trượt, giảm ma sát.
- [x] [ui] **Màn hình khóa ở vị trí bi.** Muốn di chuyển thì tương tác trên màn hình con.
- [x] [ui,physics] **Cơ chế kéo lực đang giống bi-a** → nghiên cứu cách bắn bi cổ truyền để làm theo.
- [x] [physics,rules] **Map theo địa hình đồi núi, hố sụt.**
- [x] [physics,ui,bot] **Thêm các thế tay** để bắn thẳng, vòng, cẩu vượt địa hình.
- [x] [physics,rules,balance] **Va chạm tạo vụ nổ** làm các bi văng ra xa → tạo độ khó cho cú bắn thứ 2.
- [x] [physics,balance] **Nổ mạnh gấp đôi.**
- [x] [physics,ui,balance] **Tăng độ khó của bắn.**
- [x] [rules,physics,ui] **Lốc xoáy và sét xuất hiện nhiều vị trí** (không phải 1 vị trí/lần như hiện tại).
- [x] [physics,bot,balance] **Địa hình phải tác động nhiều đến ván đấu**: núi phải bắn lực rất mạnh để qua hoặc phải bắn vòng.
- [x] [physics] **Hố sụt thay đổi quỹ đạo bi mạnh.**
- [x] [rules,bot,ui] **Luật chơi + thêm**: khi bắt đầu ở vạch xuất phát, yêu cầu **vào lỗ bi** mới được tấn công người chơi khác.
- [x] [physics,balance] **Giảm độ nẩy khi va chạm 1 nửa.**

## Summary (AI)
<!-- AI điền ngay dưới TODO sau khi chạy pipeline. Dev không sửa tay. -->

| TODO | design | openspecs | code | review | status |
|---|---|---|---|---|---|
| Demo bắn bi HTML + bộ skill làm game | [`designs/games/ban-bi.md`](../../designs/games/ban-bi.md) — nghiên cứu (bắn bi VN, lagging marbles, gió Worms, vật lý bi-a, fixed timestep), 8 luật chốt, 6 giả định, máy trạng thái, hằng số | [`openspec/changes/ban-bi-game/`](../../openspec/changes/ban-bi-game/) — 9 requirement, `validate --strict` ✓ | [`code/ban-bi/`](../../code/ban-bi/) — mở `index.html`; 3 chế độ (với máy / 2 người / xem máy đấu); skill `.claude/skills/game-{studio,design,physics-2d,html5,playtest}` | **34/34 test** ✓ (vật lý 9, luật 23, playtest, smoke render) · playtest 200 trận: 200/200 kết thúc, người đi trước thắng 45 % · review độc lập 1 HIGH + 1 MEDIUM + 3 LOW → **đã sửa hết** | ✅ done (chưa commit) |
| **v2**: map lớn · vỡ bi → lượt người bị vỡ · sự kiện + thời tiết (mưa chức năng, bão cát, mưa, lốc xoáy, sấm sét) | [design §v2](../../designs/games/ban-bi.md) — nghiên cứu camera Worms, thời tiết golf game, cát, lốc xoáy board game, bão có cảnh báo; 5 giả định A7–A11 | [`openspec/changes/ban-bi-v2/`](../../openspec/changes/ban-bi-v2/) — 7 requirement, `validate --strict` ✓; `ban-bi-game` sửa luật vỡ bi | `code/ban-bi/` — sân 1600×1000 + camera + minimap + Toàn cảnh (M), `src/events.js`, bot biết thời tiết, `?event=<TYPE>` để xem nhanh | **52/52 test** ✓ · playtest 200 trận: 200/200, đi trước thắng 48 %, 2,7 sự kiện/trận · playtest bắt được hộp chức năng không ai nhặt (0,0) → sửa · review độc lập 3 MEDIUM + 3 LOW đã sửa, 2 LOW giữ (đúng luật) | ✅ done (chưa commit) |
| **v3**: màn hình khoá theo bi + minimap để nhìn · búng bi cổ truyền (thay kéo bi-a) · đồi + hố sụt · thế tay thẳng / vòng / cẩu | [design §v3](../../designs/games/ban-bi.md) — nghiên cứu cách búng bi VN (wiki, SGGP), knuckling down / histing, thước lực golf game, vật lý dốc; giả định A12–A17 | [`openspec/changes/ban-bi-v3/`](../../openspec/changes/ban-bi-v3/) — 5 requirement, `validate --strict` ✓ | `code/ban-bi/` — `src/terrain.js` mới; physics dốc / xoáy / bay; phím 1–4 chọn thế tay | **73/73 test** ✓ (v3 viết RED trước) · playtest 200 trận: đi trước thắng 52 %, hố sụt 0,6, cẩu 1,1/trận · review độc lập 1 HIGH + 4 MEDIUM + 5 LOW **đã sửa**, 2 LOW giữ · fuzz 300 trận sạch | ✅ done (chưa commit) |
| **v4**: va chạm nổ → bi văng xa, cú bắn thứ 2 khó hơn | [design §v4](../../designs/games/ban-bi.md) — nghiên cứu Unity AddExplosionForce, Worms 3D "blast push radius", Doom blast; giả định A18–A23 | [`openspec/changes/ban-bi-v4/`](../../openspec/changes/ban-bi-v4/) — 2 requirement, `validate --strict` ✓ | `code/ban-bi/` — `physics.blast`, `game.explode`, hiệu ứng nổ + âm thanh; `node tests/playtest.js 200 compare` | **84/84 test** ✓ (RED trước) · cú bắn thứ 2: cách bi địch 132 → **416 px**, trúng 87 → **62 %** · review độc lập 2 MEDIUM + 5 LOW: 1 MEDIUM + 3 LOW đã sửa, còn lại giữ có ghi chép | ✅ done (chưa commit) |
| **v5**: nổ mạnh ×2 · bắn khó hơn | [design §v5](../../designs/games/ban-bi.md) — nghiên cứu độ khó trong PGA 2K25 / EA PGA (thước lực nhanh, sai số lớn); A24–A25 | [`openspec/changes/ban-bi-v5/`](../../openspec/changes/ban-bi-v5/) — 2 requirement, `validate --strict` ✓ | `code/ban-bi/` — `blastPower` 840, `blastMaxSpeed` 1300, `tremor` 0,14 + `tremorFloor` + `powerJitter`, vòng lực 0,8 s | **93/93 test** ✓ (RED trước) · tỉ lệ trúng 55 → 46 %, cú bắn thứ 2 trúng 62 → 26 %, đi trước thắng 52 % · review 3 MEDIUM + 4 LOW: 1 MEDIUM + 2 LOW sửa, còn lại ghi chép | ✅ done (chưa commit) |
| **v6**: nhiều lốc xoáy / sét · núi cao chắn đường (bắn rất mạnh / bắn vòng / cẩu) · hố sụt bẻ quỹ đạo · **vào lỗ trước mới được tấn công** | [design §v6](../../designs/games/ban-bi.md) — nghiên cứu AimPoint / GOLF.com (bẻ đường trên dốc), Illinois Physics (dốc > ma sát thì không đứng yên), Cherokee marbles (qua lỗ rồi mới được hạ bi), Worms 3D; A26–A31 | [`openspec/changes/ban-bi-v6/`](../../openspec/changes/ban-bi-v6/) — 5 requirement, `validate --strict` ✓ | `code/ban-bi/` — 2–3 lốc / vòng sét; 2 dãy núi + thung lũng; luật sườn dốc; hố sụt sâu; cờ `ready` (◌ / ⚔); bot mô phỏng ~70 cú để vượt núi | **120/120 test** ✓ (RED trước) · playtest 200 trận: 200/200, đi trước thắng 50 %, 42,5 cú/trận, vào lỗ 5,4/trận, tỉ lệ trúng 23 % · review 1 CRITICAL + 1 HIGH + 3 MEDIUM + 5 LOW: CRITICAL / HIGH / MEDIUM + 2 LOW **đã sửa**; fuzz 300 trận: 0 cú chạm giới hạn bước (trước 13) | ✅ done (chưa commit) |
| **v7**: giảm độ nẩy khi va chạm một nửa | [design §v7](../../designs/games/ban-bi.md) — A32 | [`openspec/changes/ban-bi-v7/`](../../openspec/changes/ban-bi-v7/) — 1 requirement, `validate --strict` ✓ | `code/ban-bi/` — `blastPower` 840 → **420** | **123/123 test** ✓ (RED trước) · tốc độ văng thêm do nổ giảm đúng ½ · playtest 200 trận: khoảng cách sau cú trúng 815 → 489 px, cú bắn thứ 2 trúng 34 → 56 %, đi trước thắng 58 % · review 1 MEDIUM + 3 LOW: MEDIUM + 2 LOW sửa | ✅ done (chưa commit) |

**Giả định / Assumptions** (chi tiết design §3):
- assumption: sân có rào, bi dội lại thành (không ra ngoài sân). EN: fenced yard.
- assumption: chỉ bi người bắn lọt lỗ mới được chức năng, và phải còn nằm trong lỗ khi mọi bi dừng.
- assumption: lọt lỗ + trúng cùng cú → chỉ +1 lượt; dính bi huỷ cả chức năng vừa nhận.
- assumption: khiên (bất tử) chặn sát thương khi bị bắn, không chặn phạt dính bi; tối đa 1 khiên.
- assumption: bi vỡ → viên kế tiếp vào vạch ngay; (v2, theo dev) **lượt về người bị vỡ bi**.
- assumption (v2): "lỗ bi sau các turn có sự kiện lấy chức năng" = sự kiện toàn sân sau vài lượt (có "mưa chức năng" thả hộp); lỗ vẫn cho chức năng như cũ.
- assumption (v2): mỗi lúc 1 sự kiện, 3 lượt; sét chỉ mất chức năng, không trừ máu; mưa = trơn (giảm ma sát) theo ý dev, dù golf thật mưa làm bóng chậm.
- assumption (v3): "cẩu" không có nguồn xác nhận (`unverified`) → hiểu là ném bổng vượt địa hình; rơi trúng bi = bổ (tính trúng).
- assumption (v3): hố sụt −1 máu + về vạch (hết máu vỡ), người bắn rơi hố thì mất lượt; pha giành lượt không có địa hình.
- assumption (v3): búng = bấm về phía mục tiêu + giữ (lực lên xuống) + thả; tay run theo lực². Toàn cảnh (M) bị bỏ để màn hình "khoá".
- assumption (v4): chỉ lần trúng đầu tiên của mỗi cú gây nổ; nổ to theo lực va; sát thương không đổi; bi bị nổ hất qua hố sụt sẽ rơi (cố ý); luật dính bi vẫn còn nhưng hiếm.
- assumption (v5): run tay khó hơn tác động chủ yếu lên người (máy đã có sai số riêng); bi bị nổ bay qua hố gần và rơi ở hố xa hơn.
- assumption (v6): luật "vào lỗ trước mới được tấn công" chưa tìm thấy nguồn VN (`unverified`), làm theo lời dev; chỉ cú bắn của chính mình đưa bi vào lỗ mới tính (nổ hất / Dời bi thì không); bi về vạch (phạt, hố sụt, bi mới) phải vào lỗ lại; chạm bi khi chưa vào lỗ = không tính trúng.
- assumption (v6): núi xếp 2 dãy quanh thung lũng dẫn về lỗ (để luật vào lỗ vẫn chơi được); bi đứng yên được trên đỉnh núi và miệng hố sụt, không đứng được trên sườn núi dốc; hố sụt giảm 3 → 2.
- assumption (v7): "độ nẩy khi va chạm" = lực **nổ hất** bi ra sau cú trúng (`blastPower`), không phải hệ số nảy vật lý `restitution` 0,92 (giảm cái đó làm bi bị bắn đi chậm hơn, cú trúng yếu đi).
- assumption (v1, đã thay ở v3): điều khiển kéo-ngược kiểu ná cao su; chức năng thứ 4, 5 thêm: **Bắn mạnh** (2 sát thương), **Hồi máu** (+1).
