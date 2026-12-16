import { expect, test } from "bun:test"
import { loginCsrfFixture } from "../../e2e/fixtures/loginCsrfFixture.js"
import { e2eRouteFixtureContractCheck } from "./e2eRouteFixtureContractCheck.js"

test("contract check reports fixture name, missing route and invalid body path", () => {
  expect(() =>
    e2eRouteFixtureContractCheck([
      { ...loginCsrfFixture, name: "wrongFixture", serverRoute: "/missing", body: { csrfToken: 42 } },
    ]),
  ).toThrow(/wrongFixture: route GET \/missing is not registered[\s\S]*wrongFixture: csrfToken:/)
})

test("contract check ignores route parameter names", () => {
  e2eRouteFixtureContractCheck([{ ...loginCsrfFixture, serverRoute: "/realms/:other/sessions/csrf" }])
})
