import { directoryOrganizationUserSummarySchema } from "../../src/features/directory/public/directoryOrganizationUserSummarySchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const teamsAdminSummaryFixture = {
  name: "teamsAdminSummaryFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/organizations/:organizationId/users/summary",
  body: { roles: { admin: 0, guest: 0, member: 3, owner: 1 }, total: 4 },
  responseSchema: directoryOrganizationUserSummarySchema,
} as const satisfies E2eRouteFixture
