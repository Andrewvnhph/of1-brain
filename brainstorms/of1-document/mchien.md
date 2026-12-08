# of1-document · mchien — TODO cá nhân

> Brainstorm file của **mchien** (`196phamminhchien`). Mỗi TODO phải ghi rõ **scope ảnh hưởng** để AI load đúng grounding.
> Convention + HARD SAFETY RULE (write/read-only scope) + rules xem `./CLAUDE.md`.

## Format TODO

```
- [ ] [<scope>] <nội dung ngắn gọn, 1 ý>
```

- `<scope>` ∈ `{xlsx, docx, pdf, img, s3, accounting, inv, fee, tms, receipt, overview}`
- Multi scope → `[xlsx,s3]`
- UI touch → thêm tag `[+ui]`

## TODO (dev)

- [x] [build,security,db] Kiểm tra of1-document: (1) Liquibase integration — `@Primary` datasource + master changelog + changeset `document_log` test table; (2) YAML move thông tin nhạy cảm qua `${env.*}` vars; (3) Build.gradle — centralize dep versions + add Nexus repo + clean gradle.properties; (4) Fix release packaging — add `opencsv` + `commons-text` transitive deps cho Liquibase runtime ✅ `ai/liquibase-integration` commit `25e60e4657`
- [x] [+ui,xlsx,s3] Replace Office Online Viewer (`view.officeapps.live.com`) bằng self-host xlsx viewer. Research stack final: ExcelJS parse style + SheetJS SSF format number + custom React renderer. Fidelity ~90% Excel (font/fill/border/alignment/numFmt/column widths/row heights/merged cells). Features: multi-sheet tabs, zoom 25%-400% + Ctrl+wheel, drag range selection + auto-scroll ra ngoài edges, Ctrl+C copy range (text/html + text/plain TSV paste Excel giữ format), Download file xlsx gốc. Prototype Univer presets rollback do kéo `@grpc/grpc-js` + `moment` server-side vào bundle. S3DocumentView swap SPREADSHEET_EXT branch dùng `UIXlsxViewer`. Status: merged qua PR, branch `ai/xlsx-viewer` + `ai/xlsx-download` đã cleanup local
- [ ] [+ui,xlsx,docx,s3] `S3DocumentView` thêm **toggle 2 option chọn viewer** cho các file office. Current logic: `SPREADSHEET_EXT ⊂ supportedOfficeExt` → cells xlsx/xls/csv/ods thuộc **cả 2 set** nhưng branch `if-else` chỉ dùng `UIXlsxViewer`. **Yêu cầu**: thêm select/toggle UI để user chọn runtime:
    - **Option A — Office Online** (`view.officeapps.live.com`, DEFAULT priority, fidelity ~99% khi work; stuck "fetching your file" khi fail)
    - **Option B — Self-host** (`UIXlsxViewer` cho spreadsheet, fallback native `<object>`/`<iframe>` cho docx/pptx; fidelity ~90% xlsx + 0% docx/pptx)
    
    **File-type matrix**:
    | Ext | Chỉ trong set nào | Toggle hiển thị? | Default |
    |---|---|---|---|
    | xlsx / xls / csv / ods | SPREADSHEET + supportedOffice | ✅ 2 options | Office Online |
    | docx / doc / rtf / odt | supportedOffice | ❌ chỉ Office Online (chưa có self-host) | Office Online |
    | pptx / ppt / odp | supportedOffice | ❌ chỉ Office Online | Office Online |
    
    **UX**: dropdown/radio ở header `DocumentView` khi mở file office; remember chọn qua `storage.diskPut('document-viewer-pref', 'office-online' | 'self-host')` để persist giữa sessions. Fallback khi Office Online stuck: nút "Switch to self-host" visible sau N giây loading.
- [x] [s3,tms] Viết unit test cho client gọi DMS ingest API `POST /api/integrations/ingest` (multipart `files` + `folder_path`/`external_ref`/`business_reference`/`metadata`, header `X-Api-Key`); fixture = 8 PDF copy vào `module/document/src/test/resources/ingest/`; staging `https://dms-stg.fr8one.xyz/`
- [x] [+ui,pdf,inv] `DocumentList` thêm nút **DMS Request IE** (`onBatchDMSRequestIE`) cạnh `Request IE` → `DocumentService.batchDMSRequestDocumentIE` → `DocumentIELogic` (viết thẳng trong logic, không qua groovy script): upload PDF lên DMS / lấy kết quả OCR → `DocInvoice`
- [x] [pdf,inv] Tách `batchDMSRequestDocumentIE` thành 2 tiến trình: (1) ingest — 1 call API cho tất cả file, push đè không tra trước; (2) poll `findNodesByExternalRef` 5s/lần tới khi có kết quả, tối đa 120s, không block nhau
- [x] [pdf,inv,+ui] `batchDMSRequestDocumentIE` nhận thêm `docSetId`; `external_ref` tính theo docSetId
- [x] [pdf,inv,+ui] Thêm function poll thủ công qua giao diện (nút DMS Sync Result)
- [x] [pdf,inv] Chỉ node status `waiting_verify` | `verified` mới có dữ liệu → applyNode
- [x] [pdf,inv] Follow đủ 8 status DMS: pending/classifying/classified/extracting (đang xử lý) · waiting_verify/verified (có dữ liệu) · classify_failed/extract_failed (lỗi, xem error)
- [x] [pdf,inv,notify] Gửi thông báo kết quả DMS IE qua mail — port logic sendMail của of1-tms sang of1-document
- [x] [pdf,inv,notify] POLL timeout theo số document (5s/doc); hết giờ các doc chưa tới trạng thái cuối → mail báo user thao tác tay
- [x] [pdf,inv] `dms.ingest` tối đa 10 file / 1 lần gọi

