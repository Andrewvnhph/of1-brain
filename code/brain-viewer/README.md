# brain-viewer — xem TODO + OpenSpec

Trang công cụ local để xem đầu việc TODO (`brainstorms/**`) và spec (`openspec/changes`, `openspec/specs`).
EN: local page to browse brainstorm TODOs and OpenSpec changes/specs.

## Chạy / Run

```bash
cd code/brain-viewer
node server.js          # → http://localhost:8766
# PORT=9000 node server.js   — đổi port
npm test                # 15 tests (node:test, zero deps)
```

Node 18+. Không cần `npm install`. Mỗi request đọc file trực tiếp → bấm **↻ Làm mới** là thấy thay đổi mới nhất.
EN: no install needed; files are read on every request.

## Màn hình / Screens

- **TODO** — sidebar theo project/file (badge số mở/xong); lọc Đang mở / Đã xong / Tất cả + lọc theo tag `[module]`; việc con (B1, B2…); Summary (AI) của file; nút Overview.
- **Changes** — `openspec/changes/*` (đang mở + archive), thanh tiến độ `tasks.md`, link về brainstorm có nhắc tới change; tab proposal / specs / design / tasks.
- **Specs** — cây `openspec/specs/**`.
- Path trong `code` (vd `../../designs/x.md`, `openspec/changes/foo/`) click được để mở.

## An toàn / Safety

- Bind `127.0.0.1` only. Chỉ đọc `.md/.yaml/.yml` trong `brainstorms/`, `designs/`, `openspec/` (chặn `..`, `secrets*`, code). Read-only, không ghi file.
- Markdown render bằng `marked` (CDN jsdelivr); offline → hiển thị text thô.
