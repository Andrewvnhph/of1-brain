## Context

Chi tiết + nghiên cứu: `designs/games/ban-bi.md` mục **v2**.

## Decisions

- **D1 Thời tiết = hệ số ma sát** (`world.frictionMul`): cát ×1,8, mưa ×0,55 — 1 núm, physics không cần biết loại thời tiết (theo cách golf game mô hình mặt sân).
- **D2 Lốc xoáy = trường gia tốc** chỉ tác động bi đang lăn; tổng gió + lốc ≤ 85 % ma sát hiệu dụng ⇒ luôn dừng.
- **D3 Sét có cảnh báo** đầu lượt, đánh khi phân xử cú bắn → quyết định có chiến thuật (bắn thoát / dùng chức năng trước).
- **D4 Sự kiện sống trong `g.events` + `g.world`**, điều khiển bằng rng có seed ⇒ tất định, replay được.
- **D5 Camera** chỉ trong UI; logic không biết camera. Ngắm đo bằng pixel màn hình.
- **D6 Vỡ bi → lượt về người bị vỡ**, áp sau mọi xử lý khác của cú bắn.

## Risks / Trade-offs

- [Cơ chế không ai dùng] → playtest đo nhặt hộp / sét / sự kiện mỗi trận, assert > 0.
- [Map lớn khó nhìn mục tiêu] → minimap + nhìn trước + Toàn cảnh.
