import { test } from "bun:test"
import { adminCurrentSessionFixture } from "../../e2e/fixtures/adminCurrentSessionFixture.js"
import { adminOrganizationDiscoveryFixture } from "../../e2e/fixtures/adminOrganizationDiscoveryFixture.js"
import { adminRealmFixture } from "../../e2e/fixtures/adminRealmFixture.js"
import { e2eRouteFixtureContractCheck } from "./e2eRouteFixtureContractCheck.js"

test("admin bootstrap fixtures match registered routes and response contracts", () => {
  const realmId = "018f0000-0000-7000-8000-000000000001"
  e2eRouteFixtureContractCheck([
    adminCurrentSessionFixture({ realmId }),
    adminOrganizationDiscoveryFixture({
      organizationId: "018f0000-0000-7000-8000-000000000002",
      organizationName: "Northwind Labs",
      realmId,
    }),
    adminRealmFixture({ realmId }),
  ])
})
