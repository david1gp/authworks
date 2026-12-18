# Contentoren `ssotest` production account

Run the repository-owned operator command from a private production shell:

```bash
export AUTHWORKS_TOKEN
export AUTHWORKS_CONTENTOREN_SSOTEST_EMAIL
export AUTHWORKS_CONTENTOREN_SSOTEST_PASSWORD
bun dist/cli/cli.js passwords contentoren-ssotest-production-ensure
```

`AUTHWORKS_TOKEN` must be the production system token. The private email and
password may instead be supplied as one strict JSON object on stdin:

```text
{"email":"<private-email>","password":"<private-password>"}
```

Do not combine environment and stdin input. If either private environment
variable is present, both are required and stdin is ignored. The command has no
flags, uses only `https://authworks.contentoren.de`, and keeps Authworks as the
OIDC issuer. Do not place any of these values in tracked files or command-line
arguments.

The command validates the email and password before mutation, including the
production realm password policy. It then:

- resolves exactly one active realm whose primary domain is
  `authworks.contentoren.de`;
- resolves exactly one active organization named `Contentoren`;
- refuses conflicting human or machine identities in any realm;
- finds or creates the realm-local human whose exact normalized user name is
  `ssotest` and whose exact normalized email is the supplied private email;
- refuses deleted identities, elevated `owner`/`admin` memberships, and
  multiple active organization memberships;
- operator-verifies the email/registration, activates the human, securely
  creates or replaces its password through the authenticated management API,
  clears password lockout state, and converges its sole active organization
  membership to exactly `member`.

Password replacement uses Authworks password policy, hashing, transaction,
lockout, and audit-event domain behavior. It never edits SQLite directly. The
command emits only one redacted JSON status:

```json
{ "status": "created" }
```

The other possible statuses are `updated` and `reused`. It never emits the
email, password, system token, user ID, organization ID, or password hash.

This fixed-purpose ensure command is only for the `ssotest` account. Do not use
it to reset `testadmin` or any other account. For an operator-authorized
password setup or replacement on another account, use the system-only password
API described below through an authorized operator integration; this document
does not define a generic reset command.

## Failure output and exit-code contract

Successful output is unchanged. Every failed command writes no stdout and
writes exactly one JSON object to stderr followed by a newline:

```json
{ "error": { "code": "passwords.contentoren-ssotest-ensure.<reason>" } }
```

Every closed failure code has a stable process exit code. The reserved safe
application range is `32` through `86`; no other failure uses that range.

| Failure code                                           | Exit code |
| ------------------------------------------------------ | --------: |
| `api-rejected.realm-list`                              |        32 |
| `api-rejected.organization-list`                       |        33 |
| `api-rejected.password-policy-get`                     |        34 |
| `api-rejected.user-list`                               |        35 |
| `api-rejected.machine-user-list`                       |        36 |
| `api-rejected.membership-list`                         |        37 |
| `api-rejected.user-create`                             |        38 |
| `api-rejected.user-email-verification-set`             |        39 |
| `api-rejected.user-lifecycle-set`                      |        40 |
| `api-rejected.password-credential-replace`             |        41 |
| `api-rejected.membership-create`                       |        42 |
| `api-rejected.membership-update`                       |        43 |
| `authorization-unavailable`                            |        44 |
| `input-invalid`                                        |        45 |
| `realm-not-found`                                      |        46 |
| `realm-ambiguous`                                      |        47 |
| `realm-inactive`                                       |        48 |
| `organization-not-found`                               |        49 |
| `organization-ambiguous`                               |        50 |
| `organization-inactive`                                |        51 |
| `human-ambiguous`                                      |        52 |
| `human-conflict`                                       |        53 |
| `human-deleted`                                        |        54 |
| `machine-conflict`                                     |        55 |
| `membership-elevated`                                  |        56 |
| `membership-ambiguous`                                 |        57 |
| `password-policy-rejected`                             |        58 |
| `api-unreachable`                                      |        59 |
| `api-unauthorized`                                     |        60 |
| `api-forbidden`                                        |        61 |
| `api-rate-limited`                                     |        62 |
| `api-invalid-response`                                 |        63 |
| `api-invalid-response.realm-list`                      |        64 |
| `api-invalid-response.organization-list`               |        65 |
| `api-invalid-response.password-policy-get`             |        66 |
| `api-invalid-response.user-list`                       |        67 |
| `api-invalid-response.machine-user-list`               |        68 |
| `api-invalid-response.user-create`                     |        69 |
| `api-invalid-response.user-email-verification-set`     |        70 |
| `api-invalid-response.user-lifecycle-set`              |        71 |
| `api-invalid-response.password-credential-replace`     |        72 |
| `api-invalid-response.membership-create`               |        73 |
| `api-invalid-response.membership-update`               |        74 |
| `api-invalid-response.membership-list.envelope`        |        75 |
| `api-invalid-response.membership-list.items`           |        76 |
| `api-invalid-response.membership-list.id`              |        77 |
| `api-invalid-response.membership-list.realm-id`        |        78 |
| `api-invalid-response.membership-list.organization-id` |        79 |
| `api-invalid-response.membership-list.user-id`         |        80 |
| `api-invalid-response.membership-list.created-at`      |        81 |
| `api-invalid-response.membership-list.updated-at`      |        82 |
| `api-invalid-response.membership-list.roles`           |        83 |
| `api-invalid-response.membership-list.next-page-token` |        84 |
| `api-invalid-response.membership-list.unknown`         |        85 |
| `api-failed`                                           |        86 |
| `internal-failed`, unknown failure                     |         1 |

