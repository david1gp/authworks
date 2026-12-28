# @adaptive-ds/authworks

This package is an independent identity API built with Hono and Valibot. It is not ZITADEL-compatible, not a ZITADEL client, and not a protobuf/ConnectRPC compatibility layer. You can run it as a Hono server, import it as a typed client, or use it from a CLI. It is one Bun package, with features that own their routes, schemas, events, and tests.

This is an alpha backend with reset-only storage. Destructive schema changes and database resets remain allowed until a later plan preserves a database. This release has no migrations, upcasters, or upgrade paths. Current-state SQLite tables stay authoritative, with an append-only event log for domain facts that never contains secrets.

## Planned capabilities

- Users, passwords, sessions, recovery, and rate limits
- Email OTP, social login, recent accounts
- Realms, organizations, memberships, roles
- OIDC clients, PKCE, tokens, discovery, JWKS, logout
- TOTP, recovery codes, passkeys, step-up
- Machine users, PATs, client credentials, grants

## Contracts

Canonical failures use `ResultError` with stable `{feature}.{slug}` codes. Messages never determine a code or HTTP status. OAuth/OIDC protocol errors remain separate from management API errors.

HTTP error responses preserve the code, operation, details, status, request ID, retryability, and relevant headers. Clients do not parse localized messages or expose secrets.

Every list uses `{ items, nextPageToken }`. Each list has a hard maximum page size, deterministic tie-break ordering, opaque cursors, and validated filter and sort query contracts.

PATCH follows one rule. Omitted fields preserve their current values. `null` clears a value only where the schema allows it. Arrays replace the existing arrays. Empty patches fail with a stable code.

Public origin resolution keeps a configured pathname. Configured host and port go to `Bun.serve`. Importing the server module does not open the database, and an initialization failure terminates startup.

`public/` is the transport-contract directory, not the published package. Its files may import Valibot, `public/` files from the same feature, another feature's `public/` files, and shared platform transport contracts only.

Package exports use an explicit allowlist. `.` is a thin root containing `packageName` plus shared result and HTTP error contracts. `./library` aliases `.`. Named feature paths remain, including `./users`, `./organizations`, `./oidc`, and `./directory`, along with the other current feature barrels. `./server`, `./cli`, and `./package.json` remain. `./features/*` and `./*` are not exported. Mail transport factories (`smtpMailDeliveryPortCreate`, `imapMailReceivePortCreate`) depend on node-only mail libraries and are server-output only; the `./email` library barrel publishes just the generator client and render contracts.

## Install

```bash
bun add @adaptive-ds/authworks
```

## Scripts

```bash
bun run dev       # start the server entry
bun test          # bun tests
bun run test:build # build and test distributable outputs
bun run test:all  # source and distributable tests
bun run build     # emit dist/
bun run format   # bun fmt
bun run lint     # bun lint
bun run check    # repository checks
bun run release  # git-cliff changelog + tag
bun run deploy   # prodctl deploy plus CLI rollout to configured targets
bun run deploy:preflight # check + smoke preflight, run before deploy when needed
bun run deploy:cli # roll out only the CLI to configured targets
```

Realm-scoped API calls resolve the realm from the request `Host` header. Under `bun run dev`, open the UI at the
host of the realm's domain (for example `http://login.localhost:5173` for a realm with domain `login.localhost`), not
`localhost`; otherwise the API answers `realms.not-found`. The Vite proxy forwards the browser's `Host` unchanged.

`bun run check` runs formatting, UI-literal, type, test, build, and build-output
checks. Its test commands pass `--max-concurrency=1`.

### End-to-end tests

`bun run test:e2e` provisions the isolated local harness at `http://login.localhost:5190` and runs its suites. `bun run test:e2e:production` explicitly targets production and mutates test-owned data there. The runner defaults to `local`; only `local` and `production` are valid targets. It refuses known local/production URL mismatches.

To direct live suites to an already-running server, set `AUTHWORKS_E2E_BASE_URL` when invoking the local runner, for example `AUTHWORKS_E2E_BASE_URL=http://127.0.0.1:5180 bun run test:e2e`. The runner still provisions the local harness and its credentials; the target server must accept those credentials. Use `-- --only <suite>` to select a suite.

Suites are either `local` (vite UI on `127.0.0.1:5174` with `page.route` mocks and in-process fixture servers) or `live` (real server). Only live suites run with `--target production`; local suites never reach production and run on the local target only. The vite webServer proxies unmocked API calls to the harness API (port 5190, override with `AUTHWORKS_E2E_API_PORT`) and refuses to reuse a server already on its port unless `AUTHWORKS_E2E_REUSE_SERVER=1`.

## Deploying the CLI

The `authworks` CLI can be installed per user or once per machine. Targets come
from the environment only, so a fresh clone deploys nothing until it is
configured.

Copy `.env.deploy-cli.example` to `.env.deploy-cli` (gitignored) and list the
targets, space separated:

| target             | installs to                                                                    |
| ------------------ | ------------------------------------------------------------------------------ |
| `local`            | `~/.local/share/authworks-cli` plus `~/.local/bin/authworks`                   |
| `system`           | this machine, system-wide; requires root                                       |
| `user@host`        | that account on that host, per user, over ssh                                  |
| `user@host:system` | that machine, system-wide, over ssh (the account must write the system prefix) |

```bash
cp .env.deploy-cli.example .env.deploy-cli
# AUTHWORKS_CLI_DEPLOY_TARGETS="local"
bun run deploy:cli --dry-run
bun run deploy:cli
```

The bundle is built once from `src/outputs/cli.ts` and installed to every
target. Each install writes a release directory, verifies `<binary> --version`
from that release, then swaps the symlink atomically, so a failed install never
replaces a working CLI. System-wide installs keep the last three releases.

List a target in `AUTHWORKS_CLI_REQUIRED_TARGETS` to make its failure fail the
run; unlisted failures only warn. With no targets configured the deploy is a
no-op. `bun run deploy` runs the service deployment and then the CLI rollout.

