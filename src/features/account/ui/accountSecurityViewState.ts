import type { accountSecurityDemoStateCreate } from "./accountSecurityDemoStateCreate.js"
import type { accountSecurityProductionStateCreate } from "./accountSecurityProductionStateCreate.js"

export type AccountSecurityViewState =
  ReturnType<typeof accountSecurityProductionStateCreate> | ReturnType<typeof accountSecurityDemoStateCreate>
