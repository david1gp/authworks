import { test } from "bun:test"
import { loginCsrfFixture } from "../../e2e/fixtures/loginCsrfFixture.js"
import { loginDiscoveryFixture } from "../../e2e/fixtures/loginDiscoveryFixture.js"
import { loginRecentSessionsFixture } from "../../e2e/fixtures/loginRecentSessionsFixture.js"
import { e2eRouteFixtureContractCheck } from "./e2eRouteFixtureContractCheck.js"

test("login discovery and session mocks match registered server contracts", () => {
  e2eRouteFixtureContractCheck([loginCsrfFixture, loginDiscoveryFixture, loginRecentSessionsFixture])
})
