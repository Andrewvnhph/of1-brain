## TODO (dev)
- [ ] Migration dữ liệu từ of1-tms cũ sang v2: tạo connection vào DB of1-tms old → bấm sync thì tiến hành sync dữ liệu về (bill / phần tách / chuyến + danh mục liên quan).

## Summary (AI)

| TODO | design | openspecs | code | review | status |
|---|---|---|---|---|---|
| Sync dữ liệu từ DB of1-tms cũ qua connection | — | — | — | — | pending (session mới) |

- đầu vào đã có (từ `tms-bill-trip.md`, 2026-12-15) / inputs already available:
  - quy tắc ánh xạ + lỗ hổng: `../../designs/of1-tmsv2/research-tms-legacy-migration.md` §1–§6;
  - hồ sơ dữ liệu thật công ty 63 (500 bill đầu theo id) + phát hiện ("BEE TRANS" = đội nhà, `vendor_id` 209 trỏ sai partner, `process_status` không tin được, FCL 1 bill = 1 cont): cùng file §7 — kế hoạch 5 bước ở §7.5 chỉ là bản nháp, dev có kế hoạch khác;
  - sơ đồ migration: https://claude.ai/artifact/LUAfBov1Pa1s3uFGvxy2cZ (mục "Migrate legacy").
  EN: mapping rules, the company-63 profile and the migration diagram already exist; the §7.5 run plan is only a draft.
- phụ thuộc / depends on: schema v2 của `tms-bill-trip` (WP0) + partner 2.1 (partner tự thân, bỏ `tms_fleet`) trên `ai/partner`.
- DB legacy local đã cấu hình qua `pgpass.conf` (`localhost:5432`, `datatp_tms_db`, user `datatp-tms` — **không** chỉ đọc, luôn chạy với `default_transaction_read_only=on`).
