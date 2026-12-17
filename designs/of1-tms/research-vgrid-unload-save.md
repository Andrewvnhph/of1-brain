# Research — VGrid: lưu record đã sửa khi đóng trình duyệt đột ngột

> TODO: `brainstorms/of1-tms/mchien.md` — `[+ui] Nghiên cứu cơ chế: đóng trình duyệt đột ngột mà VGrid còn rec đã sửa → push 1 event gọi save`
> Trạng thái / Status: **research done** — chưa code, chờ dev chọn phương án. EN: no code yet, waiting for dev to pick an option.
> Ngày / Date: 2026-12-10

## 1. Hiện trạng (đọc code) / Current state (from code)

| Mục | Vị trí | Ghi chú |
|---|---|---|
| Đánh dấu rec đã sửa | `webui/ui/src/vgrid/grid/model/model.tsx:26` `RecordState` (`record._state.modified / deleted / new`) | Đánh dấu trong bộ nhớ, **mất khi đóng tab**. EN: in-memory only, lost on close. |
| Lấy rec đã sửa | `ListModel.getMarkModifiedRecords()` / `getMarkDeletedRecords()` / `getModifiedRecords()` (`ListModel.tsx:161-190`) | Đã có sẵn — dùng làm nguồn "dirty". |
| Save TMSBillListV2 | `TMSBillListV2PageControl.onSave` → `onSaveRows` (`app/logistics/tms/bill/UITMSBillListPageControl.tsx:86`) → `TMSBillService.saveTMSBillModels { records }` | Chỉ chạy khi bấm **Save Rows**. Không có autosave. |
| Handler unload | grep `beforeunload / pagehide / visibilitychange / sendBeacon / keepalive` trong of1-tms + of1-webui | **Không có** chỗ nào. EN: none exist. |
| Transport HTTP | `@of1-dev01/core` `RestClient` (read-only) — `HttpBackendCall.httpCall` POST `<restBase>/rpc/private/call`, body `{version:'1.0', component, endpoint, userParams}` | Header: `Authorization: Bearer <keycloak token>` + `DATATP-COMPANY` + `X-Client-Type: web`, `credentials: "omit"`, `mode: "cors"`. `doFetch` gọi `ensureFreshToken()` (async, có thể gọi mạng) **trước** `fetch`. |

**Hệ quả quan trọng / Key consequences**

1. **`navigator.sendBeacon` KHÔNG dùng được**: không đặt được header `Authorization` / `DATATP-COMPANY`, và auth không dùng cookie (`credentials: "omit"`) → BE trả 401.
   EN: sendBeacon cannot set auth headers and auth is not cookie-based → 401.
2. **Không gọi được qua `HttpBackendCall.call()`** lúc unload: `ensureFreshToken()` là promise → trang đã bị huỷ trước khi `fetch` chạy. Phải gọi `fetch(..., { keepalive: true })` **đồng bộ** với token hiện tại.
   EN: the existing call path awaits a token refresh first; on unload we must call `fetch` synchronously with `keepalive: true`.
3. **`keepalive` giới hạn 64 KB** tổng body đang bay (mọi request keepalive của trang). 1 TMS bill JSON ~3–5 KB → khoảng 12–20 rec / lần. Quá giới hạn → `fetch` reject ngay.
   EN: 64 KB cap on in-flight keepalive bodies.
4. **CORS preflight**: dev FE `:3006` → BE `:7086` khác origin + header tuỳ chỉnh → có preflight. Chrome/Edge/Safari hỗ trợ keepalive + preflight; Firefox chỉ hỗ trợ `keepalive` từ bản 133. Prod nếu cùng origin (qua proxy) thì không có preflight → tin cậy hơn. **Cần kiểm tra thực tế.**
   EN: cross-origin keepalive needs a preflight; verify on target browsers.
5. **"Đóng đột ngột" thật sự (crash tab, kill process, mất điện, mất mạng)**: **không event nào chạy** → không cơ chế "push event" nào cứu được. Chỉ lưu nháp liên tục (localStorage/IndexedDB) hoặc autosave định kỳ mới cover.
   EN: on a real crash no event fires — only continuous drafts or periodic autosave help.

## 2. Các event trình duyệt / Browser lifecycle events

| Event | Khi nào bắn | Dùng để |
|---|---|---|
| `visibilitychange` → `hidden` | Chuyển tab, thu nhỏ, khoá máy, **và** trước khi đóng tab (bắn đáng tin nhất, kể cả mobile) | **Điểm chính để flush save** (trang còn sống nếu chỉ chuyển tab → nhận được response bình thường). |
| `pagehide` | Đóng tab / điều hướng đi / vào bfcache | Flush lần cuối (keepalive). |
| `beforeunload` | Đóng tab / reload / điều hướng (desktop; mobile không tin cậy) | **Hiện hộp "Leave site?"** khi còn dirty (`e.preventDefault()`), không tuỳ chỉnh được nội dung. Không nên gửi request ở đây (Chrome khuyến nghị dùng `pagehide`/`visibilitychange`). |
| `unload` | Đang bị Chrome loại bỏ dần | **Không dùng.** |
| React `componentWillUnmount` | Đóng màn hình trong shell (không đóng trình duyệt) | Case riêng: nhắc "có thay đổi chưa lưu" hoặc save bình thường (không cần keepalive). |

