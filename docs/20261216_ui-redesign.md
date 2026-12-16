# Authworks web UI redesign (suite house style) — rebuild

A first implementation was lost (uncommitted worktree in `/tmp` was cleaned). This plan rebuilds it and includes all user review feedback. **Commit + push after every task** (`git push origin feat/ui-redesign`), never keep work only uncommitted.

## Goal

Redesign the whole authworks web UI (admin console, account, invitations, hosted login/consent pages, emails preview, demo hub) to match the suite house style shipped in archive (`/projects/archive`, plan `/projects/archive/docs/20261210_ui-redesign.md`): warm-neutral tokens with blue accent, compact, space efficient (never smaller font sizes), full width with responsive CSS grids, suite sidebar schema. Existing functionality must not break.

## References (read-only)

- Archive implementation (primary reference, copy patterns, adapt names): `/projects/archive/src/archive/shell/ui/` (`ArchiveAppShell.tsx`, `ArchiveSidebarHeader.tsx`, `ArchiveOrganizationSelector.tsx`, `ArchiveNavigation.tsx`, `ArchiveNavLink.tsx`, `archiveNavItemClass.ts`, `ArchiveSuiteApps.tsx`, `archiveSuiteAppUrls.ts`, `ArchiveUserPopover.tsx`, `ArchiveMobileTopBar.tsx`, `ArchivePageHeader.tsx`, `ArchivePageToolbar.tsx`, `ArchiveConfirmDialog.tsx`, `ArchiveTabs.tsx`, `ArchiveIconButton.tsx`, `ArchiveCard.tsx`, `ArchiveDataTable*.tsx`, `ArchiveStatTile.tsx`, `ArchiveNotice.tsx`, `ArchiveStatusBadge.tsx`, `ArchiveStandaloneLayout.tsx`, `ArchiveErrorPage.tsx`, `archiveButton*Class.ts`, `archiveFieldClass.ts`) and tokens `/projects/archive/src/tailwind.css`.
- Suite sidebar spec: `/projects/billing/docs/20261122_suite-sidebar-redesign.md`.
- Authworks: SolidJS 2, `@solidjs/router` 2, Tailwind v4 (`src/ui/tailwind.css`), Vite SPA; icons `@adaptive-ds/mdi`; dialogs `@corvu-next/dialog` via `#ui/interactive/dialog/*`; `#ui/*` = vendored `./ui/*` (**do not edit `ui/`**). Shell: `src/ui/production/ProductionAuthenticatedShell.tsx` + `productionNavigation*`; shared primitives `src/ui/authenticated/*`; feature screens `src/features/<feature>/ui/`; demo routes `src/ui/demoRouteDefinitions.tsx`.

## Decisions

