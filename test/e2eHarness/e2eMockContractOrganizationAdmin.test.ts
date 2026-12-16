import { test } from "bun:test"
import { organizationAdminCsrfFixture } from "../../e2e/fixtures/organizationAdminCsrfFixture.js"
import { organizationAdminInvitationRevokeFixture } from "../../e2e/fixtures/organizationAdminInvitationRevokeFixture.js"
import { organizationAdminSessionRevokeFixture } from "../../e2e/fixtures/organizationAdminSessionRevokeFixture.js"
import { e2eRouteFixtureContractCheck } from "./e2eRouteFixtureContractCheck.js"

test("organization admin mock responses match their server contracts", () => {
  e2eRouteFixtureContractCheck([
    organizationAdminCsrfFixture,
    organizationAdminInvitationRevokeFixture,
    organizationAdminSessionRevokeFixture,
  ])
})
