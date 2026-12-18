# Review: perf/pages-audit (uncommitted diff vs HEAD)

Scope: `git diff HEAD` + untracked files in `/tmp/authworks-perf-tC1a`. Read-only review; nothing was fixed.
Checks run: `bun --conditions=browser test` on `sessionBrowserRequest.test.ts`, `productionApiFetchReuseCreate.test.ts`,
`productionPageReloadStateCreate.test.ts`, `listAccessBatch.test.ts` → 29 pass, 0 fail. No browser checks, no servers, no `bun run check`.

Priority: **M** = must-fix, **S** = should-fix, **N** = nit. Line numbers refer to the working tree.

---

## Must-fix

### M1. Superseded page loads overwrite content for another identity (reload-state guarantee is not enforced)

`productionPageReloadStateCreate` documents that "a different record never shows the previous one", but its `finish`
only ignores superseded attempts (`src/ui/production/productionPageReloadStateCreate.ts:33-37`). The content setters in
each state creator run after `await` with no attempt check, so a slow earlier load can land after a newer one.

- `src/features/projects/ui/projectAdminPageStateCreate.ts:64-76` (`load`) and `:78-129` (`loadContent`; sets at `:122-128`
  `project`, `applications`, `assignments`, `grants`, `roles`, `access`, `status("ready")`). Navigating P1 → P2 while P1 is
  in flight lets P1 write `project` and `status("ready")` after P2 is shown.
- `src/features/directory/ui/directoryUserProfilePageStateCreate.ts:110-130` (`load`) and `loadContent(userId)` at `:131`.
  Same pattern across users.
- `src/features/admin/ui/adminPageStateCreate.ts:131-141` and `loadContent` at `:143`.
- Same shape in `organizationAdminPageStateCreate.ts`, `machineAdminPageStateCreate.ts`, `oidcAdminPageStateCreate.ts`,
  `impersonationAdminPageStateCreate.ts`, `directoryTeamsPageStateCreate.ts`, `accountPageStateCreate.ts:233-245`
  (account has a `loadGeneration` guard, so it is the reference to copy).

