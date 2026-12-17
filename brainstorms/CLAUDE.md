# brainstorms/ — automatic entry point (dev writes TODOs only)

This is the **single entry point for the dev**. The dev does NOT hand-write design/spec/code.
The dev only:

1. Creates/opens a `<slug>.md` file in this folder.
2. Adds ideas as **TODO** items under `## TODO (dev)`.

The AI runs **everything else automatically**.

## Explanation language — bilingual / Ngôn ngữ giải thích — song ngữ (HARD RULE)

- Every explanation the AI gives the dev (chat replies, root-cause analysis, Summary notes,
  design rationale) is **bilingual Vietnamese + English**.
  Mọi phần giải thích AI gửi dev (trả lời chat, phân tích nguyên nhân, ghi chú Summary,
  lý do thiết kế) đều phải **song ngữ Việt + Anh**.
- Format: Vietnamese first, English right after (same paragraph/bullet, or a `EN:` line).
  Định dạng: tiếng Việt trước, tiếng Anh ngay sau (cùng đoạn/bullet, hoặc dòng `EN:`).
- Do NOT translate code, commands, paths, file names, identifiers, or log/error output.
  KHÔNG dịch code, lệnh, path, tên file, identifier, hay output log/lỗi.

## Edit scope (user ↔ AI)

- User prompts **only** create/edit files inside `brainstorms/`. Every other directory
  (`designs/`, `openspec/`, `code/`, `.claude/`, `README.md`…) is **read-only to
  the user** or **AI-generated/owned** — the user does not edit it directly; the AI produces
  it through the pipeline.

## Brainstorm file structure (required)

```markdown
## TODO (dev)
- [ ] <task / idea the dev wants done>
- [ ] ...

## Summary (AI)
<!-- The AI writes/updates this block RIGHT BELOW the TODO section. The dev does not edit it by hand. -->
```

- The dev only touches `## TODO (dev)`. The `## Summary (AI)` block is owned by the AI.
- An unchecked TODO = the AI picks it up; the AI checks `[x]` once it has run the whole
  pipeline for that item.

## What the AI does automatically

When it sees an unprocessed TODO (unchecked, not yet in Summary), it runs the whole pipeline
**end to end**, WITHOUT stopping to ask between phases (continuous execution). Order:

```
brainstorm(TODO) → design → openspecs(spec) → code → review
```

1. **design** → create `../designs/<slug>.md`: approach, file/module boundary, data model, task plan.
2. **openspecs (spec)** → `/opsx:propose "<slug>"`: generate `openspec/changes/<slug>/` (proposal + specs + design + tasks).
3. **code** → implement under `../code/<slug>/` using **TDD** (write tests, watch them fail red, then make them green).
4. **review** → run `/code-review` + the tests; fix all CRITICAL/HIGH before reporting back to the dev.

After each item: check `[x]` that TODO and update the **Summary** with links + per-phase status.

## Overview on close (HARD RULE)

Mỗi khi 1 TODO được mark `[x]` (closed — merged / abandoned / research-done), AI **PHẢI**
cập nhật file `./<project>/overview.md` cùng thư mục brainstorm, append 1 row mới nhất lên đầu.

**Mục đích**: Index lịch sử TODO + đo thời gian thực hiện (từ commit đầu nhánh `ai/<slug>` →
merge PR). Giúp dev review velocity + spot bottleneck + estimate TODO mới.

**File path**: `brainstorms/<project>/overview.md` (vd `brainstorms/of1-tms/overview.md`,
`brainstorms/of1-document/overview.md`, `brainstorms/english-app/overview.md`).

**Row format** (bảng Markdown):

| # | TODO (tóm tắt 1 câu) | Scope (tag module) | Branch · PR# | Thời gian (start → end) | Duration | Outcome |

**Thời gian lấy từ**:
- **Start** = ngày commit đầu nhánh `ai/<slug>` (git: `git log --format='%ad' --date=short <branch> | tail -1`).
  Nếu branch đã deleted → ước từ reflog hoặc merge commit trước đó.
- **End** = ngày merge PR vào `develop` (git: `git log --merges develop | grep "ai/<slug>"`).
- **Duration** = số ngày (làm tròn lên) hoặc "research only" / "abandoned" cho case không có branch.

