# Login/register wiring fixes and live e2e coverage (follow-up to 20261216_wiring_audit_e2e)

## Goal

Make sure the hosted login UI is correctly wired to the real API (register, verify email, login, forced password
change, password reset, OTP email link), fix every bug found, and extend **unmocked live** e2e coverage modelled on
zitadel `apps/login/acceptance` (username-password, register, email-verify, password-change-required, password reset).

## Decisions

- Builds on `docs/20261216_wiring_audit_e2e.md` (tasks 6a remainder / 6b there are continued here).
- Live e2e specs run against the real local server harness (`e2e/harness/e2eDevEnvironmentEnsure.ts`,
  `http://login.localhost:5190`), not `page.route` mocks. Register them as `live` suites in
  `e2e/harness/e2eSuiteRegistryList.ts` (target `local`).
- Mail codes/links in live e2e: read from the server's no-SMTP fallback (verification/recovery/OTP links logged to the
  server console, see `src/compositions/serverApplicationCreate.ts`) or from a test-only sink exposed by the harness.
  Prefer whatever already exists; add a minimal file/log sink in the harness only if nothing exists. Never in prod code
  paths reachable in production.
- Forced password change (bug A): the UI must not call the protected `/realms/:r/me/password` without a session.
  Use the existing unauthenticated `POST /realms/:r/users/:userId/password` (requires `currentPassword`) with the
  `userId` from the login `authentication` response, then re-run password login with the new password so a session /
  MFA challenge is produced, then continue the interaction. Server changes only if the response lacks `userId`.
- Password policy (bug C): UI fetches public `GET /realms/:r/password-policy` and validates against `minimumLength`
  (fallback to server default if fetch fails); map `passwords.invalid` to a localized policy message.
- Rate limiting (bug D): server refuses to start in production without `AUTHWORKS_SYSTEM_SECRET` (prod env already has
  it — verify before deploying).
- No new dependencies; use libraries already in package.json. No preview environment: final deploy is production
  (`bun run deploy`), then health check.

## Findings to fix

- A. Forced password change calls protected `/me/password` without a session (`src/features/login/ui/loginApiCreate.ts`
  ~153, `loginPageStateCreate.ts` ~454, mocked in `e2e/loginProduction.spec.ts` ~655).
- B. OTP email link `/login/otp?...` (`src/features/email/server/emailDeliveryCallbacksCreate.ts:88`) has no route in
  `src/features/login/model/loginPathResolve.ts` (only `/email-otp`, `/email-otp/code`). Fix the link (and
  `test/features/emailDelivery.test.ts:95`, `src/features/email/fixtures/emailOtpPreviewFixture.ts:15`), and make sure
  the target screen consumes the query params.
- C. UI hard-codes min password length 8 (`loginPageStateCreate.ts` ~458/477/851), server default 12;
  `passwords.invalid` not mapped in `loginServerErrorKeyGet.ts`.
- D. Login/register IP rate limiting silently disabled without system secret.
- H. (suspected) MFA email OTP second factor: `onEmailOtpDelivery` is not wired to any mail callback, so
  `POST /mfa/challenge/email-otp/start` may never deliver a code. Verify and wire it to email delivery (with the no-SMTP
  console fallback) if so.
- I. Self-registration with `organizationId` (org login page "Create an account for {org}") never creates an
  organization membership → `sessionIssue` rejects every org-scoped sign-in (401, raw text "The session organization
  context is invalid."). Decision: zitadel model — registration into an org whose login policy allows registration grants
  the base `member` membership (atomically with user creation, via the organizations feature's public surface). Also map
  the org-context session error to a localized message.
- G. `passwordSubmit` clears the password field before the request (`loginPageStateCreate.ts` ~441) → keep it on
  failure.

## Tasks

1. Fix A + G (UI + any needed server tweak), unit tests, update mock in `loginProduction.spec.ts`. — status: done
   (forced change → `POST /realms/:r/users/:userId/password` then re-login with new password)
2. Fix B (OTP link route) + tests. — status: done (link → `/login/email-otp/code?challenge_id=<uuid>`, screen seeds
   challenge id from URL; only passwordless sign-in OTP is mailed, MFA email OTP delivery has no mail callback)
3. Fix C (policy-driven validation + error mapping) + tests. — status: done (policy fetched on discovery;
   `passwordPolicyDefaults` moved to `src/features/passwords/public/`)
4. Fix D (production guard for system secret) + test. — status: done (`src/platform/secrets/systemSecretProductionValidate.ts`;
   before deploy: confirm prod env on server has `AUTHWORKS_SYSTEM_SECRET`)
   4b. Verify/fix H (MFA email OTP delivery wiring) + test. — status: done (real bug; `onMfaEmailOtpDelivery` wired, mail
   links to `/login`, dev console fallback logs `mail delivery disabled (dev)` with the code;
   `src/features/mfa/emailOtpComposed.test.ts`)
5. Live e2e specs (unmocked, zitadel-style screen helpers + user fixture). Split:
   5a. mail sink helper + register → verify email → login; register too-short password rejected (UI + server);
   password reset via emailed link → login with new password. — status: done except register→login (blocked by I).
   Suite `liveRegistration`; mail sink reads `<stateDir>/dev/server.log` (`e2e/harness/e2eMailSink*.ts`).
   5a-fix. Fix I, rerun `liveRegistration`. — status: done (`organizations/server/organizationMembershipBaseGrant.ts`
   in register tx; server now enforces org `allowRegistration`; non-member org sign-in → `sessions.organization-forbidden`
   403 → `login.error.organizationAccessDenied`). liveRegistration 5/5.
   5b. forced password change on login (+ complexity rejection) → session; email OTP second factor (enable for user,
   password login → code from sink → session; wrong code rejected); logout → protected page requires login. —
   status: done (suite `liveLoginFlows`; logout already in `liveLogin`)
6. Final verification: `bun run check`, full `bun run test:e2e`, fix, commits, merge to main, deploy, health. — status:
   done (merged `5af1e70c`, deployed to production, health ok, production e2e green)

## Current context

- All tasks done; merged to main and deployed (`5af1e70c`). Live suites: `liveRegistration`, `liveLoginFlows`.
- Open follow-ups (not in scope): no password-changed / lockout notification mails; `ops/prod/install.bash` does not
  check `AUTHWORKS_SYSTEM_SECRET` (server refuses at boot instead).
- Closed later: a new external-provider account gets `member` on the flow's organization when its registration is open
  (`externalIdentityMembershipComposed.test.ts`). Existing accounts are not backfilled.
  A provider start that omits the organization keeps the one of the running OIDC request
  (`externalIdentityHostedSignInMembership.test.ts`).
  A sign-in reads provider, login policy and OIDC request again after the token exchange, in the transaction that
  creates the account and session; a change in between refuses it.
