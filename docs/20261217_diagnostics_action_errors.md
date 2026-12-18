# Debuggable errors, inline action failures, and remaining zitadel-style e2e

## Goal

1. Every problem must be easy to pinpoint: each failed API call / route / page carries a request id that ties the UI
   message, the browser console, and the server log together, with code, op, status and (server-side) stack/cause.
2. A refused action (dialog submit, confirm dialog, menu action) must never replace the whole page with
   "Something went wrong." — it shows inline (dialog `formError` or inline notice). Only load failures and real session
   expiry (401 / `sessions.unauthorized`) may switch the page-wide state.
3. Extend live e2e coverage for the gaps remaining after previous rounds (see `docs/20261217_live_admin_account_oidc_e2e.md`),
   modelled on zitadel `apps/login/acceptance` and `tests/functional-ui` (Cypress console).

## Decisions

- Worktree `/tmp/authworks-diag-CUga`, branch `fix/diagnostics-action-errors`. Never edit `/adaptive/authworks`.
- No new dependencies; use what is in package.json (no logger lib — keep `console.*` with structured objects).
- Never log secrets: no request/response bodies, passwords, tokens, cookies, authorization headers, OTP codes.
  Paths keep the existing redaction (`src/platform/http/httpDiagnosticPathCreate.ts`).
- Request id: server honors an incoming `x-request-id` only if it matches `^[A-Za-z0-9._-]{8,128}$`, otherwise
  generates one. Browser API client sends a generated `x-request-id` on every request. The id is echoed in the
  `x-request-id` response header and in JSON error bodies (`error.requestId`, already in schema).
- Server: add Hono `app.onError` (JSON error body via existing `httpErrorResultCreate`/`platform.internal`, status 500,
  log method, redacted path, requestId, error name/message/stack/cause) and JSON `notFound` for non-UI API paths.
  Diagnostics middleware additionally logs `durationMs`, and for status >= 400 the error `code` and `op` from the body
  when available. Fatal handlers log the stack.
- UI: one shared, translated error notice/detail (message + code + request id, copyable request id) used by
  `ProductionStatePanel` error state and inline action errors. Every failed API Result is logged once to
  `console.error` as `{event:"api.error", op, code, status, requestId, method, path}` (browser only, no bodies).
  Global `window` `error`/`unhandledrejection` handlers and `Errored` boundaries log with `console.error`.
  All copy via `messageTranslate` keys (`scripts/uiTextLiteralsCheck.ts`).
- Step-up/assurance refusals (`sessions.assurance-required`, `organizations.assurance-required`,
  `authorization.insufficient-assurance`) are not plain refusals: pages with an `assurance-required` status switch to it.
- Session-expiry detection: only `statusCode === 401` with code `sessions.unauthorized` (or the platform session codes)
  counts as expired — never message regexes, never `passwords.unauthorized`.
- Deploy target: production (`bun run deploy`, no preview env exists), then `/health` check.

## Constraints for every task

- Several agents may share the worktree: edit only files in your scope.
- Never run `bun run check` or the full `bun run test:e2e`. Run `bun run typecheck`, `bunx biome check <files>`,
  targeted `bun --conditions=browser test <files>` (max concurrency 1). Live e2e: only your own suite via
  `AUTHWORKS_E2E_STATE_DIR=/tmp/authworks-diag-state bun scripts/e2eRun.ts --target local --fresh --only <suite>`.
- Code style: one export per file, subject-first names, Result instead of throws (see `code-style` skill).

## Tasks

1. Server diagnostics (request id honoring, onError, JSON notFound for API paths, richer diagnostics log, fatal
   stacks) + unit tests in `test/platform`. — status: done (`httpServerOnErrorCreate.ts`, `httpServerNotFoundCreate.ts`;
   JSON 404 when non-GET/HEAD or `Accept: application/json`; follow-up in task 6: rename log event `http.error` →
   `authworks.http.error` for consistency)
2. Client diagnostics (send `x-request-id`, `api.error` console log in `src/platform/http/httpApiClientRequest.ts`
   path, global window handlers, `Errored` logging, shared error detail component showing code + request id,
   `ProductionStatePanel` uses it) + tests. — status: done. API: `ProductionErrorDetail({detail, class?})`
   (`src/ui/production/ProductionErrorDetail.tsx`), `productionErrorDetailGet(result: ResultErr)` →
   `ProductionErrorDetailValue {message, code?, requestId?, status?}`; `ProductionStatePanel` optional `errorDetail` prop.
   Browser `api.error` log via `httpApiErrorSink` installed only in `src/ui/main.tsx`.
