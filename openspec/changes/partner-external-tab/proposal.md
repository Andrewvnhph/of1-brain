# Proposal

## Why

Trong app Danh mục, phần mềm của một đối tác (vd ERP của khách A, phần mềm của nhà xe B) chỉ khai được ở màn riêng **Hệ thống ngoài**; form Đối tác chỉ có mã của đối tác trong các hệ thống. Người dùng phải rời form để khai phần mềm của đối tác. Dev chọn phương án C của P9 (2026-12-18, `designs/of1-tmsv2/partner.md` §2.5).
EN: a partner's own software can only be declared on the separate External systems screen; the dev chose option C (P9).

## What Changes

- Form Đối tác: tab "Mã hệ thống ngoài" đổi thành **"Hệ thống ngoài"** với 2 phần: (1) *Phần mềm của đối tác này* — danh sách `core_external_system` có chủ sở hữu = đối tác, thêm / sửa / lưu trữ ngay trong form, chủ sở hữu điền sẵn và khoá; (2) *Mã của đối tác ở hệ thống khác* — danh sách mã hiện có, không đổi.
- Phần (1) theo quyền app `core.external_system` (không có VIEW ⇒ ẩn; không có WRITE ⇒ chỉ xem); đối tác chưa lưu ⇒ hiện lời nhắc "lưu đối tác trước".
- Backend: `CoreExternalSystemService.search` nhận thêm tham số lọc `ownerPartnerId`.
- Màn **Hệ thống ngoài** trong menu Danh mục giữ nguyên (danh mục tổng, cho cả hệ thống không có chủ sở hữu như MISA / BFS One).
- Không đổi DB, không đổi quyền.

## Capabilities

### New Capabilities
- `partner-external-systems`: quản lý phần mềm (hệ thống ngoài) của một đối tác ngay trên form đối tác và lọc danh mục hệ thống ngoài theo đối tác sở hữu.

### Modified Capabilities

## Impact

- of1-tms `module/core`: `sql/external/ExternalSystemSearchSql.groovy` (+ bộ lọc), `PartnerExternalCodeIT` (+ test).
- of1-tms `webui/tms/src/partner`: `ExternalSystemList`, `ExternalSystemListPlugin`, `ExternalSystemEditor`, `PartnerEditor`, test vitest.
- Không ảnh hưởng API khác; tham số mới là tuỳ chọn.
