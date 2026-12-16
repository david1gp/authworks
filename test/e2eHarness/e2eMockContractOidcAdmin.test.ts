import { test } from "bun:test"
import { oidcAdminFixtures } from "../../e2e/fixtures/oidcAdminFixtures.js"
import { e2eRouteFixtureContractCheck } from "./e2eRouteFixtureContractCheck.js"

test("OIDC admin fixtures match registered routes and response contracts", () => {
  e2eRouteFixtureContractCheck(Object.values(oidcAdminFixtures))
})
