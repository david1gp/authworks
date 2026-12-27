import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import type { StorageExecutor } from "../../../platform/storage/storageSchema.js"
import { organizationLoginPolicyResolve } from "../../organizations/actions/organizationLoginPolicyResolve.js"
import { mfaFactorAvailabilityResolve } from "../actions/mfaFactorAvailabilityResolve.js"
import { mfaPolicyDefaults } from "../domain/mfaPolicyDefaults.js"
import { mfaRepositoryCreate } from "../persistence/mfaRepositoryCreate.js"

type MfaLoginMultiFactorPossibleOptions = {
  readonly database: StorageDatabase
  readonly executor: StorageExecutor
  readonly organizationId?: string
  readonly realmId: string
  readonly userId: string
}

/**
 * Whether a new sign-in of this user can end in a multi-factor session: MFA is required (with enrollment when no
 * factor exists yet), or MFA is optional and a permitted TOTP or passkey factor is enrolled.
 */
export function mfaLoginMultiFactorPossible(options: MfaLoginMultiFactorPossibleOptions): Result<boolean> {
  const realmPolicy = mfaRepositoryCreate(options.executor).mfaPolicyGet(options.realmId)
  if (!realmPolicy.success) return realmPolicy
  const organizationPolicy = organizationLoginPolicyResolve({
    database: options.database,
    executor: options.executor,
    organizationId: options.organizationId,
    realmId: options.realmId,
  })
  if (!organizationPolicy.success) return organizationPolicy
  const mode = (realmPolicy.data ?? mfaPolicyDefaults).mode
  if (
    mode === "required" ||
    organizationPolicy.data.requiredMfa ||
    organizationPolicy.data.minimumStepUpAssurance === "multi_factor"
  )
    return resultCreate(true)
  if (mode !== "optional") return resultCreate(false)
  const available = mfaFactorAvailabilityResolve({
    executor: options.executor,
    primaryAuthenticationMethod: "password",
    realmId: options.realmId,
    userId: options.userId,
  })
  if (!available.success) return available
  return resultCreate(
    available.data.some(
      (factor) =>
        (factor === "totp" || factor === "passkey") && organizationPolicy.data.allowedFactors.includes(factor),
    ),
  )
}