**Khi tạo file lần đầu**: AI tự khởi tạo `overview.md` với header + bảng rỗng + section "Pending TODOs"
+ "Reference" (link mchien.md, rules). Dùng template của `brainstorms/of1-tms/overview.md` làm mẫu.

**Khi file đã tồn tại**: AI append row mới nhất lên đầu bảng "Closed TODOs" (newest-first order).
KHÔNG rewrite rows cũ trừ khi correct typo hoặc update outcome (vd abandoned → re-opened).

**Không skip rule này** kể cả khi TODO nhỏ. Research-only TODO vẫn add row với Duration "—".

## Summary block — format

| TODO | design | openspecs | code | review | status |
|---|---|---|---|---|---|
| <todo summary> | `../designs/<f>.md` | `openspec/changes/<slug>/` | `../code/<slug>/` | tests ✓ / findings | done / in-progress / blocked |

## One session = one topic file

- Each session **works on exactly 1 topic file** in `brainstorms/` (e.g. `setup.md`). Do not
  switch to another topic mid-session; a different topic → a new session.
- **Session name = topic file name** (e.g. file `setup.md` → session named `setup`). Claude
  Code does not support auto-renaming a session from an agent/hook, so: at the start of each
  session the AI **identifies the topic file and prompts** for the rename; the user types
  `/rename <slug>` (or starts with `claude -n <slug>`).

## Review loop (every new prompt)

The session runs as a loop: session start → user prompt → next prompt → **loop**.

- On every new prompt: **go back to the top of the loop and review the overall existing
  idea / plan / design FIRST**, then proceed — do not jump straight into execute.
- Reconcile the new prompt against the whole current brainstorm/design picture; if it drifts
  or conflicts → make it consistent (update the relevant TODO/Summary) before running the pipeline.

## Research before proposing / Nghiên cứu trước khi đề xuất (HARD RULE)

- Mọi phương án / đề xuất thiết kế (data model, kiến trúc, phân quyền, quy trình nghiệp vụ…)
  **PHẢI** dựa trên nghiên cứu: (1) **tài liệu chính thống** — doc chính thức của vendor/framework,
  chuẩn (ISO, UN/CEFACT, W3C, OWASP, RFC…), luật/quy định liên quan; (2) **các hệ thống tương tự
  trên thế giới** (vd ERP: SAP, Oracle, Dynamics 365, Odoo; logistics: CargoWise, Magaya,
  Descartes, Oracle OTM; SaaS: Salesforce…).
  EN: Every design option/proposal MUST be grounded in research of (1) authoritative sources —
  official vendor/framework docs, standards, relevant law; (2) comparable systems worldwide.
- Không đề xuất chỉ dựa trên trí nhớ / suy luận. Tra cứu thật (web / doc) và **ghi nguồn** (link).
  EN: Do not propose from memory alone — actually look it up and cite sources (links).
- Design phải có mục **"Nghiên cứu / Research"**: bảng so sánh các hệ thống (cách họ làm, ưu/nhược),
  link nguồn, và lý do chọn / loại từng phương án. Câu trả lời chat có đề xuất cũng nêu ngắn
  các hệ thống đã đối chiếu + link.
  EN: Designs need a "Research" section: comparison table, source links, and why each option
  was chosen or rejected. Chat replies that propose something also briefly cite the systems compared.
- Chỗ nào nguồn không xác nhận được → ghi rõ `unverified` thay vì khẳng định.
  EN: Anything not confirmed by a source is marked `unverified`, never stated as fact.

## Task lớn → chia nhỏ + nhiều agent / Large tasks → small work packages + agents (HARD RULE)

**Khi nào / When**: phase code của 1 TODO có **> 8 task** trong `tasks.md`, **hoặc** chạm **≥ 2 module / tầng** (DB + backend + frontend…),
**hoặc** ước lượng **> 1 ngày** làm tuần tự. EN: more than 8 tasks, or ≥ 2 modules/layers, or > 1 day of sequential work.

1. **Chia work package (WP)** — mỗi WP ≤ ~½ ngày, có: mục tiêu, **file / package sở hữu riêng** (không 2 WP cùng sửa 1 file),
   spec scenario phải pass, lệnh test, phụ thuộc WP nào. Ghi vào design (mục "Work breakdown") + gắn tag `[WPn]` trong `tasks.md`.
   EN: each WP ≤ ~½ day with goal, exclusively owned files, scenarios, test command and dependencies; recorded in the design and tasks.