- **Scope**: all pages (admin org + realm scope, account, invitations, login/* hosted pages, consent, emails preview, demo hub, ui-kit, error/not-found).
- **Evolve, don't fork**: restyle existing primitives in `src/ui/authenticated/` and the production shell in place (keep names, props, test ids where possible). Add new shared primitives there only when missing (confirm dialog, icon button, stat tile, field list, card grid, toolbar, copy-reveal, link card). Same component for demo and production routes.
- **Tokens** (`src/ui/tailwind.css`, keep authworks token names, add archive names as aliases): light background `#fff`, surface `#f7f7f5`, border `#e9e9e7`, hover `#efefed`, foreground `#37352f`, muted-foreground `#6b6a66`, accent `#1b6ec2` (white text ≥ 4.5:1; archive's `#2383e2` fails), danger `#c93232`; dark `#191919` / `#202020` / `#2f2f2f` / hover `#2c2c2c` / fg `#d4d4d4` / muted `#a09f9b` / accent `#529de9` / danger `#f06a6a`. Remap `slate/gray/zinc` scales to warm neutrals (vendored `ui/` uses them). Replace hard-coded cool colors in `src/`. System font, current text sizes. Theme light/dark/system applied at app start, default System; one shared three-way theme toggle everywhere. Focus ring 2px solid accent.
- **Sidebar** (archive/billing spec): rendered once; 220px expanded, `w-16` icon rail collapsed (localStorage `authworks:sidebar-collapsed`); below `lg` off-canvas 220px drawer + compact top bar (closes on navigation + Escape). Realm administrators always see Organization (when an organization is available), Realm, OIDC, and Security & audit sections; the scope switcher chooses the organization targeted by organization links or navigates to the realm.
  - Header row h-11: scope selector = realm + organizations (reuse `ProductionOrganizationSwitcher` data/behaviour; popover with name + initials avatar; collapsed: initials) + collapse button. Demo uses fixture scopes.
  - Nav: grouped sections with small labels (Organization, Realm, Security — all existing destinations, permission-based visibility unchanged), own scroll region. Item `flex h-8 items-center gap-2 rounded px-2 text-sm hover:bg-hover aria-[current=page]:bg-hover aria-[current=page]:font-medium`, icon `size-4 text-muted-foreground`; rail icon-only with `title` + `aria-label`.
  - Pinned "Apps" above footer: Abrechnung, Angebote, Atlas, CRM, Archive (external; authworks not listed; URLs per archive `archiveSuiteAppUrls.ts`). Realm/org admins only.
  - Footer: user popover (initials avatar + name) with account link, theme toggle, logout. Impersonation banner stays.
- **Page layout (admin)**: full width, no max-width wrappers. Sticky compact page header (`h-11 border-b bg-background px-4 md:px-6`, title `text-sm font-semibold lg:text-base`, meta, right actions that wrap on mobile); optional toolbar row (search + filters + sort in ONE row); content `p-4 md:p-6`. Exactly one h1 per page/state (routes that render their own header declare it in the route contract, e.g. `ownsPageHeader: true`).
- **Lists**: many-row entities (users, sessions, events, signing keys, consents, credentials, administrators, roles, teams, service accounts, invitations, activity) → dense full-width tables, row actions as icon buttons at row end, row link to detail. Overview pages (realm home, org overview, configuration index, projects, organizations, OIDC clients) → card/stat grids `grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))]`. Detail pages: header with icon actions + facts definition grid (`grid-cols-[repeat(auto-fill,minmax(12rem,1fr))]`, long values span 2 and wrap) + tabs for sub-sections. Configuration and settings forms are a **settings card grid**: `AuthenticatedSettingsGrid` (`grid-cols-[repeat(auto-fill,minmax(min(100%,26rem),1fr))] gap-3`, a container so 1 column on phones, 2 at ~1024–1440, 3+ at ≥1920) of `AuthenticatedSettingsCard`s (one titled section per card, `border-border-subtle rounded-panel`, a long card may be `wide` = span 2 once the container has ≥3 columns). Fields inside stack label-above-control via `AuthenticatedSettingsRow` (help text under the label, inputs full card width; `inline` for checkbox rows), never label-left gutters. One sticky `AuthenticatedFormFooter` with Save at the end of the form instead of a Save mid-form. Used by OIDC client settings, project overview, login policy / sign-in & security (section panels flow in the same grid); facts grids let `wide` values span 2 columns.
- **Reduce noise**: copy buttons only on hover/focus (keyboard accessible); filter chips → segmented control/select; no boxes-in-boxes; borders over shadows; status as small badges.
- **Destructive actions**: icon button (mdi icon, `aria-label` + `title`) → shared confirm dialog (title, description, specific confirm label e.g. "Revoke session", destructive red only for destructive actions, harmless ones like unlock/reactivate in accent, Cancel, pending, error). No `window.confirm`.
- **Hosted pages** (login steps, consent, invitation accept, logout, fatal/unavailable, focus-shell guards/not-found) — user feedback applied:
  - Keep the **colorful gradient background with the per-screen SVG patterns exactly as on main** (`loginBackgroundNameGet.ts`, `data-login-background`, `loginPage.css`), plus a fitting darker dark variant. Org branding still overrides.
  - Card on top: compact, `max-w-md`, warm tokens, white card in light; in dark a lighter raised surface than the page with **clearly visible border, header divider and input borders**; soft shadow. Primary button = accent.
  - Language select + theme toggle **must not float in the viewport corner**: centered row directly below the card/legal text, card width, no overflow at 390px.
  - Login chooser: "Recent accounts" is a 2-column grid aligned with the method columns below (own methods | providers) in the wide split layout (≥960px), 1 column in the narrow layout; rows keep avatar + email, long emails truncate with `title`.
  - Keep all flows, field names, autocomplete attrs, test ids; `main.login-frame` children `login-card`, `login-legal`, `login-controls`.
- **Demo hub / login index / emails preview**: compact link-card grids with demo header; demo catch-all "Page not found".
- **Account** (`/account`, `/demo/account*`) — user feedback applied: main info first, changes only behind explicit buttons.
  - Compact account header (title, admin link, language, theme, sign-out). No section tab row.
  - Profile card: two columns — left avatar + name + @username/email/phone (copy on hover); right a bounded MFA block separated by a vertical divider (horizontal below `md`): heading "Multi-factor authentication", full-width progress bar, "6/6 methods configured", labelled "Show methods"/"Hide methods" button.
  - Each area (personal info, emails, phones, passkeys, authenticator, linked identities, password, recovery codes, sessions, applications, recent activity, organizations, consents, export, delete) = ONE summary tile in a responsive grid under small section headings (Profile, Security, Devices and applications, Access, Danger zone): **bare large (size-8) accent line icon, no tinted box (as on main; danger tile red)**, title, status shown ONCE as a small badge on the icon's bottom-right (green check = configured/active, red alert = not configured, none for neutral; sr-only text + tooltip; consistent across all security tiles), one read-only facts line (e.g. "2 passkeys · Synced passkey, Device-bound passkey", "avery.stone@example.com (primary) · 1 pending", "7 backup codes remaining", "2 active sessions · Firefox on Linux (this device)", "1 application · Acme Dashboard"); segments don't break internally; no descriptions in summary state. Summaries derive from live data (update after add/remove).
  - **One action button per tile, always with a fitting mdi icon**: Manage (tune icon + chevron for expanded state) reveals the existing management UI inline below the tile spanning the row (`aria-expanded`/`aria-controls`; descriptions may appear there); Edit (pencil), Add (plus), View all (list), Change password, Generate new codes, Download export, Delete account open the existing dialog/action. Recent activity tile previews latest 3 events. Delete confirm disabled until input matches.
  - All management functionality reachable and working (add/edit/remove emails/phones/passkeys/authenticator/identities, password, recovery codes, session/app revoke, org selection/access, consent revoke, export, delete). Demo "Add passkey" must work.
- **Invitations**: list rows + centered accept card.
- **i18n**: all UI text via message keys in all locales (`scripts/uiTextLiteralsCheck.ts`); targeted catalog edits only.
- **Code style**: repo AGENTS.md + `code-style` skill. Existing deps only.

## Dev / verification

- Worktree: `/adaptive/authworks-worktrees/ui-redesign` (branch `feat/ui-redesign`, pushed to origin). Artifacts (screenshots, logs): `/adaptive/authworks-worktrees/artifacts/` (NOT /tmp). Dev server: `cd /adaptive/authworks-worktrees/ui-redesign && UI_PORT=5291 AUTHWORKS_PORT=3291 PORT=3291 nohup bun run dev > /adaptive/authworks-worktrees/artifacts/dev.log 2>&1 &` → `http://localhost:5291`. Only one per worktree; restart only if down.
- Per task: `bun run typecheck`, `bun run check:no-literal-ui-text`, `bunx biome format --write <changed files>` + `bun run format:check`, targeted `bun --conditions=browser test <file>` one file at a time. No e2e, no full `bun run check` per task. Browser check of `/demo/*` pages in scope (1440x900 + 390x844, light + dark = prefers-color-scheme with no `localStorage.theme`).
- Final: full `bun run check`, then `bun run test:e2e`, fix breakages (update tests that only broke from layout; report real bugs).

## Tasks

1. [ ] Before screenshots from `main` → `artifacts/before/` + manifest `artifacts/pages.tsv` (separate dev server on 5491/3491 from `/adaptive/authworks`, stopped afterwards).
2. [ ] Tokens + theme init + shell/sidebar + shared primitives.
3. [ ] Hosted pages (login/consent/invitation accept/focus shell/logout/fatal), demo hub, login index, emails preview, error/not-found.
4. [ ] Account + invitations list.
5. [ ] Admin realm scope (realm home, organizations + detail, administrators, login policy, sign-in, OIDC clients + detail, signing keys, OIDC consents, protocol documents, sessions, events, WhatsApp, activity).
6. [ ] Admin org scope (org overview, users + detail, teams, roles, projects + detail, configuration, machine users/credentials, impersonation, activity).
7. [ ] Consolidation + full browser QA of all `/demo/*` pages + fixes.
8. [ ] Full check + e2e fixes; after screenshots + side-by-side compare → user review.
9. [ ] After approval: commits squash/split, merge to main, cleanup worktree, deploy, live check.

## Status / context

- Recovery remains incomplete: thread activity and shell heredocs were extracted; later shell mutations and nine failed patches need reconciliation, and typecheck, formatting, and unit tests currently fail.
- QA in progress: full check passed before the consent and legal-text readability fixes; mobile consent and users were inspected, but the complete route and interaction pass remains outstanding.