The range is reserved for this command's closed failure contract: it stays
below conventional shell command-not-found and signal-derived statuses and
does not expose HTTP status, response data, identifiers, or secrets. The
canonical stderr JSON remains unchanged for every failure.

The closed reason-code set is:

- `authorization-unavailable`
- `input-invalid`
- `realm-not-found`, `realm-ambiguous`, `realm-inactive`
- `organization-not-found`, `organization-ambiguous`,
  `organization-inactive`
- `human-ambiguous`, `human-conflict`, `human-deleted`, `machine-conflict`
- `membership-elevated`, `membership-ambiguous`
- `password-policy-rejected`
- `api-unreachable`, `api-unauthorized`, `api-forbidden`,
  `api-rate-limited`, `api-invalid-response`, `api-failed`
- `api-rejected.realm-list`, `api-rejected.organization-list`,
  `api-rejected.password-policy-get`, `api-rejected.user-list`,
  `api-rejected.machine-user-list`, `api-rejected.membership-list`,
  `api-rejected.user-create`,
  `api-rejected.user-email-verification-set`,
  `api-rejected.user-lifecycle-set`,
  `api-rejected.password-credential-replace`,
  `api-rejected.membership-create`, `api-rejected.membership-update`
- `api-invalid-response.realm-list`, `api-invalid-response.organization-list`,
  `api-invalid-response.password-policy-get`,
  `api-invalid-response.user-list`,
  `api-invalid-response.machine-user-list`
- `api-invalid-response.membership-list.envelope`,
  `api-invalid-response.membership-list.items`,
  `api-invalid-response.membership-list.id`,
  `api-invalid-response.membership-list.realm-id`,
  `api-invalid-response.membership-list.organization-id`,
  `api-invalid-response.membership-list.user-id`,
  `api-invalid-response.membership-list.created-at`,
  `api-invalid-response.membership-list.updated-at`,
  `api-invalid-response.membership-list.roles`,
  `api-invalid-response.membership-list.next-page-token`,
  `api-invalid-response.membership-list.unknown`
- `api-invalid-response.user-create`,
  `api-invalid-response.user-email-verification-set`,
  `api-invalid-response.user-lifecycle-set`,
  `api-invalid-response.password-credential-replace`,
  `api-invalid-response.membership-create`,
  `api-invalid-response.membership-update`
- `internal-failed`

The command never writes an error message, API body, request ID, identifier,
email, password, token, hash, or other failure detail. Remote HTTP and
transport failures are normalized to the closed `api-*` set; unexpected
exceptions use `internal-failed`. A remote response normalized as
`api-rejected` uses the closed operation stage suffix for the API boundary that
rejected it; the dedicated unauthorized, forbidden, and rate-limited
diagnostics remain unchanged. Invalid successful API responses include only
the closed operation stage suffix shown above. These diagnostics never include
a URL, ID, status, response body, credential or account data, or raw message.

For `membership-list`, the response-schema diagnostic uses exactly one field
category. `envelope` means the top-level value is not the strict list envelope
or has an extra top-level field; `items` means `items` is not an array or an
item is not an object; the remaining categories identify the corresponding
strict membership field, and `unknown` covers an extra membership field or a
failure not attributable to an allowlisted field. Missing `items` is `items`,
and the optional `nextPageToken` is checked only when present. No category
contains a value, array index, path, status, URL, ID, or raw validation
message.

## Operator password API

The command uses the system-token-only endpoint
`POST /system/realms/:realmId/users/:userId/password` with the strict body
`{"password":"<private-password>"}`. It returns only `{"changed":true}` or
`{"changed":false}`. The endpoint validates the realm password policy, creates
or replaces the credential hash, clears lockout state, and appends the normal
audit-safe password event when the credential changes. It is not a recovery or
self-service endpoint and never returns credential material.

Zitadel migration exports explicitly mark passwords
`password-credentials-not-portable`: a user's existing Zitadel password,
including `testadmin`'s, is not automatically an Authworks password. A local
credential lookup only retrieves locally stored values; it does not create or
reset an Authworks password. Keep password-login failures generic (for example,
“credentials invalid”) to resist account enumeration; do not expose whether the
account or password was the cause.
