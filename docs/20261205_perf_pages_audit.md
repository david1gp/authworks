# Performance audit: all pages (UI + server)

## Goal

Make every authenticated/admin/account/login page feel instant: no blocking waterfalls, no redundant or N+1
requests, no full reloads for internal navigation, no loading flashes on refetch, cheap per-request server work.
Behavior and access rules must stay identical.

## Context

- Worktree: `/tmp/authworks-perf-tC1a` (branch `perf/pages-audit`). All work happens there, never in `/adaptive/authworks`.
- UI: SolidJS 2 + `@solidjs/router` 2.0.0, entry `src/ui/main.tsx`, routes `src/ui/UiRouter.tsx`,
  production shell/guards in `src/ui/production/*`. No query cache; state creators call API clients directly.
- Server: Hono, SQLite (single `bun:sqlite` connection, WAL, synchronous FULL). Schema source of truth:
  `src/platform/storage/storageSchemaCreate.ts`.
- Production-like local env with seeded realm/org/users: `bun scripts/e2eDevEnvironment.ts start [--rebuild]`
  (serves built `dist/ui` from API on `http://login.localhost:5190`; state dir via `AUTHWORKS_E2E_STATE_DIR`).
  Stop with `bun scripts/e2eDevEnvironment.ts stop`. Use a private state dir under `/tmp/$USER/...`.
- No preview environment exists; `bun run deploy` deploys to production (`https://authworks.contentoren.de`).

## Rules for subagents

- Read `AGENTS.md` and follow the `code-style` skill (`/home/david/.pi/agent/skills/code-style/SKILL.md`).
- Use existing libraries from `package.json`; add none.
- Tests: only run focused files, `bun --conditions=browser test <file> --max-concurrency=1`. Add/adjust regression
  tests beside the code. Typecheck with `bun --check`. Format with `bunx biome format --write <files>`.
  Do NOT run `bun run check`, `bun run build` or e2e unless your task says so (the main agent runs them at the end).
- Do not change public API contracts or access rules. Keep diffs minimal and scoped to your task.
- Do not commit; the main agent commits.

## Tasks

1. **Baseline** (browser): measure each page (requests, serial chains, timings, reload vs client nav, shell remount,
   loading flashes, console errors) on the production-like local env. Report table. Also `curl -I` production for
   asset/API cache + compression headers.
2. **UI bootstrap waterfall**: `src/ui/production/productionApplicationContextsCreate.ts` — parallelize independent
   requests; keep results identical.
3. **Admin realm-id + realm home**: reuse bootstrap `realmId` instead of `productionRealmIdResolve` per mount
   (admin, impersonation page + banner); memoize discovery; parallelize `adminPageStateCreate.ts` realm-home loads and
   drop the redundant `sessionCurrent`.
4. **CSRF round trip**: `src/features/sessions/client/sessionBrowserRequest.ts` — cache the CSRF token per
   session (invalidate on CSRF failure/sign-out, retry once); reads that the server doesn't CSRF-check should skip it.
5. **Directory roles N+1**: `directoryRolesPageStateCreate.ts` one `projectRoleList` per project — replace with a
   bulk read if possible while keeping access rules.
6. **Server session hot path**: throttle `sessionLastUsedUpdate` (skip write when updated < 60 s ago); skip
   per-request diagnostics logging for static assets.
7. **Events**: index `events(realm_id, occurred_at)` (+ whatever the queries filter/sort on); page in SQL with LIMIT
   for realm event list.
8. **List N+1 on server**: organizations (`realmAdministratorIs`/membership per row), projects
   (`projectContextAuthorize` per row), teams list loading everything — hoist per-actor checks out of loops.
9. **Loading states**: keep previous content visible (dimmed + overlay) during refetch on filter/page changes instead
   of swapping to the full `ProductionStatePanel` loading panel; no layout shift.
10. **Navigation**: replace internal full reloads (`window.location.assign` in `DirectoryUserProfileView.tsx`,
    `adminActivityProductionStateCreate.ts` reload-retry) with router navigation / refetch; confirm and if real, fix
    shell remount across `/orgs/*`, `/realm/*`, `/admin/*`, `/account/*`.
11. **Code splitting**: lazy-load route trees (demo, admin, login, account) if the router supports it cleanly.
13. **Login waterfall + broken link**: `/login` runs 5 serial requests (discovery, session, discovery?domain,
    whatsapp availability, recent sessions) — parallelize/dedupe; fix `/realm/realm/administrators` link on realm home.
14. **Duplicate reads after bootstrap** (baseline): `sessions/current` 2–3×, `/realms/:id` 2× on /realm,
    `projects?pageSize=100` 2× on realm list pages, `users/summary` 2× on org users, `/me` 3× on /account. Fix at the
    source (reuse bootstrap context / dedupe in-flight in the UI layer only; never in the published library client).
12. **Final verification**: full `bun run check`, production build, browser re-measure vs baseline, e2e dev suite.

## Status

- 2+3, 4, 5, 6, 7, 8, 10 (internal reloads): done
- 1 (baseline), 11: done
- 9, 13: done
- 14: done; review fixes (M1, S1, S4, S5, S6, S8) done; roles URL regression fixed; global mutation reset of GET reuse
- 12: `bun run check` passes; focused browser re-check in progress
- 10 (shell remount across route entries): pending baseline confirmation
- 12: pending
