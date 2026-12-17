import { liveDevSystemClientCreate } from "./liveDevSystemClientCreate.js"

type LiveMfaFactor = "email_otp" | "passkey" | "totp"

/**
 * Applies an MFA login policy override to the shared dev organization and returns a restore function
 * that puts the exact prior overrides back (null means inherit). Callers register the restore in
 * `afterEach` so the shared policy is restored even when a test fails or times out.
 */
export async function liveOrganizationMfaPolicyApply(input: {
  readonly allowedFactors: readonly LiveMfaFactor[]
  readonly baseUrl: string
  readonly organizationId: string
  readonly preferredFactorOrder: readonly LiveMfaFactor[]
  readonly realmId: string
  readonly requiredMfa: boolean
}): Promise<() => Promise<void>> {
  const organizations = liveDevSystemClientCreate(input.baseUrl).organizations
  const original = await organizations.organizationLoginPolicyGet(input.realmId, input.organizationId)
  if (!original.success) throw new Error(original.errorMessage)
  const restore = async (): Promise<void> => {
    const { allowedFactors, preferredFactorOrder, requiredMfa } = original.data.overrides
    const restored = await organizations.organizationLoginPolicySet(input.realmId, input.organizationId, {
      allowedFactors: allowedFactors ?? null,
      preferredFactorOrder: preferredFactorOrder ?? null,
      requiredMfa: requiredMfa ?? null,
    })
    if (!restored.success) throw new Error(`Restoring the organization login policy failed: ${restored.errorMessage}`)
  }
  const applied = await organizations.organizationLoginPolicySet(input.realmId, input.organizationId, {
    allowedFactors: [...input.allowedFactors],
    preferredFactorOrder: [...input.preferredFactorOrder],
    requiredMfa: input.requiredMfa,
  })
  if (!applied.success) {
    await restore().catch(() => undefined)
    throw new Error(applied.errorMessage)
  }
  return restore
}