Override the system locations with `AUTHWORKS_CLI_SYSTEM_PREFIX` (default
`/opt`) and `AUTHWORKS_CLI_SYSTEM_BIN_DIR` (default `/usr/local/bin`). Point the
config elsewhere with `AUTHWORKS_CLI_DEPLOY_ENV_FILE`. The file is parsed as
text and never sourced, and per-user credentials stay in `~/.config/authworks/`.

## Production deployment

The repository-managed deployment is one Bun service behind one Caddy HTTPS
site. The systemd user unit stores the SQLite database and its WAL sidecars in
`~/.local/share/authworks/authworks.sqlite`; this directory must be included in
the host's backup plan.

Create `~/.config/authworks/authworks.env` locally with mode `600` and never
commit it:

```dotenv
AUTHWORKS_PUBLIC_ORIGIN=https://auth.example.com
AUTHWORKS_SYSTEM_SECRET=replace-with-a-secret
# Required transactional email delivery in production (Stalwart).
AUTHWORKS_EMAIL_DELIVERY_ENABLED=true
AUTHWORKS_EMAIL_GENERATOR_BASE_URL=https://email-generator.contentoren.de
AUTHWORKS_EMAIL_SMTP_HOST=email.contentoren.de
AUTHWORKS_EMAIL_SMTP_PORT=587
AUTHWORKS_EMAIL_SMTP_SECURITY=starttls
AUTHWORKS_EMAIL_SMTP_USERNAME=auth@contentoren.de
AUTHWORKS_EMAIL_SMTP_PASSWORD=replace-with-a-secret
AUTHWORKS_EMAIL_SMTP_FROM=auth@contentoren.de
```

Production refuses to start without transactional email. Outside production, disabled mail is logged to the server console, including sensitive links and codes. The SMTP settings above configure Stalwart and the deployed email generator. When the
SMTP host is an IP or alias whose certificate belongs to another name, set the optional
`AUTHWORKS_EMAIL_SMTP_TLS_SERVERNAME` to that certificate name so TLS verification keeps working. The optional
footer names are `AUTHWORKS_EMAIL_FOOTER_HOMEPAGE_TEXT`, `AUTHWORKS_EMAIL_FOOTER_HOMEPAGE_URL`,
`AUTHWORKS_EMAIL_FOOTER_HOMEPAGE_SUBTITLE`, `AUTHWORKS_EMAIL_FOOTER_LANGUAGE`, and
`AUTHWORKS_EMAIL_FOOTER_LEGAL_SIGNATURE`; invitation sender overrides are
`AUTHWORKS_EMAIL_INVITATION_SENDER_EMAIL` and `AUTHWORKS_EMAIL_INVITATION_SENDER_NAME`. Credentials are read only
from the uncommitted environment and are never stored in the repository.

The real Mailcow send/receive check is separate from the default suite. It is skipped unless
`AUTHWORKS_MAILCOW_E2E_ENABLED=true` and reads these uncommitted environment names:
`AUTHWORKS_MAILCOW_SMTP_HOST`, `AUTHWORKS_MAILCOW_SMTP_PORT`, `AUTHWORKS_MAILCOW_SMTP_SECURITY`,
`AUTHWORKS_MAILCOW_SMTP_USERNAME`, `AUTHWORKS_MAILCOW_SMTP_PASSWORD`, `AUTHWORKS_MAILCOW_IMAP_HOST`,
`AUTHWORKS_MAILCOW_IMAP_PORT`, `AUTHWORKS_MAILCOW_IMAP_SECURITY`, `AUTHWORKS_MAILCOW_IMAP_USERNAME`, and
`AUTHWORKS_MAILCOW_IMAP_PASSWORD`. Use the `it@contentoren.de` mailbox for SMTP and the
`auth@contentoren.de` mailbox for IMAP; `AUTHWORKS_MAILCOW_IMAP_MAILBOX` optionally selects a mailbox other than
`INBOX`.

Run it explicitly with `AUTHWORKS_MAILCOW_E2E_ENABLED=true bun run test:mailcow`. Never commit these values.

After building from the conventional `~/adaptive/authworks` checkout, install
and start the repository-managed service:

```bash
bun run build
bash ops/systemd/install.bash
```

Configure the Caddy service with `ops/Caddyfile`, setting
`AUTHWORKS_PUBLIC_HOST` to the same host as `AUTHWORKS_PUBLIC_ORIGIN`. Caddy
terminates HTTPS and proxies only to `127.0.0.1:3000`; it obtains certificates
for that single public origin. Do not put the system secret in Caddy or the
repository. After a release, rebuild and restart with
`systemctl --user restart authworks.service`.

`bun run deploy` is the one documented deploy command. It runs only
`prodctl deploy`, whose units, health path, and install steps live in
`ops/prod/prodctl.json`. Run the `ops/deploy.sh` preflight separately with
`bun run deploy:preflight` when needed (`bun run check`, plus the public
smoke when `AUTHWORKS_SMOKE_URL` is set).

The production unit sets `BUN_OPTIONS=--dns-result-order=ipv4first`, because
`https://www.googleapis.com/oauth2/v3/certs` answers 403 over the server's IPv6 egress and 200 over IPv4. The setting affects
only this service and takes effect with the unit installed by a deploy.

### Rollback and registration verification

To roll back, first look up the commit of the previous release: the deployment notes of the installation record it, and
`prodctl status authworks` shows the commit that runs now, so note it before every deploy. Then deploy that commit from a
separate worktree, so that the current checkout stays untouched. Deploy only the service with
`bash ops/prodctl/deploy.bash`; `bun run deploy` would also roll the CLI of that old commit out to the configured
targets:

```bash
git worktree add ../authworks-rollback <previous-release-commit>
cd ../authworks-rollback
bash ops/prodctl/deploy.bash
prodctl status authworks
```

Then check `curl -fsS https://auth.example.com/health` (your public origin) and sign in once with Google. Roll back
code only: do not restore an older database over newer data. Sessions that were revoked stay revoked, so those users
sign in again.

