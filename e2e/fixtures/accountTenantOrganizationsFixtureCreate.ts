import { organizationListResponseSchema } from "../../src/features/organizations/public/organizationListResponseSchema.js"
import type { OrganizationMe } from "../../src/features/organizations/public/organizationMeSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export function accountTenantOrganizationsFixtureCreate(
  items: readonly Pick<OrganizationMe, "organization">[],
): E2eRouteFixture {
  return {
    name: "accountTenantOrganizationsFixture",
    method: "GET",
    serverRoute: "/realms/:realmId/organizations",
    body: { items: items.map((item) => item.organization) },
    responseSchema: organizationListResponseSchema,
  }
}