## Summary (AI)
<!-- AI điền ngay dưới TODO sau khi chạy pipeline. Dev không sửa tay. -->

| TODO | scope | design | openspecs | code | review | status |
|---|---|---|---|---|---|---|
| Liquibase integration + credential cleanup + gradle centralize + fix opencsv | `build,security,db` | `../designs/of1-document/liquibase-integration.md` | — | branch `ai/liquibase-integration` · HEAD `25e60e4657` · 12 commits: `DocumentJpaConfiguration @Primary` + changelog XML + changeset SQL + `addon-document-config.yaml` Liquibase config + credential move `${env.*}` + gradle centralize + Nexus repo + `release/build.gradle` add `opencsv:5.9` + `commons-text:1.11.0` + env.sh template + tools.sh remove of1-platform | Liquibase Run:0 Previously run:1 ✓ server startup clean | ✅ **merged → develop** |
| Xlsx readonly viewer thay Office Online | `+ui,xlsx,s3` | — (incremental, inline doc trong `webui/document/src/app/document/xlsx/README.md`) | — | branch `ai/xlsx-viewer` merged qua develop · HEAD `cf4b53e5` khi merge · 20+ commits iterate (SheetJS→ExcelJS swap, SSF numFmt, zoom + wheel, range selection + autoscroll, copy clipboard, download, Univer prototype rollback) · `webui/document/package.json` thêm `exceljs 4.4.0` + giữ `xlsx 0.18.5` · `S3DocumentView.tsx` swap SPREADSHEET_EXT branch | manual verified | ✅ **merged → develop** · local branches cleaned |
| DMS ingest client + unit test | `s3,tms` | — (nhỏ, inline) | — | of1-document branch `ai/dms-ingest-client` (chưa commit) · `module/document/src/main/java/net/datatp/module/document/ingest/` (`DocumentIngestClient` + `findNodesByExternalRef` → `GET /api/integrations/nodes?external_ref=`, `IngestFile`, `IngestResponse`, `IngestNode`, `DocInvoiceNodeMapper` node → `DocInvoice`) · test `DocumentIngestClientUnitTest` viết theo mẫu `DocumentHttpServiceClientUnitTest` (gọi thật staging `https://dms-stg.fr8one.xyz`, key từ env `INGEST_API_KEY`, dump response) · 8 PDF `src/test/resources/ingest/` | lookup test ✓ staging (external_ref=1 → 8 nodes; not found → 404 → list rỗng; 8 node → `DocInvoice` đủ [11/11] field) · assumption: shape `IngestResponse` chưa xác nhận | ⏳ chờ dev chạy + commit |
| DMS Request IE button + service/logic | `+ui,pdf,inv` | — (inline) | — | branch `ai/dms-ingest-client` (chưa commit) · FE `DocumentList.tsx` nút `DMS Request IE` + `onBatchDMSRequestIE` (reuse `UIConfirmMessage`) · `DocumentService.batchDMSRequestDocumentIE` · `DocumentIELogic.batchDMSRequestDocumentIE` idempotent (chưa có node → upload S3 PDF; có fields → `DocInvoiceNodeMapper` → replace `DocInvoice` + code + AutoIE Done) · `external_ref=OF1DOC-<companyId>-<docId>` · config `datatp.document.dms.url/api-key` ← `-Denv.dms.*` · `DocInvoiceIEPlugin.getDocumentCode/setProcessStatus` → public | BE compile ✓ · FE chưa type-check (thiếu node_modules) · chưa chạy trên server | ⏳ chờ dev test |
| Tách DMS IE thành ingest + poll | `pdf,inv` | — (inline) | — | `DocumentDMSIELogic` (bean riêng; `DocumentIELogic` revert về gốc): (1) `ingestDocuments` 1 call `POST /ingest`, `external_ref=OF1DOC-<companyId>-<ts>` per batch, upload name `<docId>__<name>`, task AutoIE `DMS[Processing]`; (2) `schedulePollResult` sau commit, `ScheduledExecutorService` 5s/tick, max 120s, mỗi doc 1 `TransactionTemplate`, timeout → `DMS[Timeout]` · test `DocumentDMSIELogicUnitTest` | 3/3 ✓ + regression ✓ · chưa chạy trên server | ⏳ chờ dev test |
| DMS IE theo docSetId | `pdf,inv,+ui` | — (inline) | — | `batchDMSRequestDocumentIE(client, company, docSetId, ids)` · `external_ref=OF1DOCSET-<companyId>-<docSetId>` · folder `OF1-DOCUMENT/<companyId>/<yyyyMMdd>/<docSetId>` (ngày ingest, giờ VN), business_ref `DOCSET-<docSetId>` · `metadata.of1_batch_id` + poll lọc `isOfBatch` (tránh lấy node cũ cùng external_ref) · FE truyền `params={{docSetId}}` qua `UIConfirmMessage` · assumption: DMS echo `metadata` lên node của lần push đè | 5/5 ✓ · compile ✓ · chưa chạy server | ⏳ chờ dev test |
| DMS poll thủ công | `pdf,inv,+ui` | — (inline) | — | FE nút `DMS Sync Result` (`onSyncDMSResult`, reuse `UIConfirmMessage` + `params.docSetId`) · `DocumentService.syncDMSDocumentIE` (không @Transactional) → `DocumentDMSIELogic.syncDMSDocumentIE`: 1 vòng `pollOnce(batchId=null)` — không lọc batch, lấy node mới nhất/doc · `pollOnce` trả `PollResult` (mapped/processing/notFound/dmsError/failed) · TransactionTemplate `REQUIRES_NEW` | compile ✓ · tests ✓ · chưa chạy server | ⏳ chờ dev test |
| applyNode theo status | `pdf,inv` | — | — | `DocumentDMSIELogic.hasData` = status ∈ {`waiting_verify`,`verified`} (không phân biệt hoa thường) thay cho check `fields` không rỗng; `error != null` vẫn đi nhánh dmsError; status khác → processing · test `test_has_data_only_waiting_verify_or_verified` | 6/6 ✓ | ⏳ chờ dev test |
| DMS status đầy đủ | `pdf,inv` | — | — | enum `ingest/DmsNodeStatus` (8 status → Phase PROCESSING/DATA/FAILED) · `DocumentDMSIELogic.phaseOf` ưu tiên: waiting_verify|verified → DATA (luôn apply) > *_failed hoặc có error → FAILED > còn lại → PROCESSING · applyNode lỗi ghi `DMS <status>: <error>` + task `DMS[Error]` · status lạ → processing + log warn · test `test_status_phases`, `test_dms_node_status_of` | 7/7 ✓ | ⏳ chờ dev test |
| DMS IE notify mail | `pdf,inv,notify` | — | — | `mail/DocumentMailLogic` port từ of1-tms (`PlatformRPCService.sendMail` + `TMSOperationMailLogic.sendMail`): `AccountService.getAccountById` → `MailService.sendMail` → `CommunicationMessageService.saveMessage`, không throw · `DocumentDMSIELogic.PollJob` cộng dồn `PollResult`, khi done/timeout → `notifyResult` gửi 1 mail tổng hợp cho người request (`client.getAccountId()`) · `buildResultMail` (subject + sections Mapped/DMS error/Failed/Timeout) · tests `test_build_result_mail_*`, `test_to_mail_request` | 10/10 ✓ · chưa gửi mail thật | ⏳ chờ dev test |
| Poll timeout theo số doc | `pdf,inv,notify` | — | — | `POLL_TIMEOUT_PER_DOC_MS=5s`, `pollTimeoutMs(n)=max(60s, n×5s)` (tối thiểu 60s) thay `POLL_TIMEOUT_MS=120s` · `PollResult.lastStatus` (status DMS cuối / `not_found`) · mail: section `⚠ Chưa xử lý xong sau Ns — vui lòng thao tác tay` kèm status từng doc, subject `(N cần thao tác tay)` · notification ingest báo số giây timeout · tests `test_poll_timeout_per_doc`, `test_build_result_mail_*` | 12/12 ✓ | ⏳ chờ dev test |
| DMS IE skip theo type | `pdf,inv` | — | — | `DocumentDMSIELogic.skipReason(doc)`: chỉ bỏ qua non-PDF hoặc `type = "Unknown"` (type gán lúc upload, chưa phân loại); mọi type khác kể cả blank/receipt đều ingest (trước: chỉ nhận blank/`invoice`) · test `test_skip_reason_type` | 15/15 ✓ | ⏳ chờ dev test |
| Ingest chunk ≤10 file | `pdf,inv` | — | — | `DocumentIngestClient.MAX_FILES_PER_CALL=10` + guard IAE >10 · `DocumentDMSIELogic.ingestDocuments` chia `chunk(accepted, 10)`, mỗi chunk 1 call, chung external_ref + batch_id (metadata thêm `chunk i/n`), đọc S3 theo chunk, chunk lỗi → `IngestBatch.failed` không chặn chunk khác · notification thêm `ingest failed N` (`params.failed` → FE warning) · tests `test_chunk_max_10_files`, `test_ingest_client_rejects_more_than_10_files` | 14/14 ✓ | ⏳ chờ dev test |
