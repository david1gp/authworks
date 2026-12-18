import { productionSessionContextGet } from "../../../ui/production/productionSessionContextGet.js"
import { userApiClientCreate } from "../../users/client/userApiClientCreate.js"
import { accountProductionAdapterStateCreate } from "./accountProductionAdapterStateCreate.js"
import { accountSecurityProductionStateCreate } from "./accountSecurityProductionStateCreate.js"
import { accountSecurityProgressStateCreate } from "./accountSecurityProgressStateCreate.js"
import { accountUserMeGetShareCreate } from "./accountUserMeGetShareCreate.js"
import { accountUserMeHandoffCreate } from "./accountUserMeHandoffCreate.js"
import { accountWorkspaceAdministrationHrefGet } from "./accountWorkspaceAdministrationHrefGet.js"

export function accountWorkspaceProductionAdapterStateCreate(realmId: () => string) {
  const session = productionSessionContextGet()
  // Profile and security mount together and both read `/me`; one pending read serves both.
  const userMeGet = accountUserMeGetShareCreate(
    accountUserMeHandoffCreate(userApiClientCreate({ baseUrl: window.location.origin }).userMeGet, session),
  )
  const profile = accountProductionAdapterStateCreate(() => "overview", {
    get realmId() {
      return realmId()
    },
    userMeGet,
  })
  const security = accountSecurityProductionStateCreate({
    onIdentityLinked: () => void profile.load(true),
    realmId,
    screen: () => "overview",
    userMeGet,
  })
  const devices = accountSecurityProductionStateCreate({
    realmId,
    screen: () => "devices",
  })
  const securityProgress = accountSecurityProgressStateCreate({
    identitiesCount: () => security.identities().length,
    methods: security.methods,
    passkeyCount: () => security.passkeys().length,
    user: security.user,
  })

  return {
    devices,
    administrationHref: () => accountWorkspaceAdministrationHrefGet(session.guard, session.organizations),
    profile,
    security,
    securityProgress,
    userLabel: () => {
      const user = profile.user.get()
      return user?.profile.displayName || user?.email || user?.userName || ""
    },
  }
}
