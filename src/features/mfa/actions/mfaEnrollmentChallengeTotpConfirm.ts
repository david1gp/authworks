import { type Result } from "#result"
import { resultErrorCodedCreate as resultErrorCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import type { runtimeCreate } from "../../../platform/runtime/runtimeCreate.js"
import type { Secret } from "../../../platform/secrets/Secret.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { storageTransactionRun } from "../../../platform/storage/storageTransactionRun.js"
import { mfaChallengeTokenHashCreate } from "../domain/mfaChallengeTokenHashCreate.js"
import { mfaRepositoryCreate } from "../persistence/mfaRepositoryCreate.js"
import type { MfaEnrollmentChallengeTotpConfirmRequest } from "../public/mfaEnrollmentChallengeTotpConfirmRequestSchema.js"
import type { MfaLoginResponse } from "../public/mfaLoginResponseSchema.js"
import { mfaLoginChallengeContextGet } from "../server/mfaLoginChallengeContextGet.js"
import { mfaEnrollmentChallengeComplete } from "./mfaEnrollmentChallengeComplete.js"
import { mfaTotpEnrollmentConfirm } from "./mfaTotpEnrollmentConfirm.js"

type MfaEnrollmentChallengeTotpConfirmOptions = {
  readonly allowDevelopmentFallback?: boolean
  readonly database: StorageDatabase
  readonly encryptionSecret?: Secret | string
  readonly input: MfaEnrollmentChallengeTotpConfirmRequest
  readonly realmId: string
  readonly runtime?: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
}

/**
 * Confirms the TOTP factor started from an enrollment-scoped challenge, then completes the challenge so the
 * session withheld at primary authentication is issued. Wrong codes spend challenge attempts.
 */
export function mfaEnrollmentChallengeTotpConfirm(
  options: MfaEnrollmentChallengeTotpConfirmOptions,
): Result<MfaLoginResponse> {
  const op = "mfaEnrollmentChallengeTotpConfirm"
  const runtime = options.runtime ?? options.database.runtime
  const now = runtime.now()
  const context = storageTransactionRun(options.database, (transaction) => {
    const resolved = mfaLoginChallengeContextGet({
      executor: transaction,
      expectedPurpose: "enroll",
      now,
      realmId: options.realmId,
      token: options.input.token,
    })
    if (!resolved.success) return resolved
    const challenge = mfaRepositoryCreate(transaction).mfaChallengeGetByTokenHash(
      options.realmId,
      mfaChallengeTokenHashCreate(options.input.token),
    )
    if (!challenge.success) return challenge
    if (challenge.data === null || challenge.data.attempts >= challenge.data.maxAttempts)
      return resultErrorCreate(op, "The MFA challenge is invalid.", "mfa.invalid")
    return resolved
  })
  if (!context.success || !context.data.availableFactors.includes("totp"))
    return resultErrorCreate(op, "The MFA challenge is invalid.", "mfa.invalid")
  const confirmed = mfaTotpEnrollmentConfirm({
    actorId: context.data.userId,
    allowDevelopmentFallback: options.allowDevelopmentFallback,
    database: options.database,
    encryptionSecret: options.encryptionSecret,
    input: { code: options.input.code, enrollmentId: options.input.enrollmentId },
    realmId: options.realmId,
    runtime,
    userId: context.data.userId,
  })
  if (!confirmed.success) {
    mfaEnrollmentChallengeAttemptRecord(options, now)
    return confirmed
  }
  return mfaEnrollmentChallengeComplete({
    database: options.database,
    realmId: options.realmId,
    runtime,
    token: options.input.token,
  })
}

function mfaEnrollmentChallengeAttemptRecord(options: MfaEnrollmentChallengeTotpConfirmOptions, now: number): void {
  storageTransactionRun(options.database, (transaction) => {
    const repository = mfaRepositoryCreate(transaction)
    const challenge = repository.mfaChallengeGetByTokenHash(
      options.realmId,
      mfaChallengeTokenHashCreate(options.input.token),
    )
    if (!challenge.success) return challenge
    if (challenge.data === null || challenge.data.consumedAt !== null)
      return resultErrorCreate("mfaEnrollmentChallengeTotpConfirm", "The MFA challenge is invalid.", "mfa.invalid")
    const attempts = challenge.data.attempts + 1
    return repository.mfaChallengeUpdate(options.realmId, challenge.data.id, challenge.data.version, {
      attempts,
      consumedAt: attempts >= challenge.data.maxAttempts ? now : null,
      version: challenge.data.version + 1,
    })
  })
}