Releases up to `afaa8b3e`, including the `dfd041fd` hotfix built on it, verify emails without recording registration verification, and they import users
without the state events that keep an imported lock from expiring. While such a release runs, **pause the ZITADEL
import**: do not run `authworks zitadel-migration import` or `zitadel-migration run` (including scheduled runs)
until the newer release runs again.

The newer release fills registration verification from the email verification only once. After upgrading again,
run that backfill once more on the server, as the service user: remove its marker, then restart the service.

```bash
bun -e 'import { Database } from "bun:sqlite"
const database = new Database(`${process.env.HOME}/.local/share/authworks/authworks.sqlite`, { readwrite: true })
database.run("PRAGMA busy_timeout = 5000")
database.run("DELETE FROM storage_data_migrations WHERE name = ?", ["users_registration_verification_backfill_v1"])'
systemctl --user restart authworks.service
```

The step is safe to repeat. The backfill changes only users with a verified email and neither registration field;
user states and locks stay as they are.

Users with exactly one of the two registration fields cannot sign in with a password and are deliberately not
repaired. Count them without changing anything:

```bash
bun -e 'import { Database } from "bun:sqlite"
const database = new Database(`${process.env.HOME}/.local/share/authworks/authworks.sqlite`, { readonly: true })
console.log(database.query("SELECT realm_id, COUNT(*) AS users FROM users WHERE (registration_verified_at IS NULL) <> (registration_verification_method IS NULL) GROUP BY realm_id").all())'
```

Run the public smoke without storing its URL in the repository:

```bash
AUTHWORKS_SMOKE_URL=https://auth.example.com bun run smoke:public
```

The smoke checks HTTPS, the production root redirect, health, the SPA fallback,
the packaged favicon, built-asset caching, API/static precedence, and that the
intentionally served `/demo/**` routes still return the demo SPA. Demo routes
are part of the built UI in every mode: the static server falls back to
`index.html` for `/demo/**` regardless of the production flag, so production
does not exclude them.

## WhatsApp OTP and WAHA

The package depends on the published `@adaptive-ds/waha-client` registry
package (`^0.3.0` in `package.json`, resolved from the registry via
`bun install`). No sibling checkout is required. Local development needs a
reachable WAHA instance with at least one configured session in `WORKING`
state (normally `http://localhost:3000`).

WAHA is disabled unless `AUTHWORKS_WAHA_ENABLED` is `1`, `true`, or `yes`.
When enabled, `AUTHWORKS_WAHA_ENDPOINTS` is a required JSON array with one or
more endpoints. Each endpoint has a stable `id` and an HTTP(S) `baseUrl`
without credentials; it may also have `apiKey`, `session`, `senderSessions`,
`timeoutMs`, and `retries`. `senderSessions`, when present, must be a non-empty
array of unique session names and limits that endpoint to those WAHA sender
sessions. If omitted, all `WORKING` sessions remain eligible for backward
compatibility. `session` remains the WAHA client default and is not an implicit
sender allowlist. `apiKey` and `AUTHWORKS_SYSTEM_SECRET` are server-only
secrets and must not be exposed to clients or committed. A non-empty
`AUTHWORKS_SYSTEM_SECRET` is required in production (the server refuses to start
without it) because it keys password login and registration IP rate limiting.
It is also required for WhatsApp registration and OTP rate limiting:

```dotenv
AUTHWORKS_SYSTEM_SECRET=replace-with-a-secret
AUTHWORKS_WAHA_ENABLED=true
AUTHWORKS_WAHA_ENDPOINTS='[{"id":"local","baseUrl":"http://localhost:3000","session":"default","senderSessions":["default"],"apiKey":"replace-with-a-secret"}]'
# Optional; defaults shown in milliseconds.
AUTHWORKS_WAHA_REFRESH_INTERVAL_MS=30000
AUTHWORKS_WAHA_FRESHNESS_TTL_MS=90000
```

The freshness TTL must be at least the refresh interval. Authworks refreshes
WAHA health once at startup and then on that interval, without overlapping
scans. A candidate is healthy only when WAHA server health is `ok` and its
listed session is `WORKING`. Persisted rows survive restarts but are usable
only while `expiresAt > now`; requests use this cache and do not synchronously
scan WAHA. URLs and API keys are not stored in health rows. Candidates are
selected uniformly from fresh healthy candidates.

WhatsApp is available only when `configured && policyEnabled &&
freshHealthyCandidate`. The availability route returns only that boolean:

```text
GET  /realms/:realmId/whatsapp-otp/availability?organizationId=...
POST /realms/:realmId/whatsapp-otp/start
POST /realms/:realmId/whatsapp-otp/resend
POST /realms/:realmId/whatsapp-otp/verify
POST /realms/:realmId/password/register
POST /realms/:realmId/password/verify-whatsapp
```

Availability uses the resolved organization login policy. `allowWhatsappOtp`
comes from the organization override when present, otherwise the realm policy,
and defaults to `true`. When supplied, an organization must belong to the
requested realm and be active; an unavailable organization or disabled policy
makes WhatsApp unavailable.

Password registration accepts `verificationMethod: "email" | "whatsapp"` and
defaults to email verification. Set it to `whatsapp` and provide a canonical
phone number to use WhatsApp; WhatsApp verification activates the account and
does not verify its email address. Phone numbers use E.164 form matching
`^\+[1-9]\d{1,14}$` (for example `+14155552671`); WAHA receives
`14155552671@c.us`.
Registration is realm-scoped: provide `--realm-id REALM_ID` or set
`AUTHWORKS_REALM_ID`; an explicit flag takes precedence, and there is no default
realm ID.

WhatsApp registration delivery and WhatsApp OTP start/resend are limited to one
delivery per phone and purpose per 60 seconds. WhatsApp registration, OTP
start, OTP resend, and OTP verify each allow five requests per 60 seconds for
both their identifier and client-IP scopes. Each challenge allows five code
attempts. These limits use atomically persisted windows and HMAC-derived keys,
not raw phone numbers or email addresses. HTTP rate limits return `429`, public
code `rate_limited`, and `Retry-After`.

