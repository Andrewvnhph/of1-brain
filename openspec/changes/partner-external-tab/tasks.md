# Tasks

## 1. Backend — lọc theo đối tác sở hữu

- [x] 1.1 Viết IT `search_byOwnerPartner` trong `PartnerExternalCodeIT` (lọc theo A chỉ trả ERP_A; không tham số trả cả 3) — chạy thấy đỏ
- [x] 1.2 Thêm `AND_FILTER_BY_PARAM('s.owner_partner_id', 'ownerPartnerId', params)` vào `ExternalSystemSearchSql.groovy` + cập nhật comment params; IT 1.1 xanh, cả `PartnerExternalCodeIT` xanh

## 2. Frontend — danh sách hệ thống theo đối tác

- [x] 2.1 Test vitest (đỏ trước): `ExternalSystemListPlugin.withOwnerPartner(id)` đặt param `ownerPartnerId`; `ExternalSystemList.getApp()` = `APPS.EXTERNAL_SYSTEM`; có `ownerPartner` ⇒ `onNew` điền owner + editor `ownerLocked`, cột owner ẩn; popup mở với `{ app: APPS.EXTERNAL_SYSTEM }`
- [x] 2.2 Cài đặt 2.1 trong `ExternalSystemListPlugin.ts`, `ExternalSystemList.tsx`, `ExternalSystemEditor.tsx`; vitest 2.1 xanh, test màn Hệ thống ngoài cũ vẫn xanh

## 3. Frontend — tab "Hệ thống ngoài" trong form Đối tác

- [x] 3.1 Test vitest (đỏ trước): nhãn tab `externalRefs` = "Hệ thống ngoài"; partner đã lưu + có VIEW ⇒ render `ExternalSystemList` với `ownerPartner.id` = partner; chưa lưu ⇒ lời nhắc, không list; không VIEW ⇒ không có phần (1); phần (2) `PartnerExtRefListEditor` luôn có
- [x] 3.2 Cài đặt 3.1 trong `PartnerEditor.tsx`; vitest 3.1 xanh

## 4. Tích hợp

- [x] 4.1 Chạy toàn bộ vitest `webui/tms` + `tsc --noEmit` + test core partner (`PartnerExternalCodeIT`, `PartnerRpcConventionTest`) — xanh
- [x] 4.2 Review độc lập (`/code-review`), sửa CRITICAL/HIGH

## Workflow follow-up

- Archive change sau khi PR vào develop.
