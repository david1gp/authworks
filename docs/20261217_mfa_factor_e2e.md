# MFA factor selection, password-change hardening, and zitadel-style live e2e (follow-up to 20261217_login_wiring_e2e)

## Goal

Fix the remaining UI → API wiring bugs found in the 2026-12-17 audit (login MFA factor selection, unthrottled
unauthenticated password change, MFA enrollment during login) and extend **unmocked live** e2e coverage modelled on
zitadel `apps/login/acceptance` (`username-password-totp`, `register` complexity rules, `email-verify`, password reset
resend, lockout, passkey via virtual authenticator, MFA setup prompt).

## Decisions

- Work in git worktree `/tmp/authworks-wt-WAve` on branch `fix/login-wiring-e2e`. Never edit `/adaptive/authworks`.
- Live e2e specs run against the real local harness (`e2e/harness/e2eDevEnvironmentEnsure.ts`,
  `http://login.localhost:5190`), registered as `live` suites in `e2e/harness/e2eSuiteRegistryList.ts`. No `page.route`
  mocks. Reuse existing helpers (`e2eMailSinkCodeWait`, `e2eMailSinkLinkWait`, `liveUserFixtureCreate`, etc.).
- MFA factor selection (bug 1): the login UI must select the factor the user picked before starting it. Call existing
  `POST /realms/:r/mfa/challenge/factor` (server `mfaServerAppCreate.ts:~385`) from the login MFA screen before
  email-OTP start, passkey start and TOTP complete (or whenever the user switches factor). Server stays authoritative.
  Only change the server if the factor endpoint cannot be used unauthenticated with the challenge token.
- Password change endpoint (bug 2): `POST /realms/:r/users/:userId/password` must apply the same IP rate limit
  (`passwordLoginRateLimitConsume`) and lockout accounting as `passwordLogin` before/around `currentPassword`
  verification (failed guess counts as failed attempt; locked user refused). Keep the API shape.
- MFA enrollment during login (bug 3): first verify whether the `mfa-enroll` login screen is reachable without a
  session (policy requiring MFA for a user with no factor). If reachable and broken, fix it; if unreachable, document
  and leave.
- TOTP codes in e2e: generate from the enrollment secret using the existing TOTP implementation in `src/features/mfa`
  (no new deps).
- Passkey e2e: Chromium CDP `WebAuthn.addVirtualAuthenticator` (as zitadel `apps/login/acceptance/tests/passkey.ts`).
- No new dependencies; use libraries already in package.json.
- Deploy target: production (`bun run deploy`), no preview env, then `/health` check (same as previous plan).

## Tasks

1. Fix bug 1 (MFA factor selection in login UI) + unit tests + update mocked `e2e/loginProduction.spec.ts` if affected.
   — status: done (adapter selects factor via `/mfa/challenge/factor` before email OTP / passkey / 6-digit TOTP; tracks
   current factor to avoid re-select)
2. Fix bug 2 (rate limit + lockout on unauthenticated password change) + unit tests. — status: done (`guessProtection`
   option in `passwordChange`; shared `passwordLoginFailureRecord`; generic `passwords.unauthorized` refusal)
3. Fix bug 3 (forced MFA enrollment during login). — status: in progress. Finding: when policy requires MFA and the
   user has no allowed factor, `mfaLoginChallengeStart` refuses with 409 `mfa.enrollment-required` (no session, no
   challenge); `passwordPublicErrorDataCreate` strips the remediation; UI shows raw text; `/mfa/enroll` is never
   navigated to and its TOTP enroll/confirm routes need a session. Grace case (`mfaInitSkipLifetimeSeconds`) issues a
   session but never offers setup. Fix (zitadel `/mfa/set?force=true` model): server returns an enrollment-scoped
   challenge (token + permitted factors, `purpose: "enroll"`) instead of the error; add challenge-token-authorized TOTP
   enroll start/confirm (and passkey register if cheap) whose confirm completes the challenge and issues the session;
   UI navigates to `mfa-enroll` on that response. Also map `mfa.enrollment-required` to a localized message as fallback.
   — status: done (purpose `enroll` challenge + `/mfa/challenge/totp/{enroll,confirm}`; passkey-only/no-TOTP policies still refuse
   with the localized `mfa.enrollment-required` message; init-skip grace case left as is).
4. Live e2e: TOTP second factor under default policy (login with TOTP, wrong TOTP, user with TOTP + email OTP picks
   email code) + forced enrollment (required MFA, no factor → `/login/mfa/enroll` → TOTP setup → signed in).
   — status: done (suite `liveTotpMfa`)
5. Live e2e: register complexity per rule, email verify (resend, old link rejected, wrong token), password reset
   resend, lockout after repeated wrong passwords, password-change endpoint lockout. — status: done (suite
   `liveAuthHardening`, `bun scripts/e2eRun.ts --target local --only liveAuthHardening`)
   5b. Localize verify-email invalid token (`verifyEmailSubmit` failure mapper, key `login.verify.invalidLink`, update
   `invalidTokenMessage` in `e2e/liveVerifyEmailResend.spec.ts`) and rule-specific register complexity messages
   (upper/lower/number/symbol); unit test for `passkeyAuthenticationStart` via MFA challenge token without session;
   TOTP enroll screen has two buttons both labelled "Show setup key" (start vs reveal) — make labels distinct.
   — status: done (start button "Start authenticator setup"; passkey MFA start without session only for login-purpose
   tokens). Note: live runs need `--rebuild` after UI changes; recovery rate limit can trip on back-to-back runs
   (`--fresh`).
6. Live e2e: passkey register + passkey login via virtual authenticator. — status: done (suite `livePasskey`; fixed
   `passkeyAuthenticationStart` requiring a session for challenge-token MFA start — needs a unit test, see 5b)
7. Full verification: `bun run check`, `bun run test:e2e`, browser smoke of register/login on local harness.
   — status: done (check green; full local e2e green; browser smoke register → verify → sign in → sign out → wrong password → sign in passed)
8. Commit, merge to main, deploy, health check, cleanup worktree. — status: done