Client IP resolution uses the direct peer address first. `X-Forwarded-For` is
considered only when that peer is in the explicitly supplied
`trustedProxyAddresses` list; the chain is walked from the nearest proxy to
the first untrusted address. With no direct address, the result is `unknown`.
The shipped server reads the optional comma-separated
`AUTHWORKS_TRUSTED_PROXY_ADDRESSES` environment variable; it defaults to no
trusted proxies, so forwarded headers are ignored unless the immediate peer is
listed explicitly.

Challenge and event persistence commits before external delivery. Delivery
failures do not roll back state or put the OTP in the HTTP response. The WAHA
delivery adapter marks a failed candidate unhealthy, retries at most once with
another fresh healthy candidate, and returns the second failure if both sends
fail. Registration and OTP route delivery is invoked after commit and
asynchronously, so an accepted response is not changed by a later delivery
failure.

The CLI uses `AUTHWORKS_URL` or `http://127.0.0.1:3000` by default; realm and
organization defaults and explicit flag precedence are documented above:

```bash
authworks whatsapp-otp availability [--realm-id REALM_ID] [--organization-id ID]
authworks whatsapp-otp start --realm-id REALM_ID --phone-number +14155552671
authworks whatsapp-otp resend --realm-id REALM_ID --challenge-id ID
authworks whatsapp-otp verify --realm-id REALM_ID --challenge-id ID --code CODE
authworks passwords register --verification-method whatsapp --phone-number +14155552671
authworks passwords verify-whatsapp --realm-id REALM_ID --challenge-id ID --code CODE
```

The live WAHA health test is skipped unless explicitly gated. Run it only with
a reachable endpoint and a `WORKING` session:

```bash
AUTHWORKS_WAHA_LIVE_TEST=true \
AUTHWORKS_WAHA_ENABLED=true \
AUTHWORKS_WAHA_ENDPOINTS='[{"id":"local","baseUrl":"http://localhost:3000","session":"default","senderSessions":["default"]}]' \
bun test test/integration/wahaLive.test.ts
```

## MCP

The server exposes a stateless Model Context Protocol endpoint at `POST /mcp`.
The realm resolves from the `?realmId=` query parameter, falling back to the
request `Host` tenant mapping. Every request needs a machine credential as a
`Bearer` token (`Authorization: Bearer <api-key-or-personal-access-token>`);
missing or invalid credentials return `401`.

Read tools: `ping`, `server-info`, `realm-get`, `user-list`, `user-get`,
`user-metadata-list`, `user-metadata-get`, `organization-list`,
`organization-get`, `organization-metadata-list`,
`organization-metadata-get`, `organization-login-policy-get`,
`organization-branding-get`, `organization-domain-list`,
`organization-membership-list`, `organization-invitation-list`,
`project-list`, `project-get`, `project-role-list`, `project-grant-list`,
`project-user-assignment-list`, `project-application-list`,
`machine-user-list`, `machine-user-get`, `machine-credential-list`,
`oidc-client-list`, `oidc-client-get`, `oidc-discovery-get`,
`oidc-jwks-get`, `oidc-signing-key-list`, `session-list`, `event-list`.
Write tools: `user-create`, `user-profile-update`, `user-lifecycle-set`,
`user-delete`, `user-email-verification-set`, `user-metadata-set`,
`user-metadata-remove`, `organization-create`, `organization-update`,
`organization-lifecycle-set`, `organization-metadata-set`,
`organization-metadata-remove`, `organization-login-policy-set`,
`organization-branding-set`, `organization-domain-claim`,
`organization-domain-verify`, `organization-domain-remove`,
`organization-membership-create`, `organization-membership-update`,
`organization-membership-remove`, `organization-invitation-revoke`,
`project-create`, `project-update`, `project-role-create`,
`project-role-update`, `project-role-remove`, `project-grant-create`,
`project-grant-update`, `project-grant-lifecycle-set`, `project-grant-remove`,
`project-user-assignment-create`, `project-user-assignment-remove`,
`project-application-create`, `project-application-update`,
`project-application-remove`, `machine-user-create`,
`machine-user-lifecycle-set`, `machine-credential-issue`,
`machine-credential-revoke`. Every tool runs with the calling credential's
actor and scopes, so each tool inherits exactly the permissions of that
credential and nothing more. Credential scopes are permission ids
(`oidc.read`, `machine.credential.manage`, `user.read`, ...).

MCP tools never take secrets as input, and no tool returns stored secret
material: OIDC client views strip secret hashes, and credential listings
carry only metadata. The only secret-returning tools are the machine
credential issue/create tools, which return show-once values at creation.
Excluded by design (use the Admin/CLI/API surfaces instead): MFA and passkey
secret operations (no enroll/verify/reset tools), OIDC client secret and
signing-key writes, identity-provider `clientSecret` writes, machine secret
rotate (transcript persistence makes shown-once secrets unsafe there),
session revoke (sessions are read-only over MCP), invitation creation (sends
mail), event export (responses can be huge; use API/CLI export), and
`realm-list`/`realm-update` (system-only or ungated for machine context;
only `realm-get` is exposed).

## Zitadel comparison and non-goals

Authworks is Zitadel-inspired, not Zitadel-compatible: no protobuf/ConnectRPC
API, no ZITADEL client compatibility, and no claim that a Zitadel client works
against it. `docs/20260824_zitadel_migration.md` describes the one-way
migration story; `docs/20261026_zitadel-parity-wiring.md` tracks the parity
work. This section states the fidelity ceiling and the explicit non-goals.

