import { test } from "bun:test"
import { loginCsrfFixture } from "../../e2e/fixtures/loginCsrfFixture.js"
import { teamsAdminEmptyAccessFixture } from "../../e2e/fixtures/teamsAdminEmptyAccessFixture.js"
import { teamsAdminInvitationsFixture } from "../../e2e/fixtures/teamsAdminInvitationsFixture.js"
import { teamsAdminSummaryFixture } from "../../e2e/fixtures/teamsAdminSummaryFixture.js"
import { e2eRouteFixtureContractCheck } from "./e2eRouteFixtureContractCheck.js"

test("teams admin static fixtures match registered response contracts", () => {
  e2eRouteFixtureContractCheck([
    loginCsrfFixture,
    teamsAdminEmptyAccessFixture,
    teamsAdminInvitationsFixture,
    teamsAdminSummaryFixture,
  ])
})