## 3. Phương án / Options

### A — Hộp xác nhận khi rời trang (beforeunload guard)
- Có rec dirty → `beforeunload` `preventDefault()` → trình duyệt hỏi "Leave site? Changes you made may not be saved".
- ✅ Đơn giản, tin cậy trên desktop, không đụng BE. ❌ Không tự save; người dùng vẫn có thể bấm Leave; không cover crash.
- EN: native "leave site?" prompt when dirty. Simple, reliable on desktop; no autosave.

### B — Flush save bằng `fetch keepalive` (đúng ý TODO "push event gọi save")
- Event chung (vd `window` CustomEvent `of1-tms-vgrid:flush`) bắn khi `visibilitychange=hidden` / `pagehide`.
- Mỗi grid đang mở đăng ký 1 handler `onFlushUnsaved(records)` (do plugin cung cấp, vd TMSBillListV2 → `saveTMSBillModels`).
- Handler gọi `fetch(url, { ...restClient.fetchConfig('POST', body), keepalive: true })` đồng bộ.
- ✅ Tự lưu khi đóng tab / chuyển tab. ❌ Best-effort: giới hạn 64 KB, token có thể hết hạn (→ 401, mất), CORS preflight, Firefox < 133; lưu dữ liệu **chưa được người dùng xác nhận** (có thể đang sửa dở / sai) — cần dev quyết định nghiệp vụ.
- EN: auto-flush via keepalive fetch; best-effort, size/token/CORS limits, and it saves data the user did not confirm.

### C — Lưu nháp local + khôi phục (draft & restore)
- Mỗi lần sửa ô (debounce ~1 s) ghi rec dirty vào `localStorage`/IndexedDB, key `of1-tms-vgrid-draft:<gridId>:<loginId>:<companyCode>`.
- Save thành công → xoá nháp. Mở lại màn hình → nếu còn nháp → hỏi "Khôi phục N dòng chưa lưu?" → áp lại vào rec (so `id`/`uikey` + `modifiedTime` để phát hiện xung đột).
- ✅ **Duy nhất cover crash / mất mạng**; không giới hạn 64 KB; người dùng vẫn chủ động bấm Save. ❌ Phức tạp hơn (merge + xung đột khi rec đã bị người khác sửa); nháp nằm trên máy (không sang máy khác).
- EN: local draft + restore prompt; only option that survives crashes.

### D — Autosave định kỳ khi idle
- Dirty + không gõ X giây (vd 30 s) → gọi save bình thường (`onSaveRows`). Thu hẹp cửa sổ mất dữ liệu; cũng là "save không cần xác nhận" như B.

## 4. Đề xuất / Recommendation

**A + C là nền, B là tuỳ chọn** (bật theo plugin) — vì B một mình không đủ tin cậy và không cover crash.
EN: A + C as the baseline, B as an opt-in per grid — B alone is unreliable and misses crashes.

Thiết kế khung (VGrid, port được sang tmsv2) / Skeleton design (VGrid level, portable to tmsv2):

```ts
// webui/ui/src/vgrid/grid/view/UnsavedGuard.ts  (mới / new)
export interface UnsavedGuardConfig {
  enable?: boolean;                       // bật guard cho grid này
  confirmOnLeave?: boolean;               // A: beforeunload prompt (mặc định true)
  draftKey?: string;                      // C: có key → lưu nháp localStorage
  onFlushUnsaved?: (records: any[], opts: { keepalive: boolean }) => void; // B: plugin tự save
  maxFlushBytes?: number;                 // B: mặc định 60_000 (< 64 KB)
}
// VGridConfig.unsaved?: UnsavedGuardConfig
```

- 1 registry toàn trang (singleton) gắn **1 lần** `visibilitychange` / `pagehide` / `beforeunload`; mỗi VGrid mount → `register(grid)`, unmount → `unregister`. Tránh mỗi grid tự gắn listener (Module Federation nhiều màn hình).
  EN: one page-wide registry owns the listeners; grids register/unregister.
- Event: registry phát `CustomEvent('of1-tms-vgrid:flush', { detail: { reason } })` → từng grid lấy `model.getModifiedRecords()` → nếu rỗng bỏ qua.
- B (TMSBillListV2): helper `keepaliveRpc(restClient, 'TMSBillService', 'saveTMSBillModels', { records })` dựng body giống `HttpBackendCall.httpCall` (`/rpc/private/call`, `{version:'1.0', component, endpoint, userParams}`) + `keepalive: true`; body > `maxFlushBytes` → bỏ, dựa vào C. Gửi bản rút gọn (bỏ field `_`-prefix UI) để tiết kiệm byte.
- Chống trùng: rec **mới** (`id` null) flush lúc `visibilitychange` rồi người dùng quay lại và bấm Save → có thể tạo 2 bản. Cần: khi response flush về (trang còn sống) → gán `id` theo `uikey` như `onSaveRows`; hoặc BE upsert theo `uikey`.
  EN: dedupe new records by `uikey` to avoid double insert.