Migration fidelity: the snapshot schema
(`src/features/zitadelMigration/public/zitadelMigrationSnapshotSchema.ts`)
round-trips users, organizations, organization memberships, projects, project
roles, project grants, OIDC applications, machine users, domains, login
policies, identity providers, and external identity links — the importer
consumes every one of those collections. Dropped, never round-tripped:
password credentials (`password-credentials-not-portable`), machine or
otherwise unsupported user records, non-OIDC application protocols, OIDC
applications with unsupported auth methods, application types, or settings
(response types, grant types, back-channel logout URIs, native-app links, and
similar), and identity providers that cannot be mapped to an Authworks
generic-OIDC type (recorded as skipped for manual reconfiguration). Secrets
are never in the snapshot: OIDC/IdP client secrets must be supplied at import
via the provider credentials bundle, and import marks affected providers for
rotation.

Explicit non-goals: SAML, SCIM, LDAP, Actions V2, webhooks, device grant,
token exchange, PAR/JAR/DPoP/mTLS/CIBA, SMS as a second factor, per-org email
templates and custom texts, `private_key_jwt`, implicit/hybrid grants, and
front/back-channel logout delivery.

Intentional deviations from Zitadel behavior: PKCE S256 is always required in
the authorization code flow, redirect URIs must match a registered value
exactly, JWT access tokens resolve server-side by token hash rather than
self-contained validation, and usernames are unique per realm rather than
globally.

