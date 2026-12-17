# VGrid — độ mờ viền dòng trong Cols / Row border opacity in the Cols modal

> TODO: `brainstorms/of1-tms/mchien.md` — "[+ui] Vgrid, thêm option cols cho phép thay đổi độ mờ của border row" (2026-12-17)
> OpenSpec: `openspec/changes/vgrid-row-border-opacity/` · Code: of1-tms `ai/vgrid-row-border-opacity`
> Liên quan / Related: `vgrid-active-cell-editor.md` §7.18

## 1. Bối cảnh / Context

- 2026-12-08 đã thử slider "Cell borders" (`601e7847e5`) làm mờ **cả viền dòng + viền cột** bằng `color-mix(... var(--grid-border-alpha))`
  ngay trong `--grid-cell-border` / `--grid-col-border`; bị rollback (`0f626a8a1d`, `cd108dbc17`) vì **nghi** gây lag khi cuộn.
  Sau đó lag thật được xác định do ~40 editor mount mỗi dòng và đã sửa (`vgrid-active-cell-editor`, editor chỉ mount ở ô đang chọn).
  EN: the 2026-12-08 slider (rows + columns, unregistered color-mix) was rolled back on a lag *suspicion*; the real lag was the
  per-cell editors, fixed later by active-cell editor mounting.
- TODO mới chỉ yêu cầu **viền dòng** (đường ngang). Viền cột giữ nguyên.
  EN: the new TODO is about **row** lines only; column lines stay solid.

## 2. Nghiên cứu / Research