## 5. Giả định / Assumptions

- assumption: "đóng trình duyệt đột ngột" gồm cả đóng tab/reload/tắt trình duyệt (có event) **và** crash (không event) → cần C để cover phần sau.
- assumption: phạm vi đầu tiên = `TMSBillListV2` (grid chính đang sửa inline); grid khác bật dần qua `VGridConfig.unsaved`.
- assumption: BE `TMSBillService.saveTMSBillModels` dùng lại được cho flush (không cần endpoint mới) — chưa kiểm tra optimistic lock / validate phía BE khi nhận dữ liệu sửa dở.

## 6. Câu hỏi cho dev / Open questions

1. Nghiệp vụ có chấp nhận **tự lưu dữ liệu người dùng chưa bấm Save** (B/D) không? Hay chỉ cần nhắc (A) + khôi phục nháp (C)?
   EN: is saving unconfirmed edits acceptable, or only prompt + draft restore?
2. Prod TMS FE và BE có **cùng origin** không (ảnh hưởng preflight của keepalive)?
3. Trình duyệt mục tiêu (Chrome/Edge chỉ? có Firefox < 133 không?).
4. Nếu chọn B: có cần endpoint riêng nhẹ hơn (`saveTMSBillDraft` chỉ nhận field đã đổi) để vừa 64 KB?

## 7. Bước tiếp theo nếu dev duyệt / Next steps once approved

1. OpenSpec change `vgrid-unsaved-guard` (proposal + spec + tasks).
2. TDD `UnsavedGuard` (registry, size limit, draft read/write/clear) — `pnpm test:v2`.
3. Bật cho `TMSBillListV2` + port sang tmsv2 `wbootstrap/grid/` (prefix `of1-v-grid`) theo rule đồng bộ VGrid.
4. Test tay: đóng tab, reload, chuyển tab, kill process (Task Manager) → kiểm tra nháp/khôi phục.

---

## 8. Dev chốt (2026-12-10) / Dev decision

- **A làm trước** → ✅ đã code: `VGridConfig.unsavedGuard` (opt-in), `view/UnsavedGuard.ts` (registry 1 listener `beforeunload` cho cả trang, gắn khi có grid đăng ký, gỡ khi grid cuối unmount). "Chưa lưu" = `modified || deleted` (đúng tập Save Rows gửi; dòng mới chưa sửa không tính). `TMSBillListV2` bật.
  - of1-tms `ai/vgrid-unsaved-guard` `d14786f3e6` · tmsv2 `ai/vgrid-unsaved-guard` `633bcdb` (chỉ lib, tmsv2 chưa có grid nào bật).
  - Chưa cover: đóng **màn hình trong shell** (không đóng trình duyệt) — không có `beforeunload`. EN: closing an in-app screen is not covered.
- **C thử theo hướng** key = id bảng + id rec, data = json → phân tích cách khôi phục ở §9.

## 9. Phân tích C — lưu nháp + khôi phục / Draft & restore analysis

### 9.1 Dữ liệu sẵn có / What we already have
- `config.id` ổn định (`'tms-bill-list-v2'`) → làm "id bảng".
- Search bill (`TMSBillSql.SearchTMSBill`) đã trả `version` + `modifiedTime` → **phát hiện được bản ghi đã bị người khác sửa** sau khi mình load.
- `saveTMSBillModels` **không** kiểm tra `version` (người lưu sau ghi đè) → kiểm tra xung đột phải làm ở FE lúc khôi phục.
- `FieldState.markWarning / markDanger` đã có → tô màu ô được khôi phục / xung đột.
- `TMSBillService.findTMSBillByIds` đã có → tải thêm rec không nằm trong danh sách hiện tại.

### 9.2 Key
`of1-tms-vgrid-draft:<gridId>:<companyCode>:<loginId>:<recId>`
- Thêm `companyCode` + `loginId` so với đề xuất "id bảng + id rec": máy dùng chung / đổi công ty không được khôi phục nháp của người khác. EN: add company + login so shared PCs / company switches never cross drafts.
- **Dòng mới (Add Row) chưa có `id`** (chỉ có `uikey`, `_state.newCreated`) → giai đoạn 1 **bỏ qua** (cảnh báo khi rời trang đã có A); giai đoạn 2 dùng `new-<uikey>` và khôi phục thành dòng mới.
- Tìm nháp: duyệt `localStorage` theo prefix `of1-tms-vgrid-draft:<gridId>:<company>:<login>:` (số key nhỏ, không cần index).

