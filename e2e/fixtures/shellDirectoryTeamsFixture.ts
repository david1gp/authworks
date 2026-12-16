import { teamListResponseSchema } from "../../src/features/teams/public/teamListResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const shellDirectoryTeamsFixture = {
  name: "shellDirectoryTeamsFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/organizations/:organizationId/teams",
  body: { items: [], unassignedCount: 0 },
  responseSchema: teamListResponseSchema,
} as const satisfies E2eRouteFixture
