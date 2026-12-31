import type { AuthenticatedStatusTone } from "../../../ui/authenticated/authenticatedStatusTone.js"
import type { OidcSigningKeyStatus } from "../public/oidcSigningKeyStatusSchema.js"

const tones = { active: "success", retired: "neutral" } as const satisfies Record<
  OidcSigningKeyStatus,
  AuthenticatedStatusTone
>

export function oidcAdminSigningKeyStatusTone(status: OidcSigningKeyStatus): AuthenticatedStatusTone {
  return (tones as Record<string, AuthenticatedStatusTone>)[status] ?? "neutral"
}