2. **Nền tảng trước (WP0, 1 agent)**: schema DB (mọi Liquibase changeset), entity, repository, enum, interface / hợp đồng RPC (DTO,
   tên method, mã lỗi) và SPI giữa các module. **Chỉ WP0 được tạo migration.** Các WP sau code theo hợp đồng này.
   EN: one foundation WP owns all migrations, entities, repositories and the RPC/SPI contracts; later WPs code against them.
3. **Chia đợt (wave) theo phụ thuộc**; WP trong cùng đợt chạy song song.
   **Số agent = số WP lớn nhất trong 1 đợt** (+1 agent review cuối), trần mặc định **6** (cần nhiều hơn ⇒ hỏi dev).
   EN: waves follow dependencies; agents = widest wave + 1 reviewer, default cap 6.
4. **Cô lập**: mỗi agent làm trong **git worktree riêng** của repo đích, nhánh con `ai/<slug>-wp<n>` tách từ `ai/<slug>`;
   commit trên nhánh con; AI merge về `ai/<slug>` theo thứ tự WP sau mỗi đợt. Không đụng working tree đang dở của dev / session khác.
   EN: each agent works in its own worktree on `ai/<slug>-wp<n>`; the AI merges back into `ai/<slug>` after each wave.
   - **Vị trí worktree (dev 2026-12-11, phương án B + C)**: **không** tạo thư mục cố định ngoài repo (không `../<repo>-<slug>`,
     không `C:/OF1/.worktrees/`). Worktree chỉ là **tạm**, đặt trong **scratchpad của session**: `<scratchpad>/wt/<slug>`
     và `<scratchpad>/wt/<slug>-wp<n>`.
     EN: no permanent folders outside the repo; worktrees are temporary and live in the session scratchpad.
   - **Dọn dẹp bắt buộc**: worktree WP con gỡ ngay sau khi merge vào `ai/<slug>`; worktree tích hợp gỡ **ngay khi code + review
     xong** (không đợi PR). Từ đó nhánh `ai/<slug>` chỉ còn trong git; dev tự `git checkout` trong repo chính.
     Cách gỡ: `git worktree remove`, xoá phần sót (vd `node_modules` bị khoá trên Windows), `git worktree prune`. Nhánh giữ lại.
     EN: sub-WP worktrees are removed right after merge; the integration worktree right after code + review, not at PR time;
     the branch then lives only in git. Remove, delete leftovers, prune; keep branches.
   - **Không để file tạm ngoài repo** (patch, dump, log…): dùng scratchpad của session; patch chuyển code giữa repo xoá ngay sau khi áp.
     EN: no temp files (patches, dumps, logs) outside the repo; use the session scratchpad and delete patches once applied.
5. **Brief agent** đủ để làm độc lập: đường dẫn repo / worktree, file sở hữu, file chỉ đọc, hợp đồng WP0, scenario, TDD (RED trước),
   lệnh test, quy ước code của repo; **không** push, không sửa file ngoài phạm vi.
   EN: briefs are self-contained: paths, owned/read-only files, contracts, scenarios, TDD, test commands; no pushes, no out-of-scope edits.
6. **Đợt cuối = tích hợp + review**: merge, chạy toàn bộ test, `/code-review`, sửa CRITICAL/HIGH (agent review độc lập, không phải agent đã code).
   EN: the last wave integrates, runs every test and reviews with a fresh agent; CRITICAL/HIGH fixed before reporting.
7. **Báo trước khi chạy**: AI nêu bảng WP, số đợt, **số agent ước lượng** và rủi ro (DB dùng chung, xung đột merge) trong chat + Summary.
   Dev đã duyệt phase code thì chạy luôn, không hỏi lại.
   EN: the AI states the WP table, waves, estimated agent count and risks first; once code is approved it proceeds without asking again.

## Safety rules

- Ambiguous TODO (affecting scope/behavior/acceptance) → record an **assumption** in the design
  + one line in the Summary (`assumption: ...`) and keep going. Only **stop to ask the dev**
  when the ambiguity is truly blocking.
- TODO touching real product code (outside the `code/` demo) → stop, ask first (RED).
- Always TDD: never write code before there is a failing (red) test.
