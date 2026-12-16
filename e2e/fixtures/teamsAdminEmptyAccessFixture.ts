import { directoryUserAccessSchema } from "../../src/features/directory/public/directoryUserAccessSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const teamsAdminEmptyAccessFixture = {
  name: "teamsAdminEmptyAccessFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/users/:userId/access",
  body: { memberships: [], projectAssignments: [], realmAdministrator: false },
  responseSchema: directoryUserAccessSchema,
} as const satisfies E2eRouteFixture
