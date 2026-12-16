import { directoryOrganizationUserListResponseSchema } from "../../src/features/directory/public/directoryUserListSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const shellDirectoryUsersFixture = {
  name: "shellDirectoryUsersFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/organizations/:organizationId/users",
  body: { items: [] },
  responseSchema: directoryOrganizationUserListResponseSchema,
} as const satisfies E2eRouteFixture
