import * as v from "valibot"

export const accountSecurityScreenSchema = v.picklist([
  "overview",
  "devices",
  "sessions",
  "passkeys",
  "factors",
  "recovery-codes",
  "identities",
  "refresh-tokens",
  "security-history",
])

export type AccountSecurityScreen = v.InferOutput<typeof accountSecurityScreenSchema>