| Hệ thống / System | Cách làm / How | Ghi chú / Notes |
|---|---|---|
| AG Grid (Theming API) | Tham số `rowBorder` (style / width / color) tách riêng khỏi viền cột (`columnBorder`); legacy: `--ag-row-border-color` | Viền dòng cấu hình độc lập — đúng hướng TODO. [theming-borders](https://www.ag-grid.com/react-data-grid/theming-borders.md), [v32 borders](https://www.ag-grid.com/react-data-grid/theming-v32-customisation-borders/) |
| Excel / Google Sheets | Tuỳ chọn gridlines (bật/tắt, màu) cấp sheet | Chỉ bật/tắt hoặc đổi màu, không có slider — `unverified` cho chi tiết từng phiên bản |
| CSS `@property` (W3C / MDN) | Đăng ký custom property với `syntax: '<color>'` → computed value là màu đã resolve, con kế thừa màu thường | [MDN Registering properties](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Properties_and_Values_API/Registering_properties), [W3C css-properties-values-api](https://www.w3.org/TR/css-properties-values-api/), benchmark [web.dev](https://web.dev/blog/at-property-performance): chênh lệch ~0.06 ms |

Phương án / Options:
- **A. Lặp lại `601e7847e5` (color-mix chưa đăng ký)** — loại: mỗi ô kế thừa chuỗi token `color-mix(...)` và tự parse lại; chính là bản bị nghi lag.
  EN: rejected — every cell re-parses the unregistered color-mix token stream.
- **B. JS tính sẵn `rgba()` rồi set `--grid-cell-border`** — loại: JS phải biết màu slate theo theme (light/dark), đổi theme không cập nhật.
  EN: rejected — JS would need the theme's slate colour and would miss theme switches.
- **C. (chọn) `@property --of1-tms-grid-row-line` kiểu `<color>`** — color-mix tính **một lần** trên root `.of1-tms-v-grid`,
  ô chỉ kế thừa màu thường; light/dark vẫn theo CSS. Tên riêng prefix `of1-tms-` để không đổi hành vi `--grid-cell-border` của grid khác.
  EN: chosen — the mix is computed once on the grid root; cells inherit a plain colour; theme handled in CSS; own prefixed name.

## 3. Thiết kế / Design

- `view/RowBorderOpacity.ts` (logic thuần): key `of1-tms-vgrid-row-border-opacity` (localStorage, mặc định **50 %** — `ROW_BORDER_OPACITY_DEFAULT`, dev 2026-12-17; fallback CSS `var(--grid-row-border-alpha, 50%)` khớp),
  biến `--grid-row-border-alpha`, event `of1-tms-vgrid-row-border-opacity-change`; `clamp` 0..100, `read`, `apply(ele, percent)`, `save` (try/catch storage).
- `stylesheet.scss`: `@property --of1-tms-grid-row-line { syntax: '<color>'; inherits: true; initial-value: transparent; }`;
  light `color-mix(in srgb, var(--slate-5) var(--grid-row-border-alpha, 100%), transparent)`, dark dùng `--slate-6`;
  `--grid-cell-border: var(--of1-tms-grid-row-line)`. `--grid-col-border` **không đổi**.
- `VGrid.tsx`: `setContainerDiv` áp giá trị đã lưu; nghe event → áp giá trị `detail` cho mọi grid đang mount.
- `Plugin.tsx` (`FieldControl`, modal Columns Control): dòng "Row borders" + `WSlider` (0–100, bước 5) + nhãn `%` ở đầu modal.
  Dùng `WSlider` của `@of1-webui/lib` (thêm vào shim `vgrid/lib/input.ts`) — không viết `<input>` thô.
- Giả định / assumption: cài đặt áp **cho mọi bảng VGrid** trên trình duyệt (giống bản 2026-12-08), không theo từng bảng.
  EN: the setting is global per browser (same as the 2026-12-08 slider), not per grid.

## 4. Kiểm thử / Tests

- `__tests__/RowBorderOpacity.test.ts` (8 test): tên key/biến/event, đọc/clamp, `apply`, stylesheet chỉ mờ viền dòng, `@property` + 2 color-mix (light/dark).
- `CellEdges.test.tsx`: test hồi quy "cell borders" cập nhật — viền cột vẫn slate đặc, biến cũ `--grid-border-alpha` không quay lại.
- Kết quả / Results: `pnpm test:v2` 199/199, tsc 81 (= baseline), `pnpm run dev-build` ✓, `@property` có trong bundle.

## 5. Port tmsv2

Đã port theo rule đồng bộ VGrid / Ported per the VGrid sync rule: tmsv2 `ai/vgrid-row-border-opacity` `1f1470f` — `wbootstrap/grid`, key `of1-v-grid-row-border-opacity`,
property `--of1-grid-row-line`, `WSlider` từ `../../input`. vitest 532/532, tsc 28 = baseline, host build ✓ (lightningcss giữ `@property` + `color-mix`).
Ghi chú: `node_modules` tmsv2 thiếu `recharts` / `maplibre-gl` (dep mới của develop) → đã `pnpm install --frozen-lockfile` để build được.
EN: tmsv2 node_modules lacked develop's new deps; installed from the lockfile so the host build runs.

## 6. Cập nhật 2026-12-17 — mặc định 50 % + viền cột (phương án a) / Update — 50 % default + column lines (option a)

- Mặc định **50 %** (`3476427694`; tmsv2 `60efac5`).
  EN: default 50 %.
- Dev chọn **(a)**: một slider "Cell borders" làm mờ **viền dòng + viền cột trong thân bảng**; viền cột **header giữ đặc**
  (thân và header dùng chung `--grid-col-border` ở `stylesheet.scss:472/576` — làm mờ chung sẽ làm mất cạnh kéo giãn cột).
  So sánh: Excel / Sheets chỉnh gridlines chung 2 chiều; AG Grid tách `rowBorder` / `columnBorder` (phương án b, loại vì thêm 1 slider).
  EN: one "Cell borders" slider for row + body column lines; header column lines stay solid (shared variable would hide the resize edge).
- Đổi tên (chưa MR nên đổi sạch) / renamed: `RowBorderOpacity` → `CellBorderOpacity`; key `of1-tms-vgrid-cell-border-opacity`,
  biến `--grid-cell-border-alpha`, event `of1-tms-vgrid-cell-border-opacity-change`. Giá trị đã lưu dưới key cũ bị bỏ qua (→ 50 %).
- CSS: thêm `@property --of1-tms-grid-col-line` (`<color>`) → `--grid-cell-col-border`; `.cell { border-right: var(--grid-cell-col-border, var(--grid-col-border, transparent)) }`;
  `.cell-header` vẫn `var(--grid-col-border)` = `--slate-6`.
- Test: `__tests__/CellBorderOpacity.test.ts` (9 test, thêm kiểm tra thân vs header). of1-tms `f430eec122`: test:v2 200/200, tsc 81, dev-build ✓.
  tmsv2 `1a3c03c` (`--of1-grid-*`, key `of1-v-grid-cell-border-opacity`): vitest 533/533, tsc 28, host build ✓.

## 7. Cập nhật 2026-12-17 (2) — bỏ slider, chỉ bật / tắt viền / Slider dropped, show / hide only

- Dev báo cuộn list khá lag sau khi thêm CSS mờ viền. EN: the dev reported laggy scrolling with the faded borders.
- Đo (Chrome headless, 2.400 ô mount lại 60 lần × 5 vòng): style + layout **như nhau** — solid 36,6 ms · `@property` + color-mix 37,1 · color-mix chưa đăng ký 37,0 · rgba 37,8 · rgba trực tiếp 38,0 ms/lần (trong nhiễu).
  → `@property` / `color-mix` không tốn thêm chi phí style. Nghi vấn còn lại: **vẽ (paint) viền bán trong suốt** — headless `--disable-gpu` không đo được → `unverified`.
  EN: style/layout cost identical across variants; remaining suspect is painting alpha lines, not measured (`unverified`).
- Dev chọn: chỉ **hiện | ẩn**. `CellBorderOpacity` → `CellBorders` (localStorage `of1-tms-vgrid-cell-borders` = `show` | `hide`, mặc định hiện);
  ẩn = class `of1-tms-v-grid-borders-hidden` trên root → `--grid-cell-border` / `--grid-cell-col-border` = `transparent` (vẫn 1px, không xê dịch layout); viền cột header giữ.
  Viền trở lại màu slate đặc; bỏ hết `@property` / `color-mix` / `WSlider`. Checkbox `WCheckboxInput` "Cell borders" trong modal Cols.
  EN: show/hide checkbox; hidden = one root class making row + body column lines transparent; no alpha anywhere.
- of1-tms `a5f58bdd84`: test:v2 196/196, tsc 81, dev-build ✓. tmsv2 `7d45945` (`of1-v-grid-cell-borders`, `of1-v-grid-borders-hidden`): vitest 529/529, tsc 28, host build ✓.

## 8. Cập nhật 2026-12-17 (3) — độ dày thay vì ẩn / Width instead of hide

- Dev: ẩn viền làm mất ranh giới cột → không hợp lý; đổi sang **tăng / giảm độ dày**. EN: hiding removed the column boundaries; switch to line width.
- 3 mức / levels (`WRadioInput` "Cell borders" trong modal Cols): **Thin 0.5px · Normal 1px (mặc định) · Thick 2px** cho viền dòng + viền cột thân bảng (`.cell`, `.cell-tree`); viền cột header giữ 1px.
  `CellBorders` → `CellBorderWidth`; localStorage `of1-tms-vgrid-cell-border-width` (`0.5` | `1` | `2`) → `--grid-cell-border-width` trên root; màu slate đặc, không alpha.
- Giới hạn / limit: Chrome làm tròn viền < 1 device pixel lên 1 device pixel và làm tròn xuống theo device pixel
  ([CSS Backgrounds 3 — border-width snapping, `unverified` theo từng trình duyệt](https://www.w3.org/TR/css-backgrounds-3/#border-width)). Nên **Thin chỉ mảnh hơn thật trên màn HiDPI / scale ≥ 150 %**; ở 100 % / 125 % trông như 1px.
  EN: Thin is a true hairline only on HiDPI / ≥150 % scaling; at 100 % / 125 % it looks like 1px.
- Cell là `border-box` (Bootstrap) → viền dày lấy vào nội dung, chiều cao dòng không đổi. EN: border-box, so row height is unchanged.
- of1-tms `df372e268e`: test:v2 197/197, tsc 81, dev-build ✓. tmsv2 `8b26095` (`of1-v-grid-cell-border-width`): vitest 530/530, tsc 28, host build ✓.

## 9. Cập nhật 2026-12-17 (4) — mức màu đặc Light / Normal / Strong / Solid colour levels

- Dev đề nghị 0.2 / 0.5 / 1px. Đo Chrome headless (`getComputedStyle` + kích thước box) / Measured:

  | DPR | 0.2px | 0.5px | 1px |
  |---|---|---|---|
  | 1 | 1 | 1 | 1 |
  | 1.25 | 0.8 | 0.8 | 0.8 |
  | 1.5 | 0.667 | 0.667 | 0.667 |
  | 2 | 0.5 | 0.5 | 1 |

  → viền < 1 pixel màn hình bị làm tròn lên 1 pixel màn hình; 0.2 ≡ 0.5 luôn, cả 3 như nhau ở 100–150 %. "Nhạt hơn" phải đến từ **màu**.
  EN: sub-pixel widths snap to one screen pixel; lighter must come from colour.
- Dev đồng ý thử: **Light / Normal (mặc định) / Strong**, màu **đặc** (không alpha), viền 1px. `CellBorderWidth` → `CellBorderLevel`;
  localStorage `of1-tms-vgrid-cell-border-level` → class root `of1-tms-v-grid-borders-light` / `-strong` (Normal không class).
  Light: dòng `slate-4`, cột `slate-5` (dark: `#323539`, giữa slate-5 và slate-6 vì slate-4/5 là nền dòng ở dark); Strong: `slate-7`. Header giữ `--grid-col-border`.
  Assumption: bỏ lựa chọn độ dày (chỉ giữ mức màu). EN: width option dropped, colour levels only.
- of1-tms `cf8a9daae9`: test:v2 197/197, tsc 81, dev-build ✓. tmsv2 `78530dc`: vitest 530/530, tsc 28, host build ✓.
- Dev: mặc định **Light** (`2f745fecff`; tmsv2 `9ec6074`). Chưa lưu gì / giá trị lạ → Light; VGrid gắn class `-borders-light` khi mount. EN: default level is Light.