### 9.3 Data (json) — chỉ lưu phần khác, không lưu cả rec / store the diff, not the whole record
```json
{
  "v": 1,
  "savedAt": 1765350000000,
  "baseVersion": 12,
  "baseModifiedTime": "10/12/2026@09:15:00",
  "deleted": false,
  "fields": { "vendorId": 55, "vendorFullName": "ABC Trans", "deliveryPlan": "11/12/2026@08:00:00" },
  "base":   { "vendorId": 40, "vendorFullName": "XYZ",       "deliveryPlan": "10/12/2026@08:00:00" }
}
```
Lý do / Why:
- Nhỏ (vài trăm byte / rec thay vì 3–5 KB) → không lo quota 5 MB.
- `base` (giá trị lúc load) cho phép **gộp theo từng field** với dữ liệu mới từ server và **phát hiện xung đột** từng ô.
- Lưu cả field phụ thuộc mà handler đã set (vd đổi customer → address) vì diff tính trên toàn rec → khôi phục giá trị thô, **không chạy lại handler** (tránh áp 2 lần).
- `base` cần snapshot lúc load: shallow copy mỗi rec (bỏ key `_*`) giữ trong `Map<id, snapshot>` — 3.000 rec ≈ vài ms. So sánh field bằng `JSON.stringify` (field object / array).

### 9.4 Khi nào ghi / xoá / When to write & clear
| Thời điểm | Hành động |
|---|---|
| Sửa ô / fill-down / delete mark | debounce ~1 s → ghi diff các rec dirty (cover crash: mất tối đa ~1 s) |
| `visibilitychange=hidden`, `pagehide` | ghi ngay (localStorage đồng bộ → chạy được cả lúc đóng tab) |
| Save Rows thành công | xoá nháp các id đã lưu |
| Diff rỗng (người dùng sửa lại như cũ) | xoá nháp rec đó |
| Người dùng chọn "Bỏ" | xoá nháp |
| Quá 7 ngày (`savedAt`) | tự xoá khi load |
| `QuotaExceededError` | thông báo 1 lần, không chặn thao tác |

### 9.5 Khi load bảng — tính toán khôi phục / Restore computation on load
Sau `loadData` xong (rec đã có `_lockFields`), với mỗi nháp `d` của grid / công ty / user:

```
rec = loaded.find(r => r.id == d.id)
if (!rec)                       → NOT_IN_LIST   (bị filter ngày / search, hoặc đã xoá trên server)
else if (d.deleted)             → RESTORE_DELETE (markDeleted lại)
else for field f in d.fields:
   mine = d.fields[f]; base = d.base[f]; server = rec[f]
   if equal(server, mine)       → SAME      (đã được lưu rồi — bỏ qua)
   else if locked(rec, f)       → LOCKED    (server giờ khoá field này — bỏ qua, báo)
   else if equal(server, base)  → APPLY     (server chưa đổi field này → áp của mình)
   else                         → CONFLICT  (server đã đổi khác cả base lẫn mine)
Shortcut: rec.version == d.baseVersion → không thể CONFLICT, mọi field khác SAME là APPLY.
Rec mà mọi field đều SAME → xoá nháp im lặng (không hỏi).
```

Áp dụng / Apply:
- `APPLY` → `rec[f] = mine`, `FieldState(f).markWarning()` (ô vàng = khôi phục), `markModified()`.
- `CONFLICT` → **mặc định giữ server**, `markDanger()` (ô đỏ) + tooltip "của bạn: X / server: Y"; người dùng chọn "Dùng của tôi" từng ô hoặc tất cả.
- Sau khi áp: chạy lại `computeRecord` (tính lại `_lockFields`), `forceUpdateView`.
- **Không tự lưu**: rec khôi phục ở trạng thái chưa lưu → A vẫn bảo vệ → người dùng xem rồi bấm **Save Rows**.
- `NOT_IN_LIST` → giữ nháp, nút "Tải N dòng này" (`findTMSBillByIds`) → thêm vào danh sách rồi chạy lại cùng thuật toán; nếu server không còn rec → báo "đã bị xoá", xoá nháp.

### 9.6 Thông báo / Notification UX
Sau load, nếu còn nháp (trừ loại SAME):
> "Có **N dòng chưa lưu** từ lần trước (lúc 09:42 10/12). **A** dòng khôi phục được, **C** ô bị người khác sửa, **M** dòng không có trong danh sách hiện tại."
> **[Khôi phục]** · **[Để sau]** (giữ nháp, hỏi lại lần load sau) · **[Bỏ]** (xoá nháp)

Dùng `bs.dialogConfirm`/modal của TMS (không raw HTML); toast thành công qua `appContext.addOSNotification`.

