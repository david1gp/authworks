import type { PasswordPolicy } from "../src/features/passwords/public/passwordPolicySchema.js"
import { liveDevSystemClientCreate } from "./liveDevSystemClientCreate.js"

/**
 * Applies a password policy override to the dev realm for the duration of `body`, then restores the
 * policy the realm had before (also when `body` throws). The system client is the only surface that
 * can write the realm policy; runs are serialized by the harness run lock, so no other live spec
 * observes the temporary policy.
 */
export async function liveRealmPasswordPolicyApply<T>(
  input: {
    readonly baseUrl: string
    readonly overrides: Partial<PasswordPolicy>
    readonly realmId: string
  },
  body: (policy: PasswordPolicy) => Promise<T>,
): Promise<T> {
  const passwords = liveDevSystemClientCreate(input.baseUrl).passwords
  const original = await passwords.passwordPolicySystemGet(input.realmId)
  if (!original.success) throw new Error(original.errorMessage)
  const applied = await passwords.passwordPolicySet(input.realmId, { ...original.data.policy, ...input.overrides })
  if (!applied.success) throw new Error(applied.errorMessage)
  let outcome: { readonly value: T } | { readonly failure: unknown }
  try {
    outcome = { value: await body(applied.data.policy) }
  } catch (failure) {
    outcome = { failure }
  }
  const restored = await passwords.passwordPolicySet(input.realmId, original.data.policy)
  if (!restored.success) throw new Error(`Restoring the realm password policy failed: ${restored.errorMessage}`)
  if ("failure" in outcome) throw outcome.failure
  return outcome.value
}
