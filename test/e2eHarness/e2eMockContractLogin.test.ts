import { test } from "bun:test"
import { anonymousSessionCurrentFixture } from "../../e2e/fixtures/anonymousSessionCurrentFixture.js"
import { loginCsrfFixture } from "../../e2e/fixtures/loginCsrfFixture.js"
import { loginDiscoveryFixture } from "../../e2e/fixtures/loginDiscoveryFixture.js"
import { loginPasswordPolicyFixture } from "../../e2e/fixtures/loginPasswordPolicyFixture.js"
import { loginRecentSessionsFixture } from "../../e2e/fixtures/loginRecentSessionsFixture.js"
import { e2eRouteFixtureContractCheck } from "./e2eRouteFixtureContractCheck.js"

test("login discovery and session mocks match registered server contracts", () => {
  e2eRouteFixtureContractCheck([
    anonymousSessionCurrentFixture,
    loginCsrfFixture,
    loginDiscoveryFixture,
    loginPasswordPolicyFixture,
    loginRecentSessionsFixture,
  ])
})
