## 1. Setup
- [ ] 1.1 of1-tms: nhánh `ai/vgrid-active-cell-editor` off `develop` (hoặc stack trên `ai/vgrid-footer-filter-counts` nếu chưa merge); `git branch --show-current` ≠ develop trước commit
- [ ] 1.2 Đo baseline (dev, :3006): số input trong `.grid-all-container`, cảm nhận cuộn với 3.000 bill

## 2. VGrid core — logic (TDD, `webui/ui/src/vgrid/grid/view/`)
- [ ] 2.1 RED `ActiveEditor.test.ts`: `shouldMountEditor` (always / active / locked / editor disabled / boolean), `ActiveCellTracker` (activate → previous, clear, isActive), `cellKey` = khoá `registerCell`
- [ ] 2.2 GREEN `ActiveEditor.ts`
- [ ] 2.3 `IVGrid.tsx`: `RecordConfig.editorMount?`, `FieldConfig.editor.renderDisplay?`, `VGridCell.setEditorActive?` (+ test source-level)

## 3. VGrid core — wiring (TDD source-level + manual)
- [ ] 3.1 RED test: `TableDataCell` dùng `shouldMountEditor`, có `setEditorActive` blur trước `setState`, focus input trong `componentDidUpdate`, `cell-input` chỉ khi editor mount, thứ tự display `renderDisplay → onClick → customRender → read-only`
- [ ] 3.2 GREEN `TableDataCell.tsx` (state `active` khởi tạo từ tracker)
- [ ] 3.3 RED test: `NavigationModel._onFocusCell` gọi tracker + `setEditorActive` (chỉ khi `editorMount === 'active'`); tracker WeakMap theo context
- [ ] 3.4 GREEN `ListViewModel.tsx`
- [ ] 3.5 `TableTreeView` / `TableAggregationView` (dùng `TableDataCell`) — kiểm tra không vỡ

## 4. TMSBillListV2 (`webui/tms/src/app/logisticsv2/tms/bill/`)
- [ ] 4.1 RED test: `createVGridConfig` có `editorMount: 'active'`
- [ ] 4.2 Rà 37 cột `renderCustom` + 3 cột editor thường trong `TMSBillRecordConfigV2.tsx`: text hiển thị = text trong editor (BBRef label, select label, date dd/MM/yyyy, số có format); cột lệch → `format` / `customRender` / `editor.renderDisplay`; ghi bảng kết quả vào design §4.6
- [ ] 4.3 GREEN `TMSBillListV2.tsx` + chỉnh cột

## 5. Verify of1-tms
- [ ] 5.1 `pnpm test:v2` xanh; tsc `webui/tms` = 81; `pnpm run dev-build`
- [ ] 5.2 Tay: số input sau ≤ 1 + checkbox; click / Tab / Shift+mũi tên; gõ rồi click ô khác giữ giá trị (string, number, date, BBRef, select, textarea); fill-down; ô lock; File No pill / rowActions; Save Rows; cuộn ra-vào giữ ô active
- [ ] 5.3 `/code-review`; fix CRITICAL / HIGH
- [ ] 5.4 Commit + push `ai/vgrid-active-cell-editor`; link MR cho dev

## 6. Port tmsv2 (`/c/OF1/forgejo/of1-tms-platform/of1-tms`, `webui/ui/src/wbootstrap/grid/`)
- [ ] 6.1 Worktree `ai/vgrid-sync`; port `ActiveEditor.ts` + wiring (prefix `of1-v-grid`, import `../../core`)
- [ ] 6.2 vitest `__tests__/ActiveEditor.test.ts` (describe/it/expect); tsc 28; `webui/host` build
- [ ] 6.3 Commit + push; merge vào `ai/vgrid-company`, verify, push

## 7. Docs
- [ ] 7.1 `brainstorms/of1-tms/mchien.md` TODO `[x]` + Summary; `overview.md` row; `brainstorms/of1-tmsv2/overview.md`; design §kết quả đo
