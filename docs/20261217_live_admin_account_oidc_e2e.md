# Live (unmocked) e2e for OIDC browser flow, account, and admin consoles

## Goal

Verify that the UI is correctly wired to the real API in the areas that today are only tested with `page.route`
mocks (OIDC browser flow + consent, account self-service, org admin, realm admin projects/OIDC clients, machine users,
teams). Fix every bug found. Extend e2e coverage modelled on zitadel (`apps/login/acceptance` Playwright,
`tests/functional-ui` Cypress console specs, `internal/api/oidc/integration_test`).

Builds on `docs/20261216_wiring_audit_e2e.md` and `docs/20261217_login_wiring_e2e.md` (login/register/MFA live
coverage already exists: `liveLogin`, `liveRegistration`, `liveLoginFlows`, `livePasskey`, `liveTotpMfa`,
`zitadelParityMfa`, `zitadelParityPassword`, `liveAuthHardening`, `workflows/*`).

## Decisions

- New specs are **live**: real Hono API + SQLite via the local harness (`e2e/harness/e2eDevEnvironmentEnsure.ts`,
  `http://login.localhost:5190`), no `page.route` / `route.fulfill` for API calls. Register each as a `live` suite
  (target `local`) in `e2e/harness/e2eSuiteRegistryList.ts`. Follow the patterns of existing live specs
  (`e2e/liveLogin.spec.ts`, `e2e/live*Screen.ts` page helpers, `e2e/liveUserFixtureCreate.ts`,
  `e2e/liveDevSystemClientCreate.ts`, mail sink `e2e/harness/e2eMailSink*`, `e2e/workflows/shared/*`).
- Test data is created through the API (like zitadel `addUser`), assertions go through the UI, and important
  side-effects are re-checked through the API (e.g. a locked user really cannot log in).
- Bugs found are fixed in app code (smallest correct change) with a unit/feature test where practical.
- No new dependencies; use what is in package.json.
- Out of scope: external IdP providers (Google/GitHub/…), WhatsApp live, production target runs, UI redesign.
- Deploy: production via `bun run deploy` (no preview environment exists), then health check.

## Approach / constraints for every task

- Worktree: `/tmp/authworks-qa-1KdT`, branch `qa/ui-api-e2e`. Several agents share it: edit only files in your scope;
  shared registry `e2e/harness/e2eSuiteRegistryList.ts` gets one small edit per task (add your suite entry).
- Never run `bun run check` or the full `bun run test:e2e`. Run: `bun run typecheck`, `bunx biome check <files>`,
  targeted `bun test <file>` (max concurrency 1), and only your own suite:
  `AUTHWORKS_E2E_STATE_DIR=/tmp/authworks-qa-state bun scripts/e2eRun.ts --target local --fresh --only <suite>`.
- The harness uses fixed ports (API 5190, UI 5174) and a run lock: only one e2e run at a time. If the run lock is
  busy, wait (sleep 60) and retry; never kill another agent's run.
- For debugging a single spec you may use `bunx playwright test <file> -g "<name>"` only while the harness server
  is up via the e2eRun flow; prefer `--only`.

## Tasks

1. OIDC browser flow live (suite `liveOidcBrowser`): create an OIDC web client (PKCE) via API, `/oauth2/authorize`
   → real login UI → consent approve → redirect with code → token → userinfo/ID token claims; consent deny →
   `access_denied`; unknown client / unregistered redirect_uri → error (no redirect); second authorize with existing
   session skips login (and consent if remembered); refresh rotation; end_session with `id_token_hint` →
   session gone (next authorize shows login). — status: done (no app bugs)
2. Account self-service live (suite `liveAccount`): profile edit persists (reload + API); add secondary email +
   verify via mail sink; change password then old fails / new works; sessions list shows current + second session,
   revoke the other; consented app listed and revoke works; TOTP enroll/remove from security page. — status: done
   (fixed: email verification link consumed by wrong tile state; security tiles collapsed after mutations)
3. Org admin console live (suite `liveOrgAdmin`): create human user via UI → can log in; lock → login rejected,
   unlock → works; deactivate/reactivate; delete; login policy registration off → register hidden/refused;
   password complexity change → enforced at registration/password change; membership role change; domains and
   branding save persist. (zitadel humans.cy, login-policy.cy, password-complexity.cy) — status: done (fixed:
   domain TXT record lost after claim; dialog failures replaced whole user profile; account change-password ignored
   realm policy for non-admins)
4. Realm admin projects + OIDC clients live (suite `liveRealmAdmin`): create project, roles, application/OIDC
   client via UI, rotate secret, edit redirect URIs; grant role to a user; the created client then completes an
   authorize→token flow and the ID/access token carries the role claim (zitadel projects.cy, applications.cy).
   — status: done (no app bugs)
   4b. Check: a user with enrolled TOTP signed in with password only and got no MFA challenge unless the org policy
   requires TOTP. Zitadel always challenges an enrolled second factor. Verify against policy semantics; fix if it is
   a bypass. — status: done (bug: default MFA policy mode was `disabled`; now `optional`, enrolled factors are
   challenged; explicit `disabled` kept as operator opt-out)
5. Machine users + teams live (suite `liveMachineTeams`): create machine user via UI, create PAT/API key/client
   secret, use it against the API (client_credentials token works; revoked key fails); teams create, add/remove
   member. Also register orphan `e2e/teamsAdminProduction.spec.ts` in the `admin-local` suite (fix if failing).
   — status: done (no app bugs)
6. Hardening: (a) Origin check defense-in-depth for unauthenticated cookie-mode POSTs (login, MFA challenge,
   passkey, email OTP): reject when an `Origin` header is present and does not match the public origin; unit
   tests. (b) Runtime guard from wiring-audit task 5c: local mocked suites fail on any API request not handled by
   a mock (no silent vite-proxy 502) and on `invalid schema` console errors. — status: (a) done (global
   `sessionBrowserModeOriginMiddlewareCreate` in `serverApplicationCreate.ts`), (b) done (auto fixture
   `e2e/harness/e2eLocalApiGuardInstall.ts`; fixed mocks in 7 specs, no app bugs)
7. Harness fixes (orchestrator test order, lock-before-fresh, purge discarded checkpoints, registry coverage test)
   — status: done. Final: `bun run check`, full `bun run test:e2e`, fix, commits, merge to main, deploy, health.
   — status: check + full e2e green (fixed: realm-admin org list only loaded first page; service-user login 429
   retry in e2e workflow client); merged to main, deployed to production, health ok

## Current context

- Baseline on main `e976133e`: `bun run check` green (2263 unit tests), `bun run test:e2e` green (19m).
- Live suites test the prebuilt `dist/ui`; after UI code changes run e2eRun once with `--rebuild`.
- Unit tests must run with `bun --conditions=browser test` (plain `bun test` gives false failures in UI tests).
- `/demo/*` is served in production (`src/platform/http/uiStaticServerAppCreate.ts:105`); left as-is, reported.