### 9.7 Rủi ro / Risks
- **Nhiều tab cùng grid**: tab 2 load trong khi tab 1 còn đang sửa → tab 2 sẽ "khôi phục" nháp đang sống của tab 1. Giảm thiểu (giai đoạn 2): nháp kèm `tabId`, mỗi tab ghi heartbeat `of1-tms-vgrid-tab:<tabId>` 5 s/lần → bỏ qua nháp của tab còn sống.
- **Dữ liệu nằm trên máy** (không mã hoá): nên xoá nháp khi logout (cần hook logout của shell — **chưa biết điểm gắn**, xem open question).
- Field phụ thuộc server (giá tính lại khi save) có thể lệch → vẫn qua Save Rows / validate BE như bình thường.

### 9.8 Câu hỏi cho dev / Open questions (C)
1. Giai đoạn 1 bỏ qua dòng mới chưa có `id` — được không? EN: OK to skip id-less new rows in phase 1?
2. CONFLICT mặc định giữ server (an toàn) — đồng ý? EN: default to server value on conflict?
3. Hạn nháp 7 ngày? Xoá khi logout?
4. Chỉ `TMSBillListV2` trước, rồi mở rộng bằng `VGridConfig.unsavedGuard = { draft: true }`?

---

## 10. Dev chốt §9.8 (2026-12-10) + phân tích thêm câu 2 (xung đột)

- **1 ✅** Giai đoạn 1 bỏ qua dòng mới chưa có `id`.
- **3 ✅** Nháp hết hạn 7 ngày; xoá khi logout.
- **4 ✅** Làm `TMSBillListV2` trước, mở rộng qua `VGridConfig.unsavedGuard = { draft: true }`.
- **2 ⏳** Phân tích thêm ↓.

### 10.1 Sự thật từ code / Facts from code
| # | Fact | Nguồn | Ảnh hưởng tới xung đột |
|---|---|---|---|
| F1 | `saveTMSBillModels` load bill từ DB rồi `sel.mergeToTMSBill(bill)` chép **toàn bộ field** của model lên entity, **không** check `version` | `TMSBillLogic.java:526`, `TMSBillModel.java:206` | Save hiện tại = **người lưu sau ghi đè cả rec** (lost update). Nháp để lâu (giờ / ngày) → khả năng ghi đè người khác **cao hơn nhiều** so với save thường. |
| F2 | Ngoài người dùng, bill còn được ghi bởi: BFSOne sync (`TMSBillBFSOneLogic`, `BFSOneApiLogic`), webhook (`TMSBillWebhookPlugin`, `OF1TMSBillWebhookPlugin`, `GoertekDDWebhookPlugin`), Ops / trip tracking (`TMSOperationsLogic`, `VehicleTripGoodsTracking*Logic`), House bill (`TMSHouseBillLogic`) | grep `saveTMSBill(` | Xung đột không chỉ do người khác — **hệ thống** cũng đổi dữ liệu (số HBL, trạng thái, xe…). Khôi phục "của tôi" mù quáng sẽ **xoá kết quả sync**. |
| F3 | Search trả `version`, `modified_time`, `modified_by` — **chỉ của bảng `lgc_tms_bill`** | `TMSBillSql.groovy:189-216` | Field ghép từ bảng khác (xe / tracking, house bill, fee) đổi **không tăng `version` bill** → **không được** dùng `version` làm shortcut "không xung đột". Phải so từng field. `modified_by` dùng để hiển thị "ai sửa". |
| F4 | Rec mang **cờ lệnh** cho BE: `updateHouseBill`, `updateContainerNo`, `updatePaymentTracking`, `editHwbNo`, `updateVehicleInfo`, `updateFee`, `log` (hwbNo → `bfsHawbStatus = MANUAL`) | `TMSBillRecordConfigV2.tsx`, `TMSBillLogic.java` | Cờ không phải dữ liệu → **không so xung đột**, nhưng phải **đi theo nhóm** field sinh ra nó: nhóm bị bỏ → bỏ cờ (vd không để `log.hwbNo` đánh dấu MANUAL khi giá trị hwbNo là của server). |
| F5 | 1 lần sửa ô có thể đổi **nhiều field** (chọn customer → `customerId` + `customerFullName` + địa chỉ…; chọn xe → biển số + loại xe…) | handler `onInputChange` trong config V2 | Giải xung đột **từng ô** có thể ra rec lai (id của tôi + tên của server) → **sai dữ liệu**. Đơn vị giải phải là **nhóm field cùng 1 lần sửa**. |

→ Bản đề xuất §9.5 cần sửa 2 chỗ: (a) bỏ shortcut `version` (F3); (b) đơn vị xung đột = **nhóm sửa** thay vì từng ô (F5).
EN: fix §9.5 — drop the version shortcut, and resolve per edit-group, not per cell.

