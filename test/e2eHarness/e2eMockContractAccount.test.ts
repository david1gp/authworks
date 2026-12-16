import { test } from "bun:test"
import { accountEffectiveAccessListFixtureCreate } from "../../e2e/fixtures/accountEffectiveAccessListFixtureCreate.js"
import { accountOrganizationListFixtureCreate } from "../../e2e/fixtures/accountOrganizationListFixtureCreate.js"
import { accountTenantOrganizationsFixtureCreate } from "../../e2e/fixtures/accountTenantOrganizationsFixtureCreate.js"
import { e2eRouteFixtureContractCheck } from "./e2eRouteFixtureContractCheck.js"

const organization = {
  membership: {
    createdAt: 1_700_000_000_000,
    id: "membership-1",
    organizationId: "01900000-0000-7000-8000-000000000002",
    realmId: "01900000-0000-7000-8000-000000000001",
    roles: ["owner" as const],
    updatedAt: 1_700_000_000_000,
    userId: "01900000-0000-7000-8000-0000000000b1",
  },
  organization: {
    createdAt: 1_700_000_000_000,
    id: "01900000-0000-7000-8000-000000000002",
    name: "Northwind Labs",
    realmId: "01900000-0000-7000-8000-000000000001",
    slug: "northwind-labs",
    status: "active" as const,
    updatedAt: 1_700_000_000_000,
  },
}

test("account organization and effective access fixtures match their public schemas and composed routes", () => {
  e2eRouteFixtureContractCheck([
    accountOrganizationListFixtureCreate([organization]),
    accountTenantOrganizationsFixtureCreate([organization]),
    accountEffectiveAccessListFixtureCreate([
      {
        id: `organization:${organization.organization.id}`,
        organization,
        permissions: ["organization.read", "organization.switch"],
        roleKeys: ["owner"],
        source: "membership",
      },
    ]),
  ])
})
