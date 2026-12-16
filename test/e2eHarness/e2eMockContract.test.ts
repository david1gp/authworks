import { test } from "bun:test"
import { loginCsrfFixture } from "../../e2e/fixtures/loginCsrfFixture.js"
import { loginRecentSessionsFixture } from "../../e2e/fixtures/loginRecentSessionsFixture.js"
import { e2eRouteFixtureContractCheck } from "./e2eRouteFixtureContractCheck.js"

test("login session fixtures match their public schemas and composed routes", () => {
  e2eRouteFixtureContractCheck([loginCsrfFixture, loginRecentSessionsFixture])
})