### 10.2 Các phương án xử lý / Options
| Phương án | Mô tả | ✅ | ❌ |
|---|---|---|---|
| **P1 — Server thắng (tự động)** | Nhóm xung đột bỏ, chỉ áp nhóm không xung đột; ô đỏ + tooltip "bạn đã nhập X" | An toàn, không đè người khác / kết quả sync | Người dùng mất phần sửa nếu không để ý tooltip |
| **P2 — Của tôi thắng (tự động)** | Áp hết, giống save hiện tại | Đơn giản, không mất công sửa | Đè âm thầm sửa của người khác + **đè kết quả BFSOne / webhook** (F2) — dữ liệu sai khó phát hiện |
| **P3 — Hỏi theo rec** | Rec có xung đột → chọn cả rec "của tôi" / "server" | UI đơn giản | Mất phần không xung đột của bên bị chọn bỏ; 1 rec thường chỉ xung đột 1–2 nhóm |
| **P4 — Bảng đối chiếu theo nhóm (đề xuất)** | Không xung đột → áp tự động. Xung đột → modal "Đối chiếu": mỗi dòng = 1 nhóm: File No · Cột · Lúc bạn mở (`base`) · Của bạn · Hiện tại (bởi `modifiedBy`, lúc `modifiedTime`) · chọn **[Của tôi] / [Server]**, mặc định **Server**; nút "Tất cả của tôi" / "Tất cả server" | Không mất dữ liệu, không đè mù, người dùng quyết; mặc định an toàn | Cần UI modal + ghi nhóm sửa lúc lưu nháp |

### 10.3 Đề xuất / Recommendation — **P4, mặc định Server**
Lý do / Why:
- Khôi phục xảy ra **sau khi đã mất phiên** (có thể sau vài giờ, ngày) → dữ liệu server mới hơn và có thể đến từ hệ thống (F2). Mặc định Server = không làm hỏng gì nếu người dùng bấm vội; phần của họ vẫn hiện để chọn lại.
  EN: restore happens long after; server may hold system-sync results. Defaulting to server is safe; the user's values stay visible to re-pick.
- Nhóm không xung đột (đa số) vẫn tự áp → không bắt người dùng làm thừa.

Quy tắc chi tiết / Detailed rules:
1. **Ghi nhóm khi lưu nháp**: mỗi lần commit 1 ô, VGrid chụp rec trước handler, so sau handler → các field đổi = 1 nhóm `{ id, fields: [...] }` (gộp nhóm nếu trùng field). Nháp lưu `groups` (§9.3 thêm field `groups`). Cờ lệnh (F4) gắn vào nhóm sinh ra nó.
2. **So từng nhóm**: nhóm = SAME nếu mọi field server = mine; APPLY nếu mọi field server = base; còn lại CONFLICT (chỉ cần 1 field lệch). So sánh sau khi **chuẩn hoá** (date về cùng format, số `"1"` = `1`, `null` = `""` = `undefined`) để tránh xung đột giả.
3. **LOCKED** (field nay bị `_lockFields` khoá, hoặc bill `storageState` ≠ ACTIVE) → bỏ, báo, không cho chọn "Của tôi".
4. **Nháp "xoá dòng"** (`deleted`): nếu server đã đổi bất kỳ field nào kể từ `base` → coi là CONFLICT (hỏi), không tự đánh dấu xoá lại.
5. Chọn **Server** cho nhóm → bỏ field + cờ lệnh của nhóm đó khỏi rec. Chọn **Của tôi** → áp field + cờ, ô vàng.
6. Sau đối chiếu: rec vẫn **chưa lưu** → người dùng bấm Save Rows (A vẫn bảo vệ).
7. Ngoài phạm vi C nhưng nên làm (finding): save thường (F1) cũng bị lost update. Có thể thêm check `version` ở `saveTMSBillModels` (gửi kèm `version`, lệch → trả danh sách xung đột) — **TODO riêng**, đụng BE of1-tms. EN: plain Save also has lost updates; an optimistic `version` check in BE is a separate TODO.

### 10.4 Ví dụ / Example
Bạn mở lúc 09:00 (base), sửa rồi tab crash. 10:30 mở lại; giữa chừng BFSOne sync đổi `hwbNo`, đồng nghiệp đổi `vendor`:

| Nhóm | base | của bạn | server 10:30 | Kết quả |
|---|---|---|---|---|
| `deliveryPlan` | 10/12 08:00 | 11/12 08:00 | 10/12 08:00 | APPLY (vàng) |
| `vendorId` + `vendorFullName` | 40 · XYZ | 55 · ABC | 61 · DEF (bởi `ops.lan` 10:05) | CONFLICT → mặc định **DEF** (đỏ), chọn được ABC |
| `hwbNo` + cờ `log.hwbNo` | — | HB-01 | HB-02 (bởi `system` 09:40) | CONFLICT → mặc định **HB-02**, cờ `log.hwbNo` bị bỏ |

---

## 11. Phương án P5 (dev đề xuất, 2026-12-10) — Popup TMSBillListV2 chứa các rec nháp

> Dev: "Popup lên 1 TMSBillListV2 và đưa các rec vào bảng này. Nếu người dùng save lại thì ghi đè lên dữ liệu ở server. Nhược điểm là không nhìn được dữ liệu hiện tại là gì."

