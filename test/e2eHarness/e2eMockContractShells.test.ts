import { test } from "bun:test"
import { anonymousSessionCurrentFixture } from "../../e2e/fixtures/anonymousSessionCurrentFixture.js"
import { loginCsrfFixture } from "../../e2e/fixtures/loginCsrfFixture.js"
import { loginPasswordPolicyFixture } from "../../e2e/fixtures/loginPasswordPolicyFixture.js"
import { shellAuthenticationMethodsFixture } from "../../e2e/fixtures/shellAuthenticationMethodsFixture.js"
import { shellConsentsFixture } from "../../e2e/fixtures/shellConsentsFixture.js"
import { shellCurrentUserFixture } from "../../e2e/fixtures/shellCurrentUserFixture.js"
import { shellDirectorySummaryFixture } from "../../e2e/fixtures/shellDirectorySummaryFixture.js"
import { shellDirectoryTeamsFixture } from "../../e2e/fixtures/shellDirectoryTeamsFixture.js"
import { shellDirectoryUsersFixture } from "../../e2e/fixtures/shellDirectoryUsersFixture.js"
import { shellDiscoveryFixture } from "../../e2e/fixtures/shellDiscoveryFixture.js"
import { shellEffectiveAccessFixture } from "../../e2e/fixtures/shellEffectiveAccessFixture.js"
import { shellEmailsFixture } from "../../e2e/fixtures/shellEmailsFixture.js"
import { shellEventsFixture } from "../../e2e/fixtures/shellEventsFixture.js"
import { shellExternalIdentitiesFixture } from "../../e2e/fixtures/shellExternalIdentitiesFixture.js"
import { shellExternalProvidersFixture } from "../../e2e/fixtures/shellExternalProvidersFixture.js"
import { shellMyInvitationsFixture } from "../../e2e/fixtures/shellMyInvitationsFixture.js"
import { shellOrganizationSwitchFixture } from "../../e2e/fixtures/shellOrganizationSwitchFixture.js"
import { shellOrganizationsFixture } from "../../e2e/fixtures/shellOrganizationsFixture.js"
import { shellOrgInvitationsFixture } from "../../e2e/fixtures/shellOrgInvitationsFixture.js"
import { shellPasskeysFixture } from "../../e2e/fixtures/shellPasskeysFixture.js"
import { shellRealmFixture } from "../../e2e/fixtures/shellRealmFixture.js"
import { shellRealmSummaryFixture } from "../../e2e/fixtures/shellRealmSummaryFixture.js"
import { shellRefreshTokensFixture } from "../../e2e/fixtures/shellRefreshTokensFixture.js"
import { shellRestrictedUserFixture } from "../../e2e/fixtures/shellRestrictedUserFixture.js"
import { shellSecurityHistoryFixture } from "../../e2e/fixtures/shellSecurityHistoryFixture.js"
import { shellSessionFixture } from "../../e2e/fixtures/shellSessionFixture.js"
import { shellSessionsFixture } from "../../e2e/fixtures/shellSessionsFixture.js"
import { shellSwitchOrganizationsFixture } from "../../e2e/fixtures/shellSwitchOrganizationsFixture.js"
import { shellUserDetailFixtures } from "../../e2e/fixtures/shellUserDetailFixtures.js"
import { shellWhatsappUsageFixture } from "../../e2e/fixtures/shellWhatsappUsageFixture.js"
import { e2eRouteFixtureContractCheck } from "./e2eRouteFixtureContractCheck.js"

test("shell route mocks match registered routes and response contracts", () => {
  e2eRouteFixtureContractCheck([
    shellWhatsappUsageFixture,
    shellEventsFixture,
    shellRealmSummaryFixture,
    loginCsrfFixture,
    shellEmailsFixture,
    shellCurrentUserFixture,
    shellOrganizationsFixture,
    shellAuthenticationMethodsFixture,
    shellDirectorySummaryFixture,
    shellDirectoryUsersFixture,
    shellDirectoryTeamsFixture,
    shellRestrictedUserFixture,
    shellSwitchOrganizationsFixture,
    shellOrganizationSwitchFixture,

    shellMyInvitationsFixture,
    shellOrgInvitationsFixture,
    shellSessionsFixture,
    shellDiscoveryFixture,
    shellRealmFixture,
    shellSessionFixture,
    shellConsentsFixture,
    shellEffectiveAccessFixture,
    shellExternalIdentitiesFixture,
    shellExternalProvidersFixture,
    shellPasskeysFixture,
    shellRefreshTokensFixture,
    shellSecurityHistoryFixture,
    anonymousSessionCurrentFixture,
    loginPasswordPolicyFixture,
    ...Object.values(shellUserDetailFixtures),
  ])
})
