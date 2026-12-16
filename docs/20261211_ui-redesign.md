# Authworks web UI redesign (suite house style)

## Goal

Redesign the whole authworks web UI (admin console, account, invitations, hosted login/consent pages, emails preview, demo hub) to match the suite house style already shipped in archive (`/projects/archive`, plan `/projects/archive/docs/20261210_ui-redesign.md`): warm-neutral tokens with blue accent, compact, space efficient (never smaller font sizes), full width with responsive CSS grids, suite sidebar schema. Existing functionality must not break.

## References (read-only)

- Archive implementation (primary reference, copy patterns, adapt names to authworks): `/projects/archive/src/archive/shell/ui/` (`ArchiveAppShell.tsx`, `ArchiveSidebarHeader.tsx`, `ArchiveOrganizationSelector.tsx`, `ArchiveNavigation.tsx`, `ArchiveNavLink.tsx`, `archiveNavItemClass.ts`, `ArchiveSuiteApps.tsx`, `archiveSuiteAppUrls.ts`, `ArchiveUserPopover.tsx`, `ArchiveMobileTopBar.tsx`, `ArchivePageHeader.tsx`, `ArchivePageToolbar.tsx`, `ArchiveConfirmDialog.tsx`, `ArchiveTabs.tsx`, `ArchiveIconButton.tsx`, `ArchiveCard.tsx`, `ArchiveDataTable*.tsx`, `ArchiveStatTile.tsx`, `ArchiveNotice.tsx`, `ArchiveStatusBadge.tsx`, `ArchiveStandaloneLayout.tsx`, `ArchiveErrorPage.tsx`, `archiveButton*Class.ts`, `archiveFieldClass.ts`) and tokens `/projects/archive/src/tailwind.css`.
- Suite sidebar spec: `/projects/billing/docs/20261122_suite-sidebar-redesign.md`.
- Authworks: stack SolidJS 2, `@solidjs/router` 2, Tailwind v4 (`src/ui/tailwind.css`), Vite SPA; icons `@adaptive-ds/mdi`; dialogs `@corvu-next/dialog` via `#ui/interactive/dialog/*`; `#ui/*` = vendored `./ui/*` (**do not edit `ui/`**). Shell: `src/ui/production/ProductionAuthenticatedShell.tsx` + `productionNavigation*`; shared primitives `src/ui/authenticated/*` (`AuthenticatedPageHeader`, `AuthenticatedDataTable`, `AuthenticatedDialog`, `AuthenticatedTabs`, `AuthenticatedCardList`, …); feature screens `src/features/<feature>/ui/`; demo routes `src/ui/demoRouteDefinitions.tsx`.

## Decisions

