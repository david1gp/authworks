import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate as resultErrorCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { storageTransactionRun } from "../../../platform/storage/storageTransactionRun.js"
import { mfaChallengeTokenHashCreate } from "../domain/mfaChallengeTokenHashCreate.js"
import { mfaChallengeViewCreate } from "../domain/mfaChallengeViewCreate.js"
import { mfaRepositoryCreate } from "../persistence/mfaRepositoryCreate.js"
import type { MfaChallengeResponse } from "../public/mfaChallengeResponseSchema.js"
import type { MfaFactor } from "../public/mfaFactorSchema.js"
import { mfaLoginChallengeContextGet } from "../server/mfaLoginChallengeContextGet.js"
import { mfaFactorAvailabilityResolve } from "./mfaFactorAvailabilityResolve.js"

type MfaChallengeReadOptions = {
  readonly database: StorageDatabase
  readonly realmId: string
  readonly token: string
}

/**
 * Reads what the holder of a challenge token can verify with right now. The token is only issued after the first
 * factor succeeded, so this reveals nothing to a caller who has not passed it. Changes nothing.
 */
export function mfaChallengeRead(options: MfaChallengeReadOptions): Result<MfaChallengeResponse> {
  const op = "mfaChallengeRead"
  const now = options.database.runtime.now()
  return storageTransactionRun(options.database, (transaction) => {
    const context = mfaLoginChallengeContextGet({
      executor: transaction,
      now,
      realmId: options.realmId,
      token: options.token,
    })
    if (!context.success) return context
    const repository = mfaRepositoryCreate(transaction)
    const challenge = repository.mfaChallengeGetByTokenHash(options.realmId, mfaChallengeTokenHashCreate(options.token))
    if (!challenge.success) return challenge
    if (challenge.data === null || challenge.data.attempts >= challenge.data.maxAttempts)
      return resultErrorCreate(op, "The MFA challenge is invalid.", "mfa.invalid")
    const available = mfaFactorAvailabilityResolve({
      executor: transaction,
      primaryAuthenticationMethod: context.data.primaryAuthenticationMethod,
      realmId: options.realmId,
      userId: context.data.userId,
    })
    if (!available.success) return available
    const recoveryCodes = repository.mfaRecoveryCodeList(options.realmId, context.data.userId)
    if (!recoveryCodes.success) return recoveryCodes
    const enrolled: readonly MfaFactor[] = available.data
    const availableFactors: MfaFactor[] = context.data.availableFactors.filter(
      (factor) => factor !== "recovery_code" && enrolled.includes(factor),
    )
    if (recoveryCodes.data.some((code) => code.consumedAt === null)) availableFactors.push("recovery_code")
    return resultCreate({
      challenge: { ...mfaChallengeViewCreate(challenge.data), availableFactors },
      token: options.token,
    })
  })
}
