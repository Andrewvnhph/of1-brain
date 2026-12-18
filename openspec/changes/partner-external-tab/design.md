# Design

## Context

Xem proposal.md và `designs/of1-tmsv2/partner.md` §2.5 (nghiên cứu SAP BP / CargoWise / Odoo, phương án A/B/C). Hiện trạng code (develop `d113867`):
- `ExternalSystemSearchSql.groovy` lọc theo `visibleOwners`, `search`, `storageState`; chưa lọc theo `owner_partner_id`.
- `ExternalSystemList` (DbEntityList) lấy app từ `pageContext.getApp()`; khi nhúng trong form Đối tác, page app là `core.partner` ⇒ nút Thêm / Lưu trữ sẽ kiểm sai app.
- `PartnerEditor.tabs()` có tab `externalRefs` ("Mã hệ thống ngoài") render `PartnerExtRefListEditor`.

## Goals / Non-Goals

**Goals:** 1 tab "Hệ thống ngoài" 2 phần; dùng lại `ExternalSystemList` / `ExternalSystemEditor` (không nhân bản code); quyền theo `core.external_system`.

**Non-Goals:** bật / tắt tích hợp theo đối tác (endpoint, loại message — change tích hợp sau); đổi DB; đổi menu Danh mục; tạo nhanh hệ thống từ picker mã.

## Decisions

1. **Backend: 1 dòng lọc** `${AND_FILTER_BY_PARAM('s.owner_partner_id', 'ownerPartnerId', params)}` trong SQL (theo mẫu `CompanySearchSql`), không thêm RPC mới. `visibleOwners` vẫn áp ⇒ không mở rộng phạm vi. Thay thế: RPC `searchByOwnerPartner` — loại, trùng chức năng (rule "no duplicate methods").
2. **App của danh sách cố định**: `ExternalSystemList.getApp()` trả `APPS.EXTERNAL_SYSTEM` — danh sách này luôn là màn của app hệ thống ngoài, dù nhúng ở đâu; popup editor mở với `{ app: APPS.EXTERNAL_SYSTEM }` (rule frontend §10 "popup là màn của app khác"). Thay thế: truyền app qua prop — loại, thêm tham số không cần.
3. **Chủ sở hữu khoá**: `ExternalSystemList` nhận prop tuỳ chọn `ownerPartner?: { id, label }`; có prop ⇒ plugin lọc `ownerPartnerId`, `onNew` điền sẵn owner, editor nhận `ownerLocked` (picker owner disable), cột "Đơn vị sở hữu" ẩn.
4. **Lưu riêng từng dòng**: hệ thống lưu qua `CoreExternalSystemService.save` ngay khi bấm Lưu trong popup, không gộp vào `PartnerSaveRequest` (khác app, khác quyền). Đối tác mới (chưa `id`) ⇒ phần (1) chỉ hiện lời nhắc.
5. **Bố cục tab**: tab đổi tên "Hệ thống ngoài" (giữ `name = 'externalRefs'` để không vỡ test / bookmark state); phần (1) ở trên (cao cố định), phần (2) ở dưới; tiêu đề phần dùng chữ nhỏ theo rule typography §12.

## Risks / Trade-offs

- [Người có quyền partner nhưng không có quyền external system] → phần (1) ẩn; picker mã ở phần (2) vốn đã cần VIEW external system (hiện trạng, không đổi).
- [Danh sách lồng trong tab có chiều cao hạn chế] → hộp cố định chiều cao như `LIST_BOX`, chia đôi.
- [Hệ thống tạo ở form xong, picker mã ở phần (2) chưa thấy ngay] → picker tìm trực tiếp server mỗi lần mở ⇒ thấy ngay.

## Migration Plan

Không có migration. Rollback = revert commit.
