## TODO (dev)
- [ ] Lên cấu trúc lưu trữ Thông tin Thầu Phụ, Khách Hàng, Carrier

## Summary (AI)

| TODO | design | openspecs | code | review | status |
|---|---|---|---|---|---|
| Cấu trúc lưu trữ Thầu phụ / Khách hàng / Carrier (partner master) | `../../designs/of1-tmsv2/partner.md` ✓ | `openspec/changes/partner-master/` ✓ (proposal/spec/design/tasks) | ⏸ chờ dev xác nhận (RED: product code) | — | in-progress |

- assumption: "Thầu phụ" = Vendor/subcontractor vận tải (legacy `type=Vendor` + `lgc_fleet_vehicle_fleet` EXTERNAL_COMPANY); "Carrier" = hãng tàu/hãng vận chuyển (legacy `lgc_tms_carrier`, có `deposit_recipient_type`). / EN: subcontractor = trucking vendor; carrier = shipping line.
- assumption: 1 pháp nhân = 1 record `core_partner`, vai trò (customer/subcontractor/carrier) là bảng mở rộng 1-1 — một đối tác có thể vừa là khách vừa là thầu phụ (legacy bắt chọn 1 `type` ⇒ nhân bản record). / EN: one legal entity, many roles via 1-1 extension tables.
- assumption: company-scoped (`CompanyEntity`), khác Unit/Location (global). / EN: partners are per company.
- assumption: địa chỉ đối tác = liên kết n-n tới `core_location` (thay `lgc_tms_partner_address` + `_rel`). / EN: addresses reuse `core_location` via a link table.
- decision (dev 2026-12-01): phương án C — Party + Role (1 `core_partner` + bảng role 1-1), như SAP BP / Oracle TCA / Dynamics 365; Java dùng composition, không `@Inheritance`. / EN: option C chosen, composition not JPA inheritance.
- decision: thêm `tms_fleet` (đội xe INTERNAL/EXTERNAL, thay `lgc_fleet_vehicle_fleet`); năng lực xe + GPS chuyển từ role thầu phụ sang fleet; đội xe nhà không phải partner. / EN: `tms_fleet` added; capabilities moved to fleet.
- decision (dev 2026-12-01): đẩy partner lên tầng core — bảng `core_partner*`, class `CorePartner*` (cùng convention `core_location`, `core_unit`). / EN: partner tables renamed to `core_partner*`.
- decision (dev 2026-12-01): `CorePartner` bỏ 4 `@OneToMany` (contacts/locations/bankAccounts/owners); bảng con tự giữ `partner_id`, service đồng bộ khi save. / EN: no child collections on the header entity.
- decision (dev 2026-12-01): bỏ `bfs_one_code` khỏi `core_partner` (cột, index, search). / EN: `bfs_one_code` removed.
- assumption: `tms_fleet` giữ tiền tố `tms_` (nghiệp vụ vận tải riêng của TMS, không phải dữ liệu core). / EN: fleet stays TMS-specific.
- open question: có migrate dữ liệu legacy ở v1 không (cột `ref_legacy_id` đã chừa sẵn). / EN: legacy data migration in v1 or later?
