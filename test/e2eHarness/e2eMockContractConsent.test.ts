import { test } from "bun:test"
import { anonymousSessionCurrentFixture } from "../../e2e/fixtures/anonymousSessionCurrentFixture.js"
import { consentDiscoveryFixture } from "../../e2e/fixtures/consentDiscoveryFixture.js"
import { consentInteractionErrorFixture } from "../../e2e/fixtures/consentInteractionErrorFixture.js"
import { consentInteractionFixture } from "../../e2e/fixtures/consentInteractionFixture.js"
import { consentRedirectFixtureCreate } from "../../e2e/fixtures/consentRedirectFixtureCreate.js"
import { loginCsrfFixture } from "../../e2e/fixtures/loginCsrfFixture.js"
import { loginPasswordPolicyFixture } from "../../e2e/fixtures/loginPasswordPolicyFixture.js"
import { loginRecentSessionsFixture } from "../../e2e/fixtures/loginRecentSessionsFixture.js"
import { e2eRouteFixtureContractCheck } from "./e2eRouteFixtureContractCheck.js"

test("consent mock responses match registered server contracts", () => {
  e2eRouteFixtureContractCheck([
    consentDiscoveryFixture,
    consentInteractionErrorFixture,
    consentInteractionFixture,
    consentRedirectFixtureCreate("https://client.example/callback?code=code-e2e"),
    loginCsrfFixture,
    loginPasswordPolicyFixture,
    loginRecentSessionsFixture,
    anonymousSessionCurrentFixture,
  ])
})
