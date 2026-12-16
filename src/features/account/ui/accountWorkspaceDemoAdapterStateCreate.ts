import { accountDemoAdapterStateCreate } from "./accountDemoAdapterStateCreate.js"
import { accountSecurityDemoStateCreate } from "./accountSecurityDemoStateCreate.js"
import { accountSecurityProgressStateCreate } from "./accountSecurityProgressStateCreate.js"

export function accountWorkspaceDemoAdapterStateCreate() {
  const profile = accountDemoAdapterStateCreate(() => "overview")
  const security = accountSecurityDemoStateCreate(() => "overview")
  const devices = accountSecurityDemoStateCreate(() => "devices")
  const securityProgress = accountSecurityProgressStateCreate({
    identitiesCount: () => security.identities().length,
    methods: security.methods,
    passkeyCount: () => security.passkeys().length,
    user: security.user,
  })

  return { devices, profile, security, securityProgress }
}