Known limitations: databases created before the current
`external_identity_providers` unique index keep the old provider uniqueness
rule (SQLite tables have no migrations); only fresh databases guarantee
multiple generic OIDC providers per organization, distinguished by issuer.
Project `tenant-*` CLI commands use the cookie-based browser request path
with no `Authorization` header, so they need a session cookie and return
`401` from a bare CLI. Over MCP, `session-list` runs the realm-admin-gated
administrator list for a target user — realm-admin user context only; see the
[MCP](#mcp) exclusions above for everything MCP deliberately omits.

## CLI connection profiles

The CLI can keep local connection profiles for switching between Authworks servers, identities, realms, and
organizations. A profile may contain `server`, `token`, `realmId`, and `organizationId`; partial profiles are valid.

Manage profiles with:

```bash
authworks profile set default --server https://auth.example.com --token TOKEN --realm-id REALM_ID \
  --organization-id ORGANIZATION_ID
authworks profile list
authworks profile show default
authworks profile delete default
```

`profile set` creates or updates a profile and only changes fields supplied by the command. `list`, `show`, and `set`
redact token values in their output; `delete` removes the named profile. Profile names are 1–64 characters, start with
an alphanumeric character, and contain only letters, numbers, `.`, `_`, or `-`.

Commands that accept connection values also accept `--profile NAME`. When `--profile` is omitted, the CLI uses the
implicit `default` profile when it exists. If it does not exist, the current environment-only behavior remains. An
explicitly selected profile that does not exist is an error.

Each connection field is resolved independently in this order: explicit command flag, existing environment variable,
selected profile, then the existing default. The environment names are `AUTHWORKS_URL`, `AUTHWORKS_TOKEN`,
`AUTHWORKS_REALM_ID`, and `AUTHWORKS_ORGANIZATION_ID`. The existing server default is
`http://127.0.0.1:3000`; realm and organization IDs and tokens have no additional default.

Profiles are stored as plaintext JSON at `${XDG_CONFIG_HOME}/authworks/profiles.json`, falling back to
`~/.config/authworks/profiles.json`. The CLI creates the directory for the current user and keeps the profile file
owner-only (`0700` directory and `0600` file). Plaintext storage means profile tokens are not encrypted: protect the
machine, config directory, and backups accordingly. Keyring integration and encryption are not provided by the CLI.

`AUTHWORKS_SYSTEM_SECRET` is never stored in or resolved from a profile. System-secret inputs remain flag- or
environment-only, including `AUTHWORKS_SYSTEM_SECRET` and applicable system-token flags.

## Central configuration and local credentials

The CLI and the TypeScript library use the same resolver. Central configuration lives at
`$XDG_CONFIG_HOME/authworks`, or `~/.config/authworks` when `XDG_CONFIG_HOME` is unset. The central files are:

```text
config.json
credentials/{profile}.json
projects/{project}.json
```

The central library surface is the `@adaptive-ds/authworks/configuration` package export. It provides these functions:
`configurationDirectoryPathResolve`, `configurationLoad`, `configurationPathResolve`, `configurationResolve`,
`credentialsLoad`, `credentialsPathResolve`, `credentialLookup`, `localCredentialLookup`, `projectLoad`, and
`projectPathResolve`. It also exports `configurationSchema`, `credentialsSchema`, `profileSchema`, `projectSchema`,
`testUserSchema`, and the corresponding `Configuration`, `ConfigurationResolveOptions`, `ResolvedConfiguration`,
`Credentials`, `Project`, `Profile`, and `TestUser` types (plus the related path/load/lookup option types).

Use `configurationResolve` in a consumer when the CLI would otherwise resolve the connection:

```ts
import { configurationResolve } from "@adaptive-ds/authworks/configuration"

const resolved = await configurationResolve({
  project: "demo",
  envFile: "./authworks.env",
})

if (!resolved.success) {
  throw new Error(resolved.errorMessage ?? "Authworks configuration could not be resolved.")
}

const { baseUrl, organizationId, projectId, realmId, token } = resolved.data
```

The resolver accepts the same injectable filesystem and environment options as the CLI integration, including
`configDirectory`, `homeDirectory`, `environment`, `configPath`, `credentialsDirectory`, `projectsDirectory`, and
`legacyProfilesPath`. `envFile`, `envFilePath`, `dotenv`, and `dotenvPath` explicitly select a dotenv file; there is no
implicit `.env` search. A selected dotenv file must exist and is read without merging it into `process.env`.

### JSON files

`config.json` contains a default profile and profiles with a base URL and organization ID. `realmId` is optional;
tokens belong in the matching credentials file, not in this profile:

```json
{
  "defaultProfile": "local",
  "profiles": {
    "local": {
      "baseUrl": "https://auth.example.com",
      "organizationId": "org-123",
      "realmId": "realm-123"
    }
  }
}
```

`credentials/local.json` may contain a bearer token and local test-user credentials. The credential object is the exact
value returned by `credentialLookup`:

```json
{
  "token": "bearer-token",
  "testUsers": {
    "testadmin": {
      "userId": "user-123",
      "username": "admin@example.com",
      "password": "test-password"
    }
  }
}
```

`projects/demo.json` selects the profile and project ID:

```json
{
  "profile": "local",
  "projectId": "project-123"
}
```

Missing `config.json` behaves as `{ "profiles": {} }`; missing credential files behave as `{ "testUsers": {} }`.
Credential files are owner-only: loading a credential file enforces mode `0600` and its parent credentials directory
mode `0700`. Keep the containing configuration directory owner-only as well, and protect backups because the JSON is
plaintext.

### Resolution order and environment names

Values are resolved independently. The general order is explicit CLI/library options, process environment, selected
dotenv values, selected project, central profile, legacy profile, then the built-in default where one exists. The
specific selections are:

- Dotenv file: `dotenvPath`, `envFilePath`, `envFile`, or `dotenv`, then `AUTHWORKS_ENV_FILE` or
  `AUTHWORKS_DOTENV_PATH`. The CLI spelling is `--env-file PATH`.
- Project name: `project` or `projectName`, then `AUTHWORKS_PROJECT` or `AUTHWORKS_PROJECT_NAME`, then the selected
  dotenv values. The CLI spelling is `--project NAME`.
- Profile: `profile`, `AUTHWORKS_PROFILE`, selected dotenv `AUTHWORKS_PROFILE`, `defaultProfile`,
  `AUTHWORKS_DEFAULT_PROFILE`, selected dotenv `AUTHWORKS_DEFAULT_PROFILE`, the selected project's `profile`,
  `config.json`'s `defaultProfile`, then the profile named `default` when it exists. The CLI spelling is
  `--profile NAME`.
- Base URL: `baseUrl` or `server`, `AUTHWORKS_BASE_URL`, `AUTHWORKS_URL`, or `AUTHWORKS_SERVER`, selected dotenv
  values with those names, the central profile, then the legacy profile. The final default is
  `http://127.0.0.1:3000`. CLI spellings include `--base-url`, `--url`, and `--server`.
- Organization ID: `organizationId`, `AUTHWORKS_ORGANIZATION_ID`, selected dotenv value, then the selected central or
  legacy profile. The CLI spelling is `--organization-id`.
- Realm ID: `realmId`, `AUTHWORKS_REALM_ID`, selected dotenv value, then the selected central or legacy profile. The
  CLI spelling is `--realm-id`.
- Project ID: `projectId`, `AUTHWORKS_PROJECT_ID`, selected dotenv value, then the selected project's `projectId`. The
  CLI spelling is `--project-id`.
- Bearer token: `token`, `AUTHWORKS_TOKEN`, selected dotenv value, the selected credentials file's `token`, then the
  legacy profile token. The CLI spelling is `--token`.

Empty environment values are ignored. `AUTHWORKS_SYSTEM_SECRET` is not central configuration and is never stored in a
profile; project commands accept `--system-token` and otherwise use that environment value for system access.

### Local credential lookup and CLI retrieval

Credential lookup is local and does not require an API request or token. It chooses an explicit profile first, then a
selected project's profile, then the normal resolved profile, and finally the profile named `default` when no profile
was resolved. It returns `undefined` for an unknown alias and never creates users, resets passwords, or grants
organization administration:

```ts
import { credentialLookup } from "@adaptive-ds/authworks/configuration"

const credential = await credentialLookup({ alias: "testadmin", project: "demo" })
if (!credential.success) throw new Error(credential.errorMessage ?? "Credential lookup failed.")
if (credential.data === undefined) throw new Error("Credential alias was not found.")

console.log(credential.data.userId, credential.data.username, credential.data.password)
```

The CLI exposes the same lookup:

```bash
authworks credentials get testadmin --field userId
authworks credentials get testadmin --field username --project demo --profile local
authworks credentials get testadmin --output json
```

The first two commands print exactly one value. JSON output is exactly one object, for example:

```json
{ "userId": "user-123", "username": "admin@example.com", "password": "test-password" }
```

`--field` accepts `username`, `password`, or `userId`; `--output json` and `--field` are mutually exclusive, and one
of them is required. `credentials get` also accepts `--env-file PATH` and `--project NAME`/`--profile NAME`.

Local credentials are not Authworks password provisioning. Zitadel migration
exports mark passwords `password-credentials-not-portable`, so an existing
Zitadel `testadmin` password is not automatically an Authworks password, and
retrieving a locally stored password does not create or reset an Authworks
password. For authorized operator setup/replacement, see the
[system-only password API guidance](docs/20260825_contentoren_ssotest_production_ensure.md#operator-password-api);
the fixed-purpose `ssotest` ensure described there must not be used to reset
`testadmin`. Keep password-login failures generic (“credentials invalid”) to
resist account enumeration rather than exposing a login failure reason.

### Project assignments, aliases, and administration boundaries

The canonical assignment commands require explicit realm, project, user, and assignment IDs where applicable:

```bash
authworks projects assignment-create --server https://auth.example.com --token TOKEN \
  --realm-id REALM_ID --project-id PROJECT_ID --user-id USER_ID --role-keys reader,editor
authworks projects assignment-list --server https://auth.example.com --token TOKEN \
  --realm-id REALM_ID --project-id PROJECT_ID
authworks projects assignment-update --server https://auth.example.com --token TOKEN \
  --realm-id REALM_ID --project-id PROJECT_ID --assignment-id ASSIGNMENT_ID --role-keys ""
authworks projects assignment-remove --server https://auth.example.com --token TOKEN \
  --realm-id REALM_ID --project-id PROJECT_ID --assignment-id ASSIGNMENT_ID
```

The shared short aliases are `assign` for `assignment-create`, `edit` for `assignment-update`, and `unassign` for
`assignment-remove`. The longer aliases are `assignment-assign`, `assignment-edit`, and `assignment-unassign`.
`assignment-list` has no short alias. `--role-keys` is comma-separated; omit it for membership-only access and pass an
empty value to clear roles during an update. `--user-id` accepts either a user UUID or a local credential alias:

```bash
authworks projects assign --server https://auth.example.com --token TOKEN \
  --realm-id REALM_ID --project-id PROJECT_ID --user-id testadmin --role-keys reader
```

The assignment command tree also accepts the shared `--env-file`, `--profile`, and `--project` options. `--project`
selects a central project file; it is not a project UUID, so use `--project-id` when an explicit project ID is needed.

Assignment management requires `project.write`. An organization owner or administrator (and a realm administrator) has
the project and application administration permissions for the organization-owned project, including
`project.app.read`, `project.app.write`, and `project.app.delete`. There is no separate persisted “application admin”
role: application administration is permission-based. A direct project assignment grants project access and can expose
resolved project role keys, but it is not organization administration and does not grant assignment management or
application write/delete permissions. Applications must enforce the resolved project access/roles; a local credential
alias only supplies a user ID and credentials.

Central configuration remains compatible with the older CLI profile store. `authworks profile set/list/show/delete`
continues to read and write `${XDG_CONFIG_HOME}/authworks/profiles.json` (or `~/.config/authworks/profiles.json`) with
legacy `server`, `token`, `realmId`, and `organizationId` fields. If a selected name is absent from central
`config.json`, the resolver can read that legacy profile, so existing environment-only and profile-based workflows keep
working. New central profiles use `baseUrl` plus a separate credentials file; the two JSON formats should not be mixed.

## CLI scope defaults

Realm- and organization-scoped commands can still use `AUTHWORKS_REALM_ID` and `AUTHWORKS_ORGANIZATION_ID` as default
scope IDs:

```bash
export AUTHWORKS_REALM_ID=realm-uuid
export AUTHWORKS_ORGANIZATION_ID=organization-uuid
authworks organizations get
```

Explicit `--realm-id` and `--organization-id` flags take precedence over their corresponding environment values. If a
required ID is missing from both the environment and the selected profile, the CLI exits with a validation error before
making the request.

## CLI account, directory, and events

The CLI covers the current-account, directory, and event-log operations through the same connection resolution
(`--server`, `--token`, `--profile`, `--project`, `--env-file`, realm/organization scope):

```bash
authworks account effective-access --realm-id REALM_ID
authworks account security-history --realm-id REALM_ID
authworks directory realm-users --realm-id REALM_ID
authworks directory organization-users --realm-id REALM_ID --organization-id ORGANIZATION_ID
authworks directory organization-summary --realm-id REALM_ID --organization-id ORGANIZATION_ID
authworks directory user-access --realm-id REALM_ID --user-id USER_ID
authworks events list --realm-id REALM_ID --system-token SYSTEM_SECRET
authworks events tenant-list --realm-id REALM_ID
```

`account` commands use the session token (`--token` or `AUTHWORKS_TOKEN`). `directory` commands use the same session
token. `events list` reads the system event log and needs the system secret (`--system-token` or
`AUTHWORKS_SYSTEM_SECRET`); `events tenant-list` reads with the session token instead.

Every feature area exposes its user-facing operations through the CLI: users (including `me` and email-address
management), sessions, organizations, realms, projects, machine users, passwords, email OTP, WhatsApp OTP, MFA
(including step-up and challenge flows), OIDC clients/signing keys/consents/discovery, external identities (including
linking), impersonation, passkey ceremonies, and ZITADEL migration. Browser-bound flows stay out of the CLI: WebAuthn
registration/authentication ceremonies, OAuth authorization callbacks, and profile-picture upload. Passkey `start`
commands print the ceremony options JSON, and the matching `complete` commands submit a previously captured ceremony
response from a JSON file (`--response-file PATH`); the live authenticator interaction itself stays browser-bound.
Session CSRF and logout are browser-cookie flows: the library client exposes them as `sessionCsrfGet` and
`sessionLogout`, but the CLI (bearer-token auth, no cookie jar) intentionally has no `sessions csrf` or
`sessions logout` commands.

## CLI environments (dev/prod)

Point the CLI at development or production with connection profiles plus an explicit dotenv file. Profiles keep the
server, token, realm, and organization per environment; `--env-file` loads environment defaults from a file without
exporting them:

```bash
authworks profile set dev --server http://127.0.0.1:3000 --realm-id DEV_REALM_ID
authworks profile set prod --server https://auth.example.com --realm-id PROD_REALM_ID
authworks events tenant-list --profile dev
authworks events tenant-list --profile prod --env-file .env.production
```

Every feature command accepts `--profile NAME`, `--project NAME`, `--env-file PATH` (also `AUTHWORKS_ENV_FILE`),
`--server`/`--url`/`--base-url`, and `--token`. Resolution per field is: explicit flag, environment variable, dotenv
file value, selected profile, then the implicit `default` profile. The server itself reads `process.env` (Bun loads
`.env` automatically); use distinct dotenv files such as `.env.development` and `.env.production` and select between
them with `--env-file` or `AUTHWORKS_ENV_FILE` rather than mixing values into one shell.

## Direct project user assignments

Project administrators can manage direct memberships with optional project roles. Omit `--role-keys` for membership-only;
pass comma-separated keys for roles, and pass an empty value to clear roles during an update:

```bash
authworks projects assignment-create --realm-id REALM_ID --project-id PROJECT_ID --user-id USER_ID
authworks projects assignment-create --realm-id REALM_ID --project-id PROJECT_ID --user-id ROLE_USER_ID --role-keys reader,editor
authworks projects assignment-list --realm-id REALM_ID --project-id PROJECT_ID
authworks projects assignment-update --realm-id REALM_ID --project-id PROJECT_ID --assignment-id ASSIGNMENT_ID --role-keys ""
authworks projects assignment-remove --realm-id REALM_ID --project-id PROJECT_ID --assignment-id ASSIGNMENT_ID
```

The same operations are available through the project client, for example:

```ts
import { projectApiClientCreate } from "@adaptive-ds/authworks/projects"

const client = projectApiClientCreate({ baseUrl: SERVER_URL, token: TOKEN })
await client.projectUserAssignmentCreate(REALM_ID, PROJECT_ID, { userId: USER_ID, roleKeys: ["reader"] })
```

### Transferring project roles from ZITADEL

`authworks zitadel-migration project-roles --profile <name> --zitadel-profile <name> --mapping <path>` previews which
project user assignments and role keys ZITADEL user grants would add; `--apply --journal <path>` writes them. It only
adds. Mapping file, selection, and undo are described in
[`docs/20260824_zitadel_migration.md`](docs/20260824_zitadel_migration.md#project-role-transfer).

## External identity providers

Google, GitHub, Microsoft, Apple, and generic OIDC providers are configured per realm (optionally per
organization) through the admin UI login-policy page, the API, or the CLI. A configured and enabled provider
appears on the login chooser and provider screens, on registration when the policy allows it, and on the
account security page, where a signed-in user can connect or unlink it the same way for every provider type.
Unverified-email sign-ins never auto-link: a provider identity links to an existing account only when its email
is verified and the login policy allows auto-linking, otherwise the user signs in and links explicitly.
A first sign-in that creates an account for an organization also grants its `member` role, if that organization
allows registration. Signing in or linking an existing account never changes memberships.

There is no provider environment configuration: like Google, Apple is a provider row whose secret is stored
encrypted, never shown again, and rotated with the provider update commands. The login button appears only when
a provider of that type is configured.

### Sign in with Apple

Apple needs a Services ID plus a Sign in with Apple key. In the Apple Developer account:

1. Enable Sign in with Apple on an App ID, then create a Services ID — that identifier is the provider
   `client-id`.
2. Under the Services ID, add the return URL
   `https://auth.example.com/realms/REALM_ID/external-identity/PROVIDER_ID/callback` (replace the origin,
   realm, and provider IDs with the deployment values) and verify the domain.
3. Create a Sign in with Apple private key (`.p8`), noting the 10-character key ID and the 10-character team ID.

Then configure the provider (the `.p8` contents are the client secret; keep the file out of the shell history):

```bash
authworks external-identities provider-create --realm-id REALM_ID \
  --type apple --display-name Apple \
  --client-id com.example.services \
  --client-secret "$(cat SignInWithApple.p8)" \
  --apple-team-id TEAMID12345 --apple-key-id KEYID123456 \
  --redirect-uri "https://auth.example.com/realms/REALM_ID/external-identity/PROVIDER_ID/callback" \
  --allow-account-creation
```

The server signs a fresh ES256 `client_secret` JWT from the stored key on every token exchange (the JWT is never
stored), verifies the `id_token` against Apple's JWKS (`iss` `https://appleid.apple.com`, `aud` the Services ID,
`exp`, `nonce`), and accepts the `email_verified` `"true"`/`true` forms Apple uses. Because the `name`/`email`
scopes require `response_mode=form_post`, Apple's authorization code arrives as a cross-site POST to the same
callback URL that also accepts GET for the other providers; the opaque server-side state value is the CSRF
protection in both modes, so no cookie changes are needed.

Apple sends the user's name only on the first authorization (the `user` form field); it is stored then and never
overwritten by later sign-ins, which match by the stable `sub`. Private-relay addresses (`is_private_email`) are
stored as the account email like any verified address. The login button follows the Apple Human Interface
Guidelines (black/white button with the Apple logo and "Sign in with Apple" text).

## OIDC claims and consent

`acr`, `amr`, and `auth_time` come from the session everywhere: `acr` is the
session assurance verbatim (`none`, `authenticated`, `multi_factor`), `amr`
lists the distinct session authentication and MFA method names, and
`auth_time` is the session creation second. ID tokens, access tokens, and
UserInfo all carry the same three values.

Project roles stay claims-only. A client with `accessTokenRoleAssertion`
carries `urn:zitadel:iam:org:project:roles` in the access token, and a client
with `idTokenRoleAssertion` carries the same shape in the ID token. Each role
maps to the organizations holding it, keyed by verified primary domain or by
organization id when the organization has no verified domain. UserInfo exposes
the role claim exactly when the presenting access token's client has
`accessTokenRoleAssertion`; roles resolve at request time so revocations apply
immediately. Either flag defaults to `false`.

Consent is skipped when the client is trusted or when it does not require
consent, so a consent screen appears only for untrusted clients with
`requireConsent` enabled. `prompt=consent` always forces the screen.

`prompt=login`, `prompt=select_account`, `max_age=0`, and an outlived `max_age`
send a browser to the login page, even with a session. The request completes
only with an authentication time after the request was made, so the login page
offers no remembered accounts then. `prompt=none`
never shows a page: the application receives `login_required` or
`interaction_required` on its registered redirect URI with `state`.
`acr_values=multi_factor` leads through the second factor; a user who cannot
provide one returns to the application with
`unmet_authentication_requirements`. It is not enforced when the list also
accepts `authenticated`, and other values are ignored. API (non-HTML) requests
receive the same errors as JSON.

## Layout

```txt
src/features/<feature>   domain, actions, routes, public schemas, client, cli
src/platform             ids, clocks, errors, config, storage
src/outputs              thin server, library, and cli composition
```

Outputs import feature surfaces. They do not contain feature logic. Missing imports fail at build time.

The server, library, and CLI outputs are composed from the completed feature surfaces. Cross-feature conformance,
tenant isolation, event atomicity, secret safety, and built-output smoke checks are covered by the test suite.

## Links

- code: https://github.com/david1gp/authworks
- npm: https://www.npmjs.com/package/@adaptive-ds/authworks
- issues: https://github.com/david1gp/authworks/issues

## License

MIT