### 11.1 Đánh giá / Assessment
| | P5 nguyên bản | Ghi chú |
|---|---|---|
| ✅ Tái sử dụng | Dùng lại nguyên TMSBillListV2 (sửa ô, fill-down, lock, Save Rows, guard A) — gần như không có UI mới | rẻ hơn P4 nhiều (P4 cần modal đối chiếu + ghi nhóm sửa) |
| ✅ Không phụ thuộc filter | Popup tải theo `ids` → hết case NOT_IN_LIST | `TMSBillSql.SearchTMSBill` có sẵn `AND_FILTER_BY_PARAM("id", "ids")` → cùng dạng rec với bảng |
| ✅ Người dùng chủ động | Xem lại, sửa tiếp, bỏ dòng, rồi Save | không có quyết định tự động |
| ❌ Không thấy dữ liệu hiện tại | (dev đã nêu) | giảm được — §11.2 |
| ❌❌ **Nguy hiểm nếu đưa cả rec nháp vào** | Save ghi đè **toàn bộ field** (F1) → nếu rec trong popup là bản chụp cũ, mọi field người khác / BFSOne / webhook đã đổi sau đó (kể cả field mình **không hề sửa**) bị trả về giá trị cũ | đây là rủi ro lớn hơn nhược điểm dev nêu |

### 11.2 Đề xuất P5' — giữ ý tưởng popup, sửa 2 điểm / Recommendation
1. **Rec trong popup = rec mới nhất từ server + chỉ áp các field mình đã sửa** (nháp vẫn lưu dạng diff `{fields, base}` §9.3, không lưu cả rec).
   - Tải: `searchTMSBills({ ids })` → `rec[f] = draft.fields[f]` cho từng field đã sửa → `markModified()`.
   - Save chỉ ghi đè **những field mình đã sửa**; field khác giữ giá trị server mới nhất → không phá kết quả sync.
   - Cờ lệnh (`updateHouseBill`, `log.hwbNo`, `updateContainerNo`…) áp cùng field sinh ra nó (F4). Không cần ghi "nhóm sửa" như P4 vì tất cả field của mình đều được áp.
   EN: popup rows = fresh server rows + only my changed fields, so Save overwrites only what I edited.
2. **Giải nhược điểm "không thấy dữ liệu hiện tại"**: so `server` / `base` / `mine` từng field (§9.5, bỏ shortcut version — F3) và đánh dấu ngay trong ô:
   | Trạng thái | Ô | Tooltip (`field.customTooltip`, đã có) |
   |---|---|---|
   | Mình sửa, server không đổi | 🟨 vàng (`markWarning`) | "Lúc bạn mở: X" |
   | Mình sửa, **server cũng đã đổi** (xung đột) | 🟥 đỏ (`markDanger`) | "Server hiện tại: Y — `modifiedBy` lúc `modifiedTime` · Lúc bạn mở: X" |
   | Field bị khoá (`_lockFields`) / bill đã archive | không áp, ⬜ xám | "Đã bị khoá — giá trị của bạn: Z" |
   - Thanh trên popup: "N dòng · **C ô xung đột**" + nút **"Dùng giá trị server cho ô đỏ"** (trả các ô xung đột về server, gỡ cờ lệnh tương ứng).
   - Mặc định trong popup = **của tôi** (đúng ý dev: Save là ghi đè), nhưng ô đỏ buộc người dùng nhìn thấy trước khi Save.
   EN: mark cells yellow (mine) / red (server changed too, tooltip shows current value + who/when); one button reverts red cells to server.

### 11.3 Luồng / Flow
```
TMSBillListV2 load xong
  └─ có nháp (grid + company + login, < 7 ngày, có id)?
       └─ toast/confirm: "Có N dòng chưa lưu từ lần trước (09:42 10/12)"  [Mở] [Để sau] [Bỏ]
            └─ [Mở] → createPopupPage('tms-bill-draft-restore', size 'xl')
                 TMSBillListV2 (config id 'tms-bill-list-v2-restore', unsavedGuard: { draft: true }, cùng draft key với bảng chính)
                 loadData = searchTMSBills({ ids }) → áp diff → đánh dấu vàng / đỏ / xám
                 ├─ rec nháp "xoá" → hiện dòng có dấu xoá (người dùng bỏ dấu được)
                 ├─ id không còn trên server → báo "đã bị xoá", xoá nháp
                 ├─ Save Rows (onSaveRows như bảng chính) → thành công: xoá nháp các id đã lưu
                 └─ đóng popup → bảng chính reloadData(); nháp chưa lưu vẫn giữ (hỏi lại lần sau)
```
- Popup dùng **cùng draft key** với bảng chính → sửa tiếp trong popup vẫn được lưu nháp (crash lần nữa vẫn còn).
- Trong lúc popup mở, bảng chính **không** áp nháp (tránh 2 nơi cùng sửa 1 rec).

