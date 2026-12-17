---
name: clear_branch
description: "Clean up git branches of a product repo (default of1-tms): report branches not merged into develop, delete local and origin ai/* branches already merged, delete abandoned ai/* branches, and remove stale worktrees after saving any uncommitted work. Use when the dev asks to clear / clean / dọn / xoá branches or worktrees."
---

# clear_branch — dọn nhánh đã merge / clean up merged branches

Explain everything bilingually (Vietnamese first, then English), as `brainstorms/CLAUDE.md` requires.

**Input** (optional): repo path. Default `C:/OF1/of1-tms-platform/of1-tms`. Base branch: `develop` (on origin).

## Hard rules / Luật cứng

- Only **`ai/*`** branches are deleted. Never `develop`, `main`, `master`, or a person's branch (e.g. `lam`), even when merged.
- Deleting **origin** branches, **unmerged** branches (`-D`) or **another session's worktree** needs the dev's OK in this
  conversation, unless the dev's request already named those actions (e.g. "làm 3 việc", "xoá hết nhánh đã merge cả trên origin").
  When in doubt: report and ask.
- Never lose work: a worktree with uncommitted changes is first committed onto a new branch
  `ai/<topic>-wip` (message says it was saved from a stale worktree), then removed.
- `webui/**/node_modules` in a worktree are often **junctions** to the main repo: remove them with `cmd //c rmdir <path>`
  (Git Bash) / `cmd /c rmdir` (PowerShell) **before** `git worktree remove`, and check the main repo's
  `webui/node_modules/.pnpm` still exists afterwards. Never `rm -rf` a junction.
- Never touch the main checkout's working tree (no checkout / reset there). Never force-push.

## Steps

1. **Fetch**: `git -C <repo> fetch --prune origin`.
2. **Report** (table, bilingual headers):
   - Local merged: `git branch --merged origin/develop`.
   - Local not merged: `git branch --no-merged origin/develop` with `git rev-list --count origin/develop..<b>` (ahead) and
     last commit date / subject.
   - Origin merged: `git branch -r --merged origin/develop` (minus `origin/HEAD`, `origin/develop`, `origin/main`).
   - Origin not merged, with ahead count and author.
   - Worktrees: `git worktree list`; for each non-main one: branch, `git status --short` count, whether its branch is merged.
3. **Delete local merged `ai/*`**: `git branch -d <b>`. If `-d` refuses only because of the upstream, confirm
   `git rev-list --count origin/develop..<b>` is `0`, then `git branch -D <b>`. Skip branches checked out in a worktree
   (handle them in step 5).
4. **Delete origin merged `ai/*`** (with OK): `git push origin --delete <b1> <b2> ...`, then `git fetch --prune origin`.
5. **Stale worktrees** (with OK):
   - Uncommitted changes ⇒ inspect the diff; if develop does not already contain it
     (`git grep -n <key identifier> origin/develop`), `git switch -c ai/<topic>-wip`, commit, report the new branch.
   - Remove node_modules junctions (rule above), `git worktree remove <path>`, `git worktree prune`.
   - Then delete the freed branch if merged (step 3).
6. **Abandoned unmerged `ai/*`** (with OK, e.g. branches the brainstorm Summary / overview marks "bỏ" / abandoned):
   print `<branch> <short sha>` first (so it can be restored with `git branch <b> <sha>`), then `git branch -D`.
7. **Final report**: deleted (local / origin), kept and why, still unmerged (with ahead counts), saved WIP branches,
   remaining worktrees. List the short SHAs of every `-D` deletion.

## Reference run (dev 2026-12-16, of1-tms)

- 41 local `ai/*` merged branches deleted (`ai/rbac-field` needed `-D` after checking 0 commits outside develop).
- Origin: `ai/company-hierarchy`, `ai/entity-base`, `ai/page-context-backend`, `ai/rbac`, `ai/rbac-field`,
  `ai/sql-query-params`, `ai/vgrid-unsaved-guard` deleted; `lam` kept (person's branch).
- Stale worktree `rbac-access-hardening` had 2 uncommitted RED tests ⇒ saved as `ai/company-self-deactivate-wip`, then removed.
- Abandoned `ai/rbac-messages` (`e3e4c26`), `-wp1` (`ed65edf`), `-wp2` (`f9e2296`) deleted.
