# games · Overview — TODO closed timeline

> **File owner**: AI (sinh/cập nhật tự động). Dev không sửa tay.
> **Purpose**: Theo dõi mỗi TODO đã đóng — nội dung ngắn gọn, branch, thời gian thực hiện. Mới nhất lên đầu.
> **Project path**: `code/<slug>/` trong of1-brain (game demo, không phải repo sản phẩm).
> **Rule**: xem `../CLAUDE.md` section "Overview on close".

## Convention

- **Thời gian** = ngày bắt đầu → ngày hoàn thành.
- **Scope** = tag gốc TODO (`rules` `physics` `ui` `bot` `art` `audio` `balance` `overview`).
- **Outcome** = trạng thái (done / committed / merged / abandoned).

## Closed TODOs

| # | TODO (tóm tắt) | Scope | Branch · PR | Thời gian | Duration | Outcome |
|---|---|---|---|---|---|---|
| 7 | **ban-bi v7** — giảm độ nẩy khi va chạm ½: `blastPower` 840 → 420; khoảng cách sau cú trúng 815 → 489 px, cú bắn thứ 2 trúng 34 → 56 %; 123 test | `physics` `balance` | — · chưa commit (working tree of1-brain, nhánh `develop`) | 2026-12-17 → 2026-12-17 | **<1 ngày** | 🟡 done → chờ dev chơi thử + commit |
| 6 | **ban-bi v6** — 2–3 lốc xoáy / vòng sét cùng lúc; 2 dãy núi cao + thung lũng (lực 0,75 không qua, phải búng hết lực / bắn vòng / cẩu); hố sụt sâu bẻ quỹ đạo; luật **vào lỗ trước mới được tấn công**; bot mô phỏng cú bắn; 120 test, review 1 CRITICAL + 1 HIGH + 3 MEDIUM + 5 LOW (CRITICAL/HIGH/MEDIUM + 2 LOW sửa) | `rules` `physics` `ui` `bot` `balance` | — · chưa commit (working tree of1-brain, nhánh `develop`) | 2026-12-17 → 2026-12-17 | **<1 ngày** | 🟡 done → chờ dev chơi thử + commit |
| 5 | **ban-bi v5** — nổ mạnh ×2 (`blastPower` 840, trần riêng 1300) + bắn khó hơn (run tay 0,14 + run nền + run lực, vòng lực 0,8 s): tỉ lệ trúng 55 → 46 %, cú bắn thứ 2 trúng 62 → 26 %; 93 test, review 3 MEDIUM + 4 LOW (1 MEDIUM + 2 LOW sửa) | `physics` `ui` `balance` | — · chưa commit (working tree of1-brain, nhánh `develop`) | 2026-12-17 → 2026-12-17 | **<1 ngày** | 🟡 done → chờ dev chơi thử + commit |
| 4 | **ban-bi v4** — va chạm tạo vụ nổ (`physics.blast`, lần trúng đầu tiên mỗi cú, nổ to theo lực va) → bi văng xa, cú bắn thứ 2 khó hơn (cách bi địch 132 → 416 px, trúng 87 → 62 %); 84 test, review 2 MEDIUM + 5 LOW (1 MEDIUM + 3 LOW sửa) | `physics` `rules` `balance` | — · chưa commit (working tree of1-brain, nhánh `develop`) | 2026-12-17 → 2026-12-17 | **<1 ngày** | 🟡 done → chờ dev chơi thử + commit |
| 3 | **ban-bi v3** — camera khoá theo bi + minimap kéo để nhìn; búng bi cổ truyền (giữ nén lực, tay run); địa hình đồi + hố sụt (`src/terrain.js`); thế tay thẳng / vòng trái / vòng phải / cẩu; 73 test, playtest 200 trận, review 1 HIGH + 4 MEDIUM + 5 LOW đã sửa | `physics` `rules` `ui` `bot` | — · chưa commit (working tree of1-brain, nhánh `develop`) | 2026-12-17 → 2026-12-17 | **<1 ngày** | 🟡 done → chờ dev chơi thử + commit |
| 2 | **ban-bi v2** — map 1600×1000 + camera / minimap / Toàn cảnh; vỡ bi → lượt cho người bị vỡ; sự kiện mỗi 3–5 lượt: mưa chức năng, bão cát, mưa, lốc xoáy, sấm sét (`src/events.js`); 52 test, playtest 200 trận, review 3 MEDIUM + 3 LOW đã sửa | `rules` `physics` `ui` `balance` | — · chưa commit (working tree of1-brain, nhánh `develop`) | 2026-12-17 → 2026-12-17 | **<1 ngày** | 🟡 done → chờ dev chơi thử + commit |
| 1 | **ban-bi** — demo game bắn bi HTML5 (lag giành lượt, 3 bi × 3 máu, lỗ → 5 chức năng, gió theo lượt, phạt dính bi, bot) + bộ skill `game-*` (studio, design, physics-2d, html5, playtest); 34 test, playtest 200 trận, review 1 HIGH + 1 MEDIUM + 3 LOW đã sửa | `overview` `rules` `physics` `ui` `bot` | — · chưa commit (working tree of1-brain, nhánh `develop`) | 2026-12-17 → 2026-12-17 | **<1 ngày** | 🟡 done → chờ dev chơi thử + commit |

## Pending TODOs

(không có)

## Reference

- Brainstorm: [`ban-bi.md`](./ban-bi.md) · Rules project: [`CLAUDE.md`](./CLAUDE.md) · Pipeline: [`../CLAUDE.md`](../CLAUDE.md)
