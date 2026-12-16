import { directoryOrganizationUserSummarySchema } from "../../src/features/directory/public/directoryOrganizationUserSummarySchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const shellDirectorySummaryFixture = {
  name: "shellDirectorySummaryFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/organizations/:organizationId/users/summary",
  body: { roles: { admin: 0, guest: 0, member: 0, owner: 0 }, total: 0 },
  responseSchema: directoryOrganizationUserSummarySchema,
} as const satisfies E2eRouteFixture
