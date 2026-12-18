---
name: game-playtest
description: Verify and balance a small game before handing it to the dev — headless bot-vs-bot simulation with balance metrics and thresholds, renderer smoke test, screenshot check, a rules edge-case checklist, and an independent review agent. Use in the review phase of a game TODO, or when the dev asks if a game is fair, balanced, buggy, or "chơi thử / test game".
---

# Playtest + review

Mẫu thật: `code/ban-bi/tests/playtest.js`, `playtest.test.js`, `render.smoke.test.js`.

## 1. Bot-vs-bot (tự động)

`tests/playtest.js` chơi N trận với seed 1..N, in bảng (`node tests/playtest.js 200`):

| Chỉ số | Ngưỡng gợi ý | Ý nghĩa nếu lệch |
|---|---|---|
| finished / matches | = 100 % | có trạng thái kẹt / vòng lặp vô tận |
| firstPlayerWinRate | 0,3 – 0,7 | lợi thế đi trước quá lớn → chỉnh luật giành lượt / lượt thêm |
| avgShots | dưới trần (vd < 150) | trận quá dài → tăng sát thương / giảm máu |
| số lần mỗi sự kiện (trúng, lọt lỗ, phạt…) | > 0 | cơ chế "chết" không bao giờ xảy ra → chỉnh hằng số |

`tests/playtest.test.js` assert các ngưỡng trên với ~60 trận (nhanh, chạy trong `npm test`).
Bot nên đủ giỏi để chạm mọi cơ chế, có nhiễu để trận khác nhau.

## 2. Smoke render

Mock `CanvasRenderingContext2D` bằng `Proxy` (mọi method no-op, `create*` trả gradient giả), mock `document.createElement`,
vẽ `render.frame` ở mọi phase của 1 trận bot → không được throw.

## 3. Screenshot

Edge headless (lệnh trong skill `game-html5`) → `Read` ảnh: bố cục, chữ tiếng Việt, HUD, không tràn khung.

## 4. Checklist luật biên / Edge-case checklist

- Hai sự kiện cùng cú (thưởng + phạt); sự kiện lên vật đã bị xoá (vỡ) trong cùng cú.
- Lượt chuyển sang người không còn vật trên sân → vật mới xuất hiện đúng chỗ, không chồng lên vật khác.
- Chức năng: dùng khi không hợp lệ (đầy máu, ngoài bán kính, đang lăn) → từ chối, **không** mất chức năng.
- Input khi đang mô phỏng / lượt bot; timer bot còn chạy khi bấm ván mới.
- Vật không bao giờ dừng (gió > ma sát, thiếu snap về 0) → có lưới an toàn `maxSteps`.
- Tất định: cùng seed + input → cùng JSON trạng thái.

## 5. Review độc lập

Giao cho **agent mới** (không phải agent đã code): đưa luật + đường dẫn code, **không** đưa kết luận của mình;
yêu cầu xếp CRITICAL/HIGH/MEDIUM/LOW, có `file:line` + kịch bản lỗi, tự chạy script xác nhận.
Sửa mọi CRITICAL/HIGH (thêm test RED cho từng lỗi trước khi sửa), chạy lại toàn bộ test, ghi kết quả vào Summary.

## Bài học / Lessons

- **Cơ chế chết**: Bắn Bi v2 ban đầu có hộp chức năng mà 200 trận bot **không ai nhặt** (0,0/trận). Với mỗi cơ chế mới phải thêm chỉ số
  + assert `> 0` trong playtest; nếu 0 → sửa bot (biết nhắm) và/hoặc chỉnh hằng số (bán kính nhặt 14 → 22).
- Đổi luật lượt (vd vỡ bi → lượt cho người bị vỡ) → chạy lại playtest, kiểm tỉ lệ thắng người đi trước vẫn trong 0,3–0,7.
- (v3) Thêm cơ chế mới (hố sụt, cẩu) → thêm chỉ số + assert `> 0` (vd `avgSinks`, `avgLobs`, `avgLobHits`); bot phải biết dùng cơ chế mới
  (`pathBlocked` → cẩu), nếu không playtest không đo được gì.
- (v5) Khi tăng độ khó, **tách từng thông số** trong playtest (chỉ nổ / chỉ run tay): bot có sai số riêng có thể che mất tác động của thông số lên người chơi. So sánh phiên bản cũ / mới bằng `run(n, configCũ)`.
- (v5) Trần tốc độ có thể "nuốt" mất hệ số nhân (×2 chỉ còn ×1,84): đo phân bố tốc độ sau khi tăng sức mạnh, không chỉ đo trung bình.

## Bài học Bắn Bi v6

- Luật cổng ("phải làm X trước mới được Y") đổi nhịp trận rất mạnh (v6: 31 → 42 cú/trận) → luôn đo lại số cú / tỉ lệ thắng và đảm bảo X luôn **khả thi** trên mọi bản đồ sinh ra (thung lũng tới lỗ).
- Kiểm tra bản đồ sinh ngẫu nhiên bằng **thuộc tính vật lý** (độ dốc tại vạch / đường đi), không chỉ vị trí tâm vật cản.
- Test "mặc định false" dễ pass cả khi không có tính năng — viết test đi qua đường chuyển trạng thái thật (true → false khi về vạch).
