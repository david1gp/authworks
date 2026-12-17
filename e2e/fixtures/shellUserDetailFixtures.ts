import { directoryUserAccessSchema } from "../../src/features/directory/public/directoryUserAccessSchema.js"
import { sessionListResponseSchema } from "../../src/features/sessions/public/sessionListResponseSchema.js"
import { userAuthenticationMethodsSchema } from "../../src/features/users/public/userAuthenticationMethodsSchema.js"
import { userResponseSchema } from "../../src/features/users/public/userResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"
import { shellAuthenticationMethodsFixture } from "./shellAuthenticationMethodsFixture.js"
import { shellCurrentUserFixture } from "./shellCurrentUserFixture.js"

/** Tenant user-detail reads behind `/orgs/:slug/users/:userId` (the admin user profile page). */
export const shellUserDetailFixtures = {
  access: {
    name: "shellUserDetailAccessFixture",
    method: "GET",
    serverRoute: "/realms/:realmId/users/:userId/access",
    body: { memberships: [], projectAssignments: [], realmAdministrator: false },
    responseSchema: directoryUserAccessSchema,
  },
  authenticationMethods: {
    name: "shellUserDetailAuthenticationMethodsFixture",
    method: "GET",
    serverRoute: "/realms/:realmId/users/:userId/authentication-methods",
    body: shellAuthenticationMethodsFixture.body,
    responseSchema: userAuthenticationMethodsSchema,
  },
  sessions: {
    name: "shellUserDetailSessionsFixture",
    method: "GET",
    serverRoute: "/realms/:realmId/users/:userId/sessions",
    body: { items: [] },
    responseSchema: sessionListResponseSchema,
  },
  user: {
    name: "shellUserDetailFixture",
    method: "GET",
    serverRoute: "/realms/:realmId/users/:userId",
    body: { user: shellCurrentUserFixture.body.user },
    responseSchema: userResponseSchema,
  },
} as const satisfies Record<string, E2eRouteFixture>