### 11.4 So sánh / Comparison
| | P4 (modal đối chiếu) | P5 nguyên bản | **P5' (đề xuất)** |
|---|---|---|---|
| Công sức | cao (modal mới + nhóm sửa) | thấp | thấp–vừa (popup + đánh dấu ô) |
| Thấy dữ liệu server | ✅ cột riêng | ❌ | ✅ ô đỏ + tooltip |
| Đè field không sửa | không | **có** (nếu đưa cả rec cũ) | không |
| Đè field xung đột | chỉ khi chọn | có, không biết | có, **thấy trước** (ô đỏ) + nút trả về server |
| Rec ngoài filter | cần tải thêm | ✅ | ✅ |

### 11.5 Cần kiểm tra khi code / To verify while coding
- `searchTMSBills({ ids })`: filter ngày / data scope mặc định có loại mất rec không (`ids` đã tắt `isOwner`).
- Tooltip: `field.customTooltip` có nhận được trạng thái theo từng ô (đọc `_draftInfo[f]` gắn trên rec).

---

## 12. Ước lượng chi phí code P5' (2026-12-10) / Cost estimate

Khảo sát thêm / Extra findings:
- `FieldState.markColor` (`markWarning / markDanger`) **chưa được vẽ** ở ô nào trong `vgrid/grid/view` → phải thêm class CSS ô vàng / đỏ / xám (thay đổi VGrid, port tmsv2).
- `field.customTooltip` là **theo cột**, không theo ô → cần 1 tooltip chung cấp VGrid đọc `_draftInfo[field]` trên rec.
- `context.cellListeners` đã có (TableDataCell gọi khi sửa ô) → điểm gắn ghi nháp, không phải sửa editor.
- `TMSBillListV2Plugin.loadData` dùng `searchParams` → chế độ popup chỉ cần truyền `ids`.

| # | Hạng mục | Nơi | Code (LOC) | Test | Ghi chú |
|---|---|---|---|---|---|
| 1 | `DraftStore`: key, đọc / ghi / xoá, quét prefix, hạn 7 ngày, bắt quota, so sánh chuẩn hoá | VGrid lib (port) | ~150 | ~20 | thuần TS, dễ test |
| 2 | Ghi nháp: snapshot `base` lúc load, `cellListeners` debounce 1 s, flush `pagehide` / `visibilitychange`, xoá sau Save thành công; `unsavedGuard: boolean \| { draft }` | VGrid lib (port) + `onSaveRows` | ~120 | ~10 | |
| 3 | Thuật toán khôi phục: rec server + diff → mine / conflict / locked, cờ lệnh, dòng xoá, id mất | VGrid lib (port) | ~120 | ~20 | thuần TS |
| 4 | Vẽ ô vàng / đỏ / xám + tooltip theo ô | VGrid lib (port) | ~60 + CSS | ~5 | |
| 5 | TMSBillListV2: hỏi lúc load [Mở / Để sau / Bỏ], popup chế độ restore (load `ids`), thanh "N dòng · C xung đột" + nút "Dùng server cho ô đỏ", đóng popup → reload bảng chính | of1-tms app | ~200 | ~8 | không port (tmsv2 chưa có TMSBillListV2) |
| 6 | Xoá nháp khi logout | ? | ~20 | — | **rủi ro**: điểm logout có thể nằm ở of1-webui / core (read-only) → phương án dự phòng: xoá nháp khác `loginId` lúc load |
| 7 | Port tmsv2 (mục 1–4) + OpenSpec + review | | ~(1–4) | vitest | |
| | **Tổng** | | **~650–700** | **~60–65 test** | |

Thời gian / Time:
| Giai đoạn | Nội dung | AI làm | Dev test tay + review |
|---|---|---|---|
| **C1** (cốt lõi) | mục 1, 2, 3, 5 (popup áp "của tôi", chưa tô màu) | ~0,5–1 ngày | ~0,5 ngày |
| **C2** | mục 4 + thanh xung đột + nút "Dùng server" | ~0,5 ngày | ~0,5 ngày |
| **C3** (sau) | logout, nhiều tab (heartbeat) | ~0,5 ngày | — |
| | **C1 + C2** | **~1–1,5 ngày** | **~1 ngày** |

So với P5 nguyên bản (lưu cả rec, không tô màu): ~400 LOC, ~0,5–0,75 ngày — rẻ hơn ~40% nhưng có lỗi đè field không sửa (§11.1). Phần "rec mới + chỉ áp field đã sửa" chỉ thêm ~50 LOC → **không nên bỏ**; phần có thể hoãn là C2 (tô màu).
EN: C1+C2 ≈ 650–700 LOC, 1–1.5 AI days + ~1 dev day. Raw P5 is ~40% cheaper but overwrites untouched fields; the fresh-row fix costs only ~50 LOC. C2 (colouring) is the part that can wait.
