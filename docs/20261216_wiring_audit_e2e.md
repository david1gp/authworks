# Wiring audit, SMTP, and zitadel-style e2e coverage

## Goal

Verify that the UI is correctly wired to the API, that registration and login work end to end, fix every bug found, and
extend e2e coverage modelled on zitadel's login acceptance (`apps/login/acceptance`) and Go integration tests.

## Decisions

- Production deploy at the end (`bun run deploy`); there is no preview environment.
- SMTP: configure real mail via the Stalwart server documented in `~/cs` with sender `auth@contentoren.de`.
  Registration must never silently dead-end: when mail is not configured outside production, log verification/recovery
  links to the server console; production refuses to start without mail config when registration is enabled.
- Remove unused alias routes: `GET /api/v2/bootstrap`, `POST /organizations/invitations/accept`,
  `POST /organizations/invitations/decline`, `POST /organizations/switch`, `/oidc/logout`, `/oidc/introspect` aliases
  (keep the canonical routes the UI/clients use). Remove their tests/docs references too.
- New live e2e specs are added to the regular `bun run test:e2e` registry (slower runtime is accepted).
- Use existing libraries from package.json; do not add new dependencies unless unavoidable.

## Known findings (from exploration)

1. `vite.config.ts` dev proxy only covers `/.well-known`, `/api`, `/organization-discovery`, `/realms`; missing
   `/oauth2`, `/system`, `/oidc`, `/organizations`, `/idps`, `/consents`, `/mcp`, `/health` → consent and OIDC resume 404
   under `bun dev`.
2. `src/compositions/serverApplicationCreate.ts:152-159` wires verification/recovery callbacks only when mail config
   exists → silent dead end.
3. `PUT /realms/:r/users/:u/password` uses `userPasswordManageMiddleware` identical to basic auth middleware
   (`src/features/passwords/server/passwordServerAppCreate.ts:82-91`); confirm `passwordSet` enforces admin permission.
4. Many local e2e specs mock the backend with `page.route`; no contract test ties mocks to server schemas.

## Tasks

1. Baseline: worktree setup, `bun run check`, `bun run test:e2e`; list failures. — status: done
   1b. Fix baseline failures: 11 Biome format errors on main; account e2e failures
   (`e2e/accountAccessProduction.spec.ts:106` org selector + 502 on `/realms/:r/organizations`;
   `e2e/accountDemo.spec.ts:177` timeout + invalid schema for `/me/organizations`;
   `e2e/accountProfilePages.spec.ts:83` stale `aria-controls` after select). Remaining e2e suites never ran
   (harness stops on first failing suite). — status: done (all suites green in targeted reruns; open: proxy 502s
   for unmocked `user-42` profile requests in productionShells and OIDC protocol-docs organization request → 5c)
2. Dev proxy fix (finding 1) + dead-route removal. — status: done (invitation accept/decline were first kept for the
   org API client + CLI; later removed because they let an anonymous token holder name any user ID. Client and CLI use
   the signed-in `/me` routes, which require the invited, verified email.)
3. Mail: no-SMTP fallback + production guard (finding 2); Stalwart SMTP config for production env. — status: done
   (prod env contains SMTP + `AUTHWORKS_EMAIL_GENERATOR_BASE_URL` keys). Production refuses to start without mail
   config.
4. Security: `passwordSet` authorization (finding 3) + tests. — status: done (no escalation; action enforces
   `userManage` + realm admin; regression tests in `src/features/passwords/actions/passwordChange.test.ts`)
5. Contract test: login/session mock payloads validated against server valibot schemas (finding 4). — status: partial
   (`test/e2eHarness/e2eMockContract.test.ts` covers CSRF + recent sessions only). Follow-up 5b after task 1b: extract
   inline `page.route` payloads of all mocked specs into shared fixture modules under `e2e/fixtures/` and validate every
   one (path+method registered, body matches public response schema). — status: partial (pattern
   `e2e/fixtures/e2eRouteFixture.ts` + `test/e2eHarness/e2eRouteFixtureContractCheck.ts`; per-group
   `test/e2eHarness/e2eMockContract<Group>.test.ts`). Manual extraction stops here; remaining inline mocks are covered
   by 5c.
   5c. Runtime e2e guard (replaces exhaustive manual extraction): one shared Playwright fixture used by all specs that
   fails a test on (a) any API request (server route prefixes) not handled by a mock in local suites (no more silent
   vite-proxy 502s), (b) any console error / pageerror from UI client schema parsing ("invalid schema"), and
   (c) a unit test asserting UI client response parse schemas are the server's public schemas (or structurally
   accept them). — status: todo
   Task 5 overall: partial (5c todo).
6. (split: 6a = register→verify→login, unknown user, wrong password, logout, forced change, password reset;
   6b = TOTP setup+login+wrong code, email OTP second factor, lockout, admin-locked user)
   Live e2e specs (UI, unmocked, real server): register→verify→login; unknown user; wrong password; forced password
   change + complexity rejection; password reset; TOTP setup + login + wrong code; email OTP second factor; lockout;
   logout. — status: partial (6a `liveLogin` covers unknown user, wrong password, logout; rest of 6a (register→verify
   →login, forced change, password reset) + 6b todo)
7. (status: done — `*Composed.test.ts` in users, passwords, mfa; OIDC covered by existing conformance tests)
   API-level tests (bun test, real temp server/sqlite): sessions create/revoke/expire; OIDC code→token, refresh,
   revoke, end-session, consent; admin lock/deactivate/delete → login rejected. — status: done
8. Fix bugs surfaced by tasks 1, 6, 7. — status: done. Fixed: optional-MFA enforcement (optional policy
   skipped the challenge for enrolled TOTP), Corvu select dangling `aria-controls`, stat-tile accessible name, admin
   activity memory key, confirm-dialog cleanup, light-theme + login muted-text contrast.
9. Final verification, commits, merge to main, deploy to production, health check. — status: done
   Order: finish 6a → commit branch (conventional commits) → merge `feat/ui-redesign` (user's finished, pushed
   design work, 18 commits, worktree `/adaptive/authworks-worktrees/ui-redesign`) into `fix/wiring-audit-e2e` →
   resolve conflicts (keep redesign UI; adapt our e2e selectors/fixtures to it) → `bun run check` + full
   `bun run test:e2e` → fix → fast-forward main → add SMTP keys to prod env → `bun run deploy` → health.
   6b and 5c after deploy if time allows.

## Current context

- Worktree: `/home/david/.t3code/worktrees/authworks/fix-wiring-audit-e2e-ec526880de112763`, branch
  `fix/wiring-audit-e2e`. Several agents share it: edit only files in your scope, do not run `bun run check` or the full
  e2e suite; run targeted tests (`bun test <file>`), `bun run typecheck`, and `bunx biome check <changed files>`.
- Full e2e takes ~10+ min; `scripts/e2eRun.ts` supports `--only <suite>`. Only the agent assigned e2e work runs e2e.
- Mail infra: sender mailbox `auth@contentoren.de` on Stalwart (existing, shared with Zitadel; verified). SMTP env keys in `/servers/contentoren-server/authworks/state/stalwart-smtp.env` (600). Prod env file:
  `/home/authworks/.config/authworks/authworks.env` on contentoren-server (root SSH needed); SMTP keys not yet added.
- Prod: `bun run deploy` → `prodctl deploy` (broker 78.159.110.222:205), service on loopback 8302.
