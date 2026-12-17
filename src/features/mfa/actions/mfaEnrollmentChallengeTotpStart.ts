import { type Result } from "#result"
import { resultErrorCodedCreate as resultErrorCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import type { runtimeCreate } from "../../../platform/runtime/runtimeCreate.js"
import type { Secret } from "../../../platform/secrets/Secret.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { storageTransactionRun } from "../../../platform/storage/storageTransactionRun.js"
import type { MfaEnrollmentChallengeTotpStartRequest } from "../public/mfaEnrollmentChallengeTotpStartRequestSchema.js"
import type { MfaTotpEnrollmentStartResponse } from "../public/mfaTotpEnrollmentStartResponseSchema.js"
import { mfaLoginChallengeContextGet } from "../server/mfaLoginChallengeContextGet.js"
import { mfaTotpEnrollmentStart } from "./mfaTotpEnrollmentStart.js"

type MfaEnrollmentChallengeTotpStartOptions = {
  readonly allowDevelopmentFallback?: boolean
  readonly database: StorageDatabase
  readonly encryptionSecret?: Secret | string
  readonly input: MfaEnrollmentChallengeTotpStartRequest
  readonly realmId: string
  readonly runtime?: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
}

/** Starts TOTP enrollment for the user an enrollment-scoped login challenge was issued to. */
export function mfaEnrollmentChallengeTotpStart(
  options: MfaEnrollmentChallengeTotpStartOptions,
): Result<MfaTotpEnrollmentStartResponse> {
  const op = "mfaEnrollmentChallengeTotpStart"
  const runtime = options.runtime ?? options.database.runtime
  const context = storageTransactionRun(options.database, (transaction) =>
    mfaLoginChallengeContextGet({
      executor: transaction,
      expectedPurpose: "enroll",
      now: runtime.now(),
      realmId: options.realmId,
      token: options.input.token,
    }),
  )
  if (!context.success || !context.data.availableFactors.includes("totp"))
    return resultErrorCreate(op, "The MFA challenge is invalid.", "mfa.invalid")
  return mfaTotpEnrollmentStart({
    actorId: context.data.userId,
    allowDevelopmentFallback: options.allowDevelopmentFallback,
    database: options.database,
    encryptionSecret: options.encryptionSecret,
    input: options.input.label === undefined ? {} : { label: options.input.label },
    realmId: options.realmId,
    runtime,
    userId: context.data.userId,
  })
}
