# Fewer requests per admin page

## Goal

Cut requests per admin page by (a) keeping slow-changing lookup data across client navigation and (b) folding
dependent/companion reads into one response, without changing access rules. Target: client navigation to a typical
admin page makes 1–2 requests; revisits within the cache window make only the page's primary list request.

## Context

- Worktree: `/tmp/authworks-perf2-ARd3` (branch `perf/page-requests`). Never edit `/adaptive/authworks`.
- Previous pass: `docs/20261205_perf_pages_audit.md`. Existing UI GET reuse layer:
  `src/ui/production/productionApiFetchReuseCreate.ts` (+ `productionApiFetchReuse.ts`, `productionApiFetch.ts`,
  `productionApiFetchReset.ts`), 2 s window, cleared by any non-GET from any client via
  `productionFetchMutationResetInstall.ts` (installed in `src/ui/main.tsx`).
- Measured on `/orgs/:slug/users` full load (after previous pass): bootstrap (discovery, sessions/current, realm,
  organizations) + sessions/current again, users/summary ×2, organization-roles, projects?pageSize=100,
  projects/roles?projectIds= (waits for projects), users list, teams. On production `/account`: `/me` ×4,
  `sessions/current` ×2, `/organizations` ×2.
- Production-like local env: `bun scripts/e2eDevEnvironment.ts start [--rebuild]` (http://login.localhost:5190),
  private `AUTHWORKS_E2E_STATE_DIR` under `/tmp/$USER/`.

## Decisions

- Lookup cache = extend the existing reuse layer with a per-endpoint TTL policy (no new query library). Lookup
  endpoints (organization roles, projects list, project roles, teams list, realm, organizations list, users summary)
  keep responses 60 s; everything else stays at the 2 s window. Any non-GET from any client clears everything (already
  true). Also clear when the tab becomes visible again (`visibilitychange`) and on sign-out.
- Companion data via additive, optional query flags on existing endpoints (public schemas stay backward compatible):
  `include=summary` on the organization users list, `include=roles` on the projects list. Same authorization as the
  standalone endpoints.
- Duplicates (`sessions/current`, `/me`, `/organizations`) fixed at the source by reusing bootstrap context values.

## Rules for subagents

- Read `AGENTS.md`; follow `/home/david/.pi/agent/skills/code-style/SKILL.md`. Use existing libraries only.
- Focused tests only: `bun --conditions=browser test <files> --isolate --max-concurrency=1`; typecheck `bun --check`;
  `bun run scripts/uiTextLiteralsCheck.ts`; `bunx biome format --write <changed files>`. No `bun run check`, no
  build, no e2e, no commit (main agent does these). Other agents edit other files in parallel: stay in scope, never
  revert others' changes.
- If `test/libraryExports.test.ts` counts client methods, update it when adding methods.

## Tasks

1. **Lookup cache policy** in the reuse layer (TTL per endpoint pattern, visibility clear, size cap, tests); make
   sure every production page client that reads lookup endpoints goes through `productionApiFetch`.
2. **Companion includes**: `include=summary` on org users list; `include=roles` on projects list; users page and
   roles page use them (drop the separate summary/project-roles requests; remove the duplicate summary call).
3. **Duplicates at source**: second `sessions/current` on admin pages, `/me` ×4 and `/organizations` ×2 on
   `/account` — reuse bootstrap context.
5. **Stale-while-revalidate page data**: each page state remembers its last-good data in memory keyed by
   realm + user + page identity + query; on (re)visit it renders that immediately inside the existing
   `ProductionReloadRegion` (dimmed + spinner, `reloading` true), refetches in background, swaps in fresh data (or shows
   the error). Unseen pages keep the normal loading panel. Cleared on sign-out/user switch. Replace the localStorage
   caches in directory users/roles pages with the same in-memory mechanism (no user data on disk).
4. **Verify**: `bun run check`; browser re-measure (full load, client nav, revisit) on all admin pages + regression
   checks (mutation freshness, sign-out, reload states).

## Status

- 1: done (lookup TTL 60 s; sessions/me/events/oauth2 never reused)
- 2: done (users list include=summary; projects include=roles; roles state mounts only on roles screen)
- 3: done (bootstrap handoff, 10 s window, cleared by mutation reset)
- 5: done (all admin/oidc/machine/impersonation/profile/account pages; any non-GET clears the page store; secrets
  excluded from snapshots; localStorage caches removed)
- 4: `bun run check` passes; browser measurement in progress
