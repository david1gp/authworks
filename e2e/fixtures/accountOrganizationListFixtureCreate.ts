import { organizationMeListResponseSchema } from "../../src/features/organizations/public/organizationMeListResponseSchema.js"
import type { OrganizationMe } from "../../src/features/organizations/public/organizationMeSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export function accountOrganizationListFixtureCreate(items: readonly OrganizationMe[]): E2eRouteFixture {
  return {
    name: "accountOrganizationListFixture",
    method: "GET",
    serverRoute: "/realms/:realmId/me/organizations",
    body: { items },
    responseSchema: organizationMeListResponseSchema,
  }
}