The race predates this branch (HEAD's `projectAdminPageStateCreate.load` had no guard), but this branch adds the
keep-content path, and the stale write also corrupts `shownIdentity` (a later refetch of the new id would keep the wrong
content dimmed).

Fix: expose `attempt.isCurrent()` (`attempt === latestAttempt`) from `productionPageReloadStateCreate` and check it before
every content `set` in each `loadContent` (or move the sets behind a single `if (!attempt.isCurrent()) return`). Add a test
where the first load resolves after the second.

---

## Should-fix

### S1. CSRF retry: concurrent invalidation drops a fresh token and can leave the final request unretried

`src/features/sessions/client/sessionBrowserRequest.ts:34-40` calls `sessionCsrfTokenCacheInvalidate` unconditionally on a
mismatch. With two concurrent mutations on a stale token:

1. A mismatches, invalidates, fetches T2 (cache = P2, cookie = T2).
2. B mismatches later, invalidates again, which deletes P2 (A's fresh entry), fetches T3 (cache = P3, cookie = T3).
3. If T2's response is processed after T3's, A's retry sends T2 against cookie T3 and fails with a 403 that is never retried.

Also `sessionCsrfTokenCachedGet.ts:16-19` evicts only on failure, so it cannot tell which token is current.

Fix: remember the promise (or token) that produced the failed request and invalidate only if `cacheStore.get(key)` is still
that promise. Add a test with two concurrent mutations sharing one stale token and with out-of-order csrf responses.

### S2. Bulk project role read still does N full project authorizations server-side

`src/features/projects/actions/projectRoleListMany.ts:25-37` loops `projectRoleList` per id. Each call does `projectGet`,
`projectContextAuthorize` (project-scoped loaders: memberships, grants, assignment, roles, user lookup), and the role query.
One request with 100 ids does roughly 500 DB reads, and the batch fails on the first missing or inactive project. The
round trips dropped; the database work did not, which is the N+1 the plan asked to remove.

Fix: build one `projectAccessLoadersCreate({ scope: "realm" })` for the batch, load roles with `inArray(projectId, ids)`,
and keep the per-project `project.role.read` decision identical. Keep the existing `projectRoleListMany.test.ts` as the
equivalence check.

### S3. Team member counts are computed in a cross-feature persistence import

`src/features/teams/persistence/teamRepositoryCreate.ts:6-7` imports `organizations/persistence/organizationMembershipTable.js`
and `users/persistence/userTable.js`. AGENTS.md says a feature may only consume another feature through its public, client,
server, or CLI surface. The SQL (`teamUnassignedMemberCount`, `:207-236`) itself looks correct.

Fix: move the unassigned count behind an organizations or users surface (for example an
`organizationMembershipCountUnassigned` in the organizations server surface taking the assigned user ids), or pass the
membership list in from `teamList`.

### S4. Lazy route chunks have no load-failure fallback

- `src/ui/production/ProductionRouteApp.tsx:10-12` (`lazy(() => import("./ProductionAuthenticatedRouteApp.js"))`)
- `src/ui/UiRouter.tsx:29` (`children: () => import("./demoRouteDefinitions.js")`)
- `src/ui/demoHubLazy.ts:3`

`Loading` only covers pending state. After a deploy, a tab still running the old bundle requests a hashed chunk that no
longer exists, the import rejects, and the page goes blank. Fix: an `Errored`/`ErrorBoundary` around each lazy boundary with
a "reload to update" state (or a single retry that does `location.reload()` once).

### S5. Reload region does not block keyboard interaction

`src/ui/production/ProductionReloadRegion.tsx:55-59` uses `pointer-events-none opacity-60` and `aria-busy`. Keyboard users can
still tab into, activate, and submit controls during a refetch, which can fire duplicate mutations on stale content.
Fix: add `inert` to the content wrapper while `reloading` is true (and keep `role="status"` for announcement).

### S6. Production GET reuse keeps every successful response forever

`src/ui/production/productionApiFetchReuseCreate.ts:53-54, 70-71`. `settled` entries are removed only when the same key is
requested again. Each entry holds a `Response` whose unread `clone()` branch buffers the full body. Over a long session with
paged and filtered list URLs this grows without bound.
Fix: prune expired entries on each `fetchReuse` call (or `setTimeout` per entry) and cap the map size (for example 50).

### S7. Index build runs synchronously on every startup until it exists

`src/platform/storage/storageSchemaCreate.ts:855-856` (`events_realm_occurred_at_id_idx`, `events_realm_id_idx`) run inside
`storageSchemaCreate`, which `storageDatabaseOpen.ts:44` calls on every open. Existing databases do get the indexes (confirmed:
the statements are unconditional with `IF NOT EXISTS`). On the first start after deploy, building both indexes on the production
`events` table blocks boot. Fix: measure on a copy of prod, or document the expected one-time delay in the deploy notes.

### S8. Code-style: several files now export more than one function

- `src/features/organizations/client/organizationDiscoveryMemo.ts` (`organizationDiscoveryMemoGet`, `organizationDiscoveryMemoPrime`)
- `src/ui/production/productionApiFetch.ts:103, 106` (`productionApiFetch`, `productionApiFetchReset`)
- `src/ui/production/productionRealmIdResolve.ts:12, 23` (`productionRealmIdResolve`, `productionDiscoveryPrime`)
- `src/features/events/domain/eventAuthorizedRead.ts:35` (`eventReadAccessCheck` newly exported for `eventList.ts`)
- `src/platform/http/httpServerDiagnosticsMiddlewareCreate.ts:4` (`httpDiagnosticSkipVariable` const plus the middleware)

Fix: one file per export (for example `eventReadAccessCheck.ts`, `organizationDiscoveryMemoPrime.ts`), as the code-style skill requires.

---

## Verified: no authorization outcome change

- **Session throttle** (`src/features/sessions/actions/sessionAuthenticate.ts:130-134`): the revocation and expiry checks
  (`:56-57`) still run on every request from the same row read. `sessionLastUsedUpdate` also filtered `revokedAt IS NULL`, but
  the read-then-check is synchronous on the single connection, so nothing changes. `lastUsedAt` is used only for list ordering and
  display (`sessionRepositoryCreate.ts:54,69,263`, `AccountSessionsSection.tsx`), never for expiry or step-up. Only effect: the
  list order and displayed "last used" can lag by up to 60 s (N).
- **Middleware `realmAdministratorIs` memo** (`sessionProtectedMiddlewareCreate.ts:79-87`): one lookup per request, same
  actor and realm, same error mapping at both call sites. Outcome identical.
- **Team unassigned count**: equivalent to the old loop. `userBulkRead` only dropped users not in the realm, and the join
  does the same; `state != 'deleted'` matches the old check; `notInArray` on the team-assigned subquery matches the old
  `assignedUserIds` set.
- **Project list / projectAccessDecide**: the decision order (tenant mismatch → bootstrap → realm admin → actor state →
  memberships → grants → assignment) is unchanged versus HEAD `projectContextAuthorize`. The realm-scoped loaders filter the
  same rows the per-project queries return (grants by project and realm, roles by project and realm, assignment by
  project and user). `projectAccessLoadersCreate.ts:186-220`.
- **Events**: `eventList` still gates on `eventReadAccessCheck` (realm admin / machine / bootstrap / system) before the realm
  page query. The SQL `ORDER BY occurred_at, id` with the same cursor predicate matches the old in-memory `listRowsPage` order.
  Both paths use `pageSize + 1` and `listPageFromRows`, so the `nextPageToken` shape is identical. Minor: the in-memory tiebreak used
  `localeCompare` and SQL uses binary; this is only relevant for non-hex ids (N).
- **Route list** (`UiRouter.tsx` vs HEAD): every old route is present with the same path and component. The demo subtree is under
  `/demo` with relative paths; `/` and `/demo` both resolve to the demo hub. Production routes are unchanged.
- **Route content** (`ProductionRouteContent.tsx` vs HEAD `ProductionRouteApp.tsx:114-216`): same `Match` order and conditions.
  `Errored` still wraps the authenticated branch.
- **Bulk roles route** (`projectServerAppCreate.ts:169-190`): registered before `/projects/:projectId`, and `tenantApp.use("/projects/*")`
  covers it. Same `projectRoleRead` gate at the route and `project.role.read` per project. Ids are capped at 100 and validated.
- **CSRF**: GET/HEAD/OPTIONS skip the token exactly as the server does (`sessionProtectedMiddlewareCreate.ts:136`). Retry only on the
  exact 403 CSRF message, which is raised before the handler runs, so a retried mutation is never applied twice. Cache key includes
  realm. Logout invalidates (`sessionBrowserRequest.ts:30`, path `/sessions/logout` is what `sessionApiClientCreate.ts:90` sends).
  Sign-out cache clearing is not a security boundary: the token is double-submit against the cookie, which the browser holds, so a
  stale cached token can only cause a self-healing mismatch.
- **Mutation clearing of the GET reuse**: `productionApiFetchReuseCreate.ts:37-44` clears before and after every non-GET, and a GET that started before the
  mutation does not store (generation check at `:70`). Sign-out is a POST, so it clears too.

---

## Nits

- **N1** `src/features/admin/ui/adminActivityProductionStateCreate.ts:12`: `retryContext: () => window.location.reload()` remains a full
  reload. Plan item 10 says internal reloads are done; this one is not.
- **N2** `src/ui/production/productionApplicationContextsCreate.ts:75-79`: `realmRequest` depends only on `realmId` from discovery but
  starts after `sessions/current`. Start it right after discovery to remove one waterfall step.
- **N3** `src/features/login/ui/loginProductionAdapterCreate.ts` (`recentPending`, discover): the recent-sessions read is now issued on
  every `/login` load even when the page never shows recent accounts. Also, if `api.recentList` throws, the pending promise is
  rejected with no handler until `recentAccounts` is called (unhandled-rejection noise). Add `.catch` to the prefetch.
- **N4** `src/features/login/model/loginPostAuthDestinationResolve.ts`: `/me/organizations` now runs even when `/me` fails
  (`current.success` false). Harmless (it returns `undefined`), but it is an extra request on the error path.
- **N5** `src/features/organizations/client/organizationDiscoveryMemo.ts:11-28`: the memo has no TTL and memoizes successful
  `found: false` results for the whole SPA session. Acceptable for hostnames, but worth a comment or a short TTL.
- **N6** `src/features/projects/actions/projectAccessLoadersCreate.ts:194-196`: `realmGrants` / `realmRoles` load every grant and role in
  the realm for non-admin list calls. Bounded by realm size, not page size. Consider filtering to the page's project ids (see S2).
- **N7** `src/features/projects/ui/projectAdminPageStateCreate.ts:67` vs `src/features/admin/ui/adminPageStateCreate.ts:222`: the admin
  reload identity omits `userId`, which is in the cache key at `:222`. Not reachable today (AdminProductionAdapter does not pass
  `userId`), but latent.
- **N8** `src/ui/demoRouteDefinitions.tsx`: route config in a `.tsx` file. The code-style "view-only .tsx" rule is strict here; JSX inline
  components are the reason, so a short comment or a split into `demoRouteComponents.tsx` plus a `.ts` route table would satisfy it.
- **N9** `src/platform/storage/storageSchemaCreate.ts:856`: `events_realm_id_idx (realm_id, id)` is used only for `sortBy=id`. Every
  append now maintains three extra indexes on an append-only table. Keep it only if `sortBy=id` is a real use case.
- **N10** `src/features/projects/actions/projectRoleListMany.ts`: a single deactivated project fails the whole directory roles
  page (same behaviour as the old per-project loop, so not a regression). Mention in the UI error copy if desired.
- **N11** `src/features/account/ui/accountUserMeGetShareCreate.ts`: the shared pending `/me` can be joined by a state that mounts after a
  mutation started, so it may return pre-save data for one mount. Narrow window; acceptable.
- **N12** `src/features/events/domain/eventListFiltersCreate.ts`: still used by `eventExport.ts`; not dead, no action.

---

## Summary for the main agent

Must-fix: **M1** superseded page loads overwrite content for another identity (projectAdmin, directoryUserProfile, admin, and the other state creators).
Should-fix: **S1** CSRF invalidation race; **S2** bulk role read still N full authorizations server-side; **S3** teams persistence imports another feature's tables;
**S4** lazy chunk load failure has no fallback; **S5** reload region needs `inert`; **S6** unbounded GET reuse map; **S7** events index build on boot; **S8** multi-export files.
Authorization outcomes for the session throttle, realm-admin memo, project list batching, team unassigned count, events paging, and route list are unchanged.