- **Scope**: all pages (admin org + realm scope, account, invitations, login/* hosted pages, consent, emails preview, demo hub, ui-kit, error/not-found).
- **Evolve, don't fork**: restyle the existing authworks primitives in `src/ui/authenticated/` and the production shell in place (keep their names, props and test ids where possible) rather than introducing parallel `Archive*`-style copies. Add new shared primitives there only when missing (e.g. confirm dialog, icon button, stat tile). Same component used by demo and production routes.
- **Tokens**: replace the cool palette in `src/ui/tailwind.css` with archive's warm-neutral light + dark token values (background `#fff`, surface `#f7f7f5`, border `#e9e9e7`, hover `#efefed`, foreground `#37352f`, muted-foreground `#787774`, accent `#2383e2`, danger `#e03e3e`; dark `#191919` / `#202020` / `#2f2f2f` / `#2c2c2c` / fg `#d4d4d4` / muted `#a09f9b` / accent `#529de9` / danger `#f06a6a`), keeping authworks' existing token names (`--color-surface`, `--color-line`, …) so existing classes keep working; add archive names as aliases if useful. Remap `slate-*`/`gray-*`/`zinc-*` scales to warm neutrals in tailwind.css (vendored `ui/` uses them). Replace hard-coded cool colors in `src/`. System font, keep current text sizes (only oversized page titles shrink into the compact header). Theme (light/dark/system) applied at app start.
- **Sidebar** (archive/billing spec): 220px expanded, `w-16` collapsed icon rail, collapse persisted in localStorage `authworks:sidebar-collapsed`; below `lg` an off-canvas 220px drawer with compact top bar (closes on navigation + Escape).
  - Header row h-11: scope selector = realm + organizations (reuse existing `ProductionOrganizationSwitcher` data/behaviour; compact popover showing name + initials avatar; collapsed: initials only) + collapse button.
  - Nav: grouped sections with small labels (Organization, Realm, Security — map all existing destinations, none removed; follow current permission-based visibility). Item style `flex h-8 items-center gap-2 rounded px-2 text-sm hover:bg-hover aria-[current=page]:bg-hover aria-[current=page]:font-medium`, icon `size-4 text-muted-foreground`; rail: icon only with `title` + `aria-label`.
  - Pinned "Apps" section above footer: Abrechnung, Angebote, Atlas, CRM, Archive (all external links; authworks itself is NOT listed). URLs per billing spec / archive `archiveSuiteAppUrls.ts` (contentoren.de host → production, else wonder1.de preview). Shown to realm/org admins only; hidden label in rail.
  - Footer: user popover (initials avatar + name) with account link, theme toggle, logout. Impersonation banner stays visible.
  - Demo shell (`/demo/admin/*`) uses the same shell with fixtures.
- **Page layout**: no max-width wrappers on admin pages; full width. Compact sticky page header (`h-11 border-b bg-background px-4 md:px-6`, title `text-sm font-semibold lg:text-base`, meta, right-aligned actions), optional toolbar row for search/filters, content `p-4 md:p-6`. Existing `AuthenticatedPageHeader` becomes this.
- **Lists**: entity lists with many rows (users, sessions, events, signing keys, consents, credentials, administrators, roles, activity) → dense full-width tables. Overview/dashboard pages (realm home, org overview, account overview, configuration index, projects, organizations, OIDC clients if card-based today) → card / stat grids `grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))]` adding columns on wide screens. Detail pages: compact definition-list grid for facts (`grid-cols-[repeat(auto-fill,minmax(12rem,1fr))]`, long values span 2 cols and wrap, never overflow) + tabs for sub-sections where there are several.
- **Destructive actions**: every revoke/delete/remove/deactivate is an icon button (trash or matching mdi icon, `aria-label` + `title`) opening a shared confirm dialog (title, description, destructive confirm label, pending, error). No `window.confirm`.
- **Hosted login / consent / invitations / account-less pages**: centered card layout (`max-w-sm`/`max-w-md`, surface card, border, `rounded-panel`), org branding (logo/colors from login policy/branding) still honoured, same tokens, primary button = accent. Keep all flows, field names, autocomplete attributes and test ids.
- **i18n**: all UI text via message keys (`scripts/uiTextLiteralsCheck.ts` enforces no literal UI text); add new keys to the existing message catalogs (all locales present).
- **Code style**: follow repo AGENTS.md + `code-style` skill (one export per file, subject-first names, `.js` import specifiers). Use existing deps only; no new dependencies.

## Dev / verification

- Worktree: `/tmp/authworks-redesign-MGaS` (branch `feat/ui-redesign`). Dev server running: UI `http://localhost:5291` (API 3291), log `/tmp/authworks-redesign-dev.log`. Do not start other servers in the worktree; if it died, restart with `cd /tmp/authworks-redesign-MGaS && UI_PORT=5291 AUTHWORKS_PORT=3291 PORT=3291 nohup bun run dev > /tmp/authworks-redesign-dev.log 2>&1 &`.
- UI verification: `/demo/*` routes (fixtures, no login) via a `browser` subagent / `agent-browser`; check light + dark, 1440px + 390px.
- Per task: `bun run typecheck`, `bun run check:no-literal-ui-text`, `bun run format:check` (or `bunx biome format --write` on changed files), and targeted `bun --conditions=browser test <related test files>` (max concurrency 1). Update unit tests whose assertions depend on changed markup/classes. No e2e, no full `bun run check` per task.
- Final (task 8): full `bun run check`, then full Playwright e2e (`bun run test:e2e` / `test:e2e:dev`), fix breakages.
- Screenshots: before = `/tmp/david/opencode/authworks-redesign/before/`, after = `.../after/`, same file names (manifest `.../pages.tsv`), side-by-side = `.../compare/`.

## Tasks

1. [ ] Before screenshots from `main` (separate dev server from `/adaptive/authworks`, stopped afterwards).
2. [ ] Tokens + theme init + shell/sidebar (scope selector, sections, Apps, user popover, rail, mobile drawer) + shared primitives (page header, toolbar, confirm dialog, icon button, data table, card grid, stat tile, definition grid, tabs restyle).
3. [ ] Hosted pages: `/login/*` (all steps), `/consent`, `/invitations/*`, emails preview, demo hub, error/not-found.
4. [ ] Account pages (`/account/*`).
5. [ ] Admin realm scope: realm home, organizations, administrators, login policy, sign-in, OIDC clients (+ detail), signing keys, OIDC consents, protocol documents, sessions, events, WhatsApp, activity.
6. [ ] Admin org scope: org overview, users (+ detail), roles, projects (+ detail), configuration sections, machine users/credentials, impersonation, activity.
7. [ ] Consolidation + full browser QA of all `/demo/*` pages (light/dark, desktop/mobile) + fixes.
9. [ ] Sign-in revision (see Revision).
10. [ ] Account revision (see Revision).
11. [ ] Review screenshots → user approval.
8. [ ] Full `bun run check` + e2e fixes; after screenshots + side-by-side compare → user review → commits, merge to main, cleanup, `bun run deploy`, live check.

## Revision after user review (tasks 9–11)

User feedback on the task 3/4 result: sign-in and account got worse. Everything else stays as is.

- **Sign-in (task 9)**: bring back the colorful gradient background with the SVG (hexagon) pattern from `main` (`/adaptive/authworks` = untouched main; see `loginBackgroundNameGet.ts`, `loginPage.css`, `LoginFrame.tsx` there and before shots `before/02..05-login*.png`, `32-dark-login.png`, `40-mobile-login.png`). Org branding (colors/background) still overrides it. Keep the new card (white/surface card, warm tokens, accent button, compact). Language select + theme toggle must NOT float in the viewport's top-right corner: put them back in a tidy row directly below the card (under the legal text), centered, aligned to card width, like main but restyled. Applies to all hosted pages using the login frame (login steps, consent, invitation accept, logout, fatal/unavailable).
- **Account (task 10)**: principle = main info first, changes only behind explicit buttons. Current state expands every editor/list inline and repeats labels (e.g. "Authenticator · Configured" heading + "Authenticator app · Configured" row; description text on every panel). Target:
  - Keep the compact account header (title, admin link, language, theme, sign-out) and profile summary card (avatar, name, @username, email, phone, MFA progress).
  - Each area (personal info, emails, phones, passkeys, authenticator, linked identities, password, recovery codes, sessions, applications, organizations, consents, export, delete) is ONE compact summary tile in a responsive grid: icon + title + a single status/summary line with the key facts read-only (e.g. "2 passkeys · Synced passkey, Device-bound passkey", "avery.stone@example.com (primary) · 1 pending", "Authenticator app", "7 backup codes left", "2 active sessions · Firefox on Linux (this device)"). Status shown once (one badge or icon state, never heading badge + row badge). No explanatory description text in the summary state.
  - One action button per tile ("Manage", "Edit", "Change password", "View" …, i18n keys) reveals the existing management UI (lists, add/edit/remove, forms) — inline expansion directly below the tile spanning the full grid row, or the existing dialog where one exists; descriptions may appear there. Collapse again with the same button (`aria-expanded`/`aria-controls`). Only one area open at a time is fine.
  - Recent security activity: show the latest 3 events in summary, "View all" expands the full list.
  - Sections (Profile, Security, Devices and applications, Access, Danger zone) remain as small headings; the tab nav may stay as anchor nav or be removed if it adds noise — decide by result. Danger zone tiles keep danger styling.
  - Same components for demo (`/demo/account*`) and production. Keep test ids/data-* hooks used by e2e where possible; record changed hooks in Status for task 11.
- **Task 11**: after screenshots of the changed pages + side-by-side compare (before | previous after | new after) for user review; then e2e for account/login specs, commits, merge, deploy (task 8 remainder).

## Status / context

- Baseline: typecheck ok on `main` `25d896f8`.
