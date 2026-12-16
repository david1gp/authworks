import { test } from "bun:test"
import { machineAdminFixtures } from "../../e2e/fixtures/machineAdminFixtures.js"
import { e2eRouteFixtureContractCheck } from "./e2eRouteFixtureContractCheck.js"

test("machine admin mock responses match server contracts", () => {
  e2eRouteFixtureContractCheck(Object.values(machineAdminFixtures()))
})
