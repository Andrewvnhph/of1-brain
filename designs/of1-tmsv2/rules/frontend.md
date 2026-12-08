# of1-tmsv2 — Frontend rules

> Project: `/c/OF1/forgejo/of1-tms-platform/of1-tms/` (`webui/{host,tms,ui}`).
> Load before designing or coding UI for of1-tmsv2. Add a rule here when the dev sets one.

## 1. Popup → breadcrumb (dev 2026-12-07)

**Rule:** inside a popup, opening another screen (child record, detail, related entity) **does not open
another popup**. The new screen becomes the next **breadcrumb level of the same popup**.

VN: Trong popup, click sang màn khác **không mở thêm popup**; màn mới được thêm làm **breadcrumb** của chính popup đó.

**How:**

- The popup content receives the popup's own `PageContext` as the 2nd argument of `create`:
  `pageContext.createPopupPage(id, title, (appContext, popupPageContext) => <Editor pageContext={popupPageContext} … />)`.
- Open the next screen with `popupPageContext.addPageContent(name, label, (ac, pc) => <Screen pageContext={pc} … />)`.
- Go back with `pc.backTo(depth)` (depth = `getBreadcrumbs().length` before the push) or `pc.back()`.
- The host `PopupRenderer` shows the header as `Root › Level 1 › Level 2` (earlier crumbs clickable →
  `backTo`) and renders only the top level (`popupView()` in `ui/src/app/PageContext.ts`).
- A level is re-mounted when navigated back to → keep the latest saved bean in a holder passed by the opener
  (`onSaved={(b) => holder.x = b}`) so the screen re-opens with saved data, and reload its lists on mount.
- `createPopupPage` from inside a popup is only for real dialogs (confirm, picker, small form), not for navigation.

**Reference implementation:** `webui/tms/src/settings/company/CompanyPage.tsx` (opens the popup) +
`CompanyEditor.openNested` (adds breadcrumb levels).

## 2. List toolbar like `DbEntityListV2` (dev 2026-12-07)

List screens put search and create actions in the **grid toolbar**, as in of1-platform/of1-tms `DbEntityListV2`:
centre = `toolbarSearchFilter(...)` (`[Filter n | Search] [input ✕ | ⟳]`, `webui/tms/src/common/vgrid/SearchFilter.tsx`)
+ extra filters (status…); right = `toolbar.actions` (create buttons). No separate search row above the grid.
Reference: `CompanyPage.createToolbar()`.
