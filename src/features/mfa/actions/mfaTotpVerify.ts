import * as v from "valibot"
import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate as resultErrorCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { uuidv7Create } from "../../../platform/ids/uuidv7Create.js"
import { runtimeCreate } from "../../../platform/runtime/runtimeCreate.js"
import type { Secret } from "../../../platform/secrets/Secret.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { storageTransactionRun } from "../../../platform/storage/storageTransactionRun.js"
import { eventSecurityEventAppend } from "../../events/server/eventSecurityEventAppend.js"
import { userSessionContextValidate } from "../../users/server/userSessionContextValidate.js"
import { mfaPolicyDefaults } from "../domain/mfaPolicyDefaults.js"
import { mfaTotpCodeVerify } from "../domain/mfaTotpCodeVerify.js"
import { mfaTotpSecretProtect } from "../domain/mfaTotpSecretProtect.js"
import { mfaEventPayloadSchema } from "../events/mfaEventPayloadSchema.js"
import { mfaEventTypes } from "../events/mfaEventTypes.js"
import { mfaRepositoryCreate } from "../persistence/mfaRepositoryCreate.js"
import type { MfaTotpVerifyResponse } from "../public/mfaTotpVerifyResponseSchema.js"

type MfaTotpVerifyOptions = {
  readonly actorId?: string | null
  readonly allowDevelopmentFallback?: boolean
  readonly code: string
  readonly database: StorageDatabase
  readonly encryptionSecret?: Secret | string
  readonly realmId: string
  readonly runtime?: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
  readonly userId: string
  readonly correlationId?: string
}

type MfaTotpVerifyTransactionResult =
  { readonly kind: "failed" } | { readonly kind: "verified"; readonly response: MfaTotpVerifyResponse }

export function mfaTotpVerify(options: MfaTotpVerifyOptions): Result<MfaTotpVerifyResponse> {
  const op = "mfaTotpVerify"
  if (!/^\d{6}$/.test(options.code)) return resultErrorCreate(op, "The TOTP code is invalid.", "mfa.invalid")
  const runtime = options.runtime ?? options.database.runtime
  const now = runtime.now()
  if (!Number.isSafeInteger(now) || now < 0)
    return resultErrorCreate(op, "The TOTP verification timestamp is invalid.", "mfa.invalid-timestamp")
  const correlationId = options.correlationId ?? uuidv7Create(runtime)
  const transactionResult = storageTransactionRun<MfaTotpVerifyTransactionResult>(options.database, (transaction) => {
    const activeUser = userSessionContextValidate({
      executor: transaction,
      realmId: options.realmId,
      userId: options.userId,
    })
    if (!activeUser.success) return resultErrorCreate(op, "The MFA code is invalid.", "mfa.unauthorized")
    const repository = mfaRepositoryCreate(transaction)
    const enrollment = repository.mfaEnrollmentActiveGet(options.realmId, options.userId)
    if (!enrollment.success) return enrollment
    if (enrollment.data === null) return resultErrorCreate(op, "The TOTP code is invalid.", "mfa.not-found")
    const policy = repository.mfaPolicyGet(options.realmId)
    if (!policy.success) return policy
    const settings = policy.data ?? mfaPolicyDefaults
    const lockout = repository.mfaLockoutGet(options.realmId, options.userId)
    if (!lockout.success) return lockout
    if (lockout.data?.lockedUntil !== null && lockout.data?.lockedUntil !== undefined && lockout.data.lockedUntil > now)
      return resultErrorCreate(op, "The TOTP code is invalid.", "mfa.unauthorized")
    const secret = mfaTotpSecretProtect(
      "decrypt",
      enrollment.data.encryptedSecret,
      options.realmId,
      options.encryptionSecret,
      options.allowDevelopmentFallback === true,
    )
    if (!secret.success) return resultErrorCreate(op, "The TOTP code is invalid.", "mfa.invalid")
    const verified = mfaTotpCodeVerify(
      secret.data,
      options.code,
      now,
      settings.totpWindow,
      enrollment.data.lastUsedStep,
    )
    if (!verified.success) {
      const attempts = (lockout.data?.failedAttempts ?? 0) + 1
      const saved = repository.mfaLockoutSet({
        failedAttempts: attempts,
        realmId: options.realmId,
        lockedUntil: attempts >= settings.maxAttempts ? now + settings.lockoutDurationMs : null,
        updatedAt: now,
        userId: options.userId,
        version: (lockout.data?.version ?? 0) + 1,
      })
      if (!saved.success) return saved
      return resultCreate({ kind: "failed" })
    }
    const updated = repository.mfaEnrollmentUpdate(
      options.realmId,
      options.userId,
      enrollment.data.id,
      enrollment.data.version,
      {
        lastUsedStep: verified.data,
        version: enrollment.data.version + 1,
      },
    )
    if (!updated.success) return updated
    if (updated.data === null) return resultErrorCreate(op, "The TOTP code is invalid.", "mfa.write-failed")
    const reset = repository.mfaLockoutSet({
      failedAttempts: 0,
      realmId: options.realmId,
      lockedUntil: null,
      updatedAt: now,
      userId: options.userId,
      version: (lockout.data?.version ?? 0) + 1,
    })
    if (!reset.success) return reset
    const payload = v.safeParse(mfaEventPayloadSchema, {
      enrollmentId: enrollment.data.id,
      factor: "totp",
      userId: options.userId,
    })
    if (!payload.success) return resultErrorCreate(op, "The MFA event payload is invalid.", "mfa.event-invalid")
    const event = eventSecurityEventAppend(
      transaction,
      {
        actorId: options.actorId ?? options.userId,
        aggregateId: enrollment.data.id,
        aggregateType: "mfa_totp_enrollment",
        aggregateVersion: updated.data.version,
        commandIndex: 0,
        correlationId,
        eventType: mfaEventTypes.totpVerified,
        realmId: options.realmId,
        metadata: { auditSafe: true, source: "mfa" },
        occurredAt: now,
        payload: payload.output,
        userSubjectId: options.userId,
      },
      runtime,
    )
    if (!event.success) return event
    return resultCreate({ kind: "verified", response: { method: "totp", verified: true } })
  })
  if (!transactionResult.success) return transactionResult
  if (transactionResult.data.kind === "failed")
    return resultErrorCreate(op, "The TOTP code is invalid.", "mfa.unauthorized")
  return resultCreate(transactionResult.data.response)
}
