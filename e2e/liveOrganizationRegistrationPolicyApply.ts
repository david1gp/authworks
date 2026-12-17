import { liveDevSystemClientCreate } from "./liveDevSystemClientCreate.js"

/**
 * Overrides `allowRegistration` on the shared dev organization for the duration of `body`, then
 * restores the exact prior override (null means inherit), also when `body` throws. Runs are
 * serialized by the harness run lock, so no other live spec observes the temporary policy.
 */
export async function liveOrganizationRegistrationPolicyApply<T>(
  input: {
    readonly allowRegistration: boolean
    readonly baseUrl: string
    readonly organizationId: string
    readonly realmId: string
  },
  body: () => Promise<T>,
): Promise<T> {
  const organizations = liveDevSystemClientCreate(input.baseUrl).organizations
  const original = await organizations.organizationLoginPolicyGet(input.realmId, input.organizationId)
  if (!original.success) throw new Error(original.errorMessage)
  const applied = await organizations.organizationLoginPolicySet(input.realmId, input.organizationId, {
    allowRegistration: input.allowRegistration,
  })
  if (!applied.success) throw new Error(applied.errorMessage)
  let outcome: { readonly value: T } | { readonly failure: unknown }
  try {
    outcome = { value: await body() }
  } catch (failure) {
    outcome = { failure }
  }
  const restored = await organizations.organizationLoginPolicySet(input.realmId, input.organizationId, {
    allowRegistration: original.data.overrides.allowRegistration ?? null,
  })
  if (!restored.success) throw new Error(`Restoring the organization login policy failed: ${restored.errorMessage}`)
  if ("failure" in outcome) throw outcome.failure
  return outcome.value
}