3. Inline action failures — directory user profile + account: route all remaining `mutate`/`mutateVoid` actions in
   `directoryUserProfilePageStateCreate.ts` through dialog/inline error paths; tighten `resultIsExpired` in
   `accountPageStateCreate.ts`; `AccountDeleteView` refusal stays in dialog. Tests beside
   `directoryUserProfileDialogFailure.test.ts`. — status: done (directory: `actionErrorGet` inline notice for
   confirm/menu actions, `formError` for dialogs; account: strict `resultIsExpired`, refusals in `errorMessage`;
   plain message only — task 4b adopts shared error detail with code + request id)
4. Inline action failures — other admin page states (`projectAdmin`, `oidcAdmin`, `organizationAdmin`, `machineAdmin`,
   `directoryTeams`, `directoryAdminUsers`, `directoryRealmAdministrators`, `directoryRoles`, `admin/ui/adminPage`,
   `impersonationAdmin`, `account/ui/accountAccessProduction`): same rule, with unit tests. Inline errors store a
   `ProductionErrorDetailValue` and render `ProductionErrorDetail`. Split: 4a-1 (project, oidc, organization, machine,
   impersonation admin), 4a-2 (directory teams/admin users/realm administrators/roles, admin/ui/adminPage,
   accountAccessProduction). — status: 4a-2 done (signals `actionRefusal`/`formRefusal`; invitation
   expired/not-found keep their own outcome screens; admin sign-in 401 stays in form); 4a-1 done (`actionError`/`dialogError`,
   new `expired` status in the five page schemas; impersonation banner refusal wired in
   `ProductionImpersonationBannerSlot.tsx`)
4b. Adopt `ProductionErrorDetail` in task 3 inline errors (directory user profile, account); wire route-level
   `errorDetail` (currently unset in `ProductionRouteContent`); check CORS allows `x-request-id`; rename server log
   event `http.error` → `authworks.http.error`. — status: done (events now `authworks.http.error` /
   `authworks.api.error`; shared `ProductionErrorNotice.tsx`; bootstrap `/me` failures become route error; no CORS
   middleware exists — UI is same-origin, no change)
4c. Pre-existing failures + local dev: fix `productionRouteAppStateCreate` "keeps an authenticated account route…",
   `authenticatedCopyButtonStateCreate`, the 8 organization-access runtime tests in `test/ui`, account combined-run
   interference; investigate vite dev proxy `Host` rewrite making realm-scoped calls return `realms.not-found` under
   `bun run dev`. — status: done (`vite.config.ts` proxy `changeOrigin: false`; flaky tests needed `flush()`)
5. Live e2e gaps vs zitadel: console CRUD + refusal regressions (refused admin dialog action shows inline error and
   request id, page stays), error/diagnostics assertions (failed call shows request id that matches response header).
   Register as live suite (`liveActionErrors`). — status: done (13 tests, green twice; `test.fail` marks bug below)
5b. Fix: removing the last project role (and revoking last grant) sets page status `empty`
   (`projectAdminPageStateCreate.ts` `roleDelete` ~469, grant revoke ~354) and blanks the project page; fix shared
   e2e helper `liveOrgAdminSignIn` to retry on `Too many login requests.` (`platform.rate-limited`). — status: done
5c. Investigate `liveOrgAdminPolicy.spec.ts:96` (step-up "Stronger sign-in required" expected after realm password
   policy save) — possible regression from 4a-1 turning assurance refusals inline; and
   `accountAccessProductionStateCreate.ts:228` setting page `empty` after revoking last consent. — status: done (regression fixed: step-up/assurance refusals
   detected by `src/ui/production/productionStepUpRefusalIs.ts` still switch to `assurance-required` page status;
   consent `empty` is correct, no change)
6. Final verification: `bun run check`, full `bun run test:e2e`, browser check of error UI, commits, merge, deploy. —
   status: verified (check green; full local e2e 26 suites green); commit/merge/deploy pending

## Current context

- All implementation tasks done; `bun run check` and full local e2e green in the worktree. Remaining: commits, merge into
  main, production deploy + `/health` check, worktree cleanup.
