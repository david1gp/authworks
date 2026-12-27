import * as v from "valibot"
import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate as resultErrorCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { uuidv7Create } from "../../../platform/ids/uuidv7Create.js"
import type { runtimeCreate } from "../../../platform/runtime/runtimeCreate.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { storageTransactionRun } from "../../../platform/storage/storageTransactionRun.js"
import { eventSecurityEventAppend } from "../../events/server/eventSecurityEventAppend.js"
import { sessionIssue } from "../../sessions/actions/sessionIssue.js"
import { userSessionContextValidate } from "../../users/server/userSessionContextValidate.js"
import { mfaChallengeTokenHashCreate } from "../domain/mfaChallengeTokenHashCreate.js"
import { mfaEventPayloadSchema } from "../events/mfaEventPayloadSchema.js"
import { mfaEventTypes } from "../events/mfaEventTypes.js"
import { mfaRepositoryCreate } from "../persistence/mfaRepositoryCreate.js"
import type { MfaLoginResponse } from "../public/mfaLoginResponseSchema.js"
import { mfaLoginChallengeContextGet } from "../server/mfaLoginChallengeContextGet.js"

type MfaEnrollmentChallengeCompleteOptions = {
  readonly database: StorageDatabase
  readonly realmId: string
  readonly runtime?: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
  readonly token: string
}

/**
 * Consumes an enrollment-scoped login challenge after the user confirmed their new TOTP factor, and issues the
 * multi-factor session the primary authentication was waiting for.
 */
export function mfaEnrollmentChallengeComplete(
  options: MfaEnrollmentChallengeCompleteOptions,
): Result<MfaLoginResponse> {
  const op = "mfaEnrollmentChallengeComplete"
  const runtime = options.runtime ?? options.database.runtime
  const now = runtime.now()
  const correlationId = uuidv7Create(runtime)
  return storageTransactionRun(options.database, (transaction) => {
    const context = mfaLoginChallengeContextGet({
      executor: transaction,
      expectedPurpose: "enroll",
      now,
      realmId: options.realmId,
      token: options.token,
    })
    if (!context.success) return resultErrorCreate(op, "The MFA challenge is invalid.", "mfa.invalid")
    const repository = mfaRepositoryCreate(transaction)
    const challenge = repository.mfaChallengeGetByTokenHash(options.realmId, mfaChallengeTokenHashCreate(options.token))
    if (!challenge.success) return challenge
    if (challenge.data === null || challenge.data.consumedAt !== null)
      return resultErrorCreate(op, "The MFA challenge is invalid.", "mfa.invalid")
    const activeUser = userSessionContextValidate({
      executor: transaction,
      realmId: options.realmId,
      userId: challenge.data.userId,
    })
    if (!activeUser.success) return resultErrorCreate(op, "The MFA code is invalid.", "mfa.unauthorized")
    // The session may only be issued once the challenge's user really holds an active TOTP factor.
    const active = repository.mfaEnrollmentActiveGet(options.realmId, challenge.data.userId)
    if (!active.success) return active
    if (active.data === null) return resultErrorCreate(op, "The MFA challenge is invalid.", "mfa.invalid")
    const consumed = repository.mfaChallengeUpdate(options.realmId, challenge.data.id, challenge.data.version, {
      consumedAt: now,
      version: challenge.data.version + 1,
    })
    if (!consumed.success) return consumed
    if (consumed.data === null) return resultErrorCreate(op, "The MFA challenge is invalid.", "mfa.write-failed")
    const payload = v.safeParse(mfaEventPayloadSchema, {
      challengeId: challenge.data.id,
      factor: "totp",
      purpose: "enroll",
      userId: challenge.data.userId,
    })
    if (!payload.success) return resultErrorCreate(op, "The MFA event payload is invalid.", "mfa.event-invalid")
    const event = eventSecurityEventAppend(
      transaction,
      {
        actorId: challenge.data.userId,
        aggregateId: challenge.data.id,
        aggregateType: "mfa_challenge",
        aggregateVersion: consumed.data.version,
        commandIndex: 0,
        correlationId,
        eventType: mfaEventTypes.challengeCompleted,
        realmId: options.realmId,
        metadata: { auditSafe: true, source: "mfa" },
        occurredAt: now,
        payload: payload.output,
        userSubjectId: challenge.data.userId,
      },
      runtime,
    )
    if (!event.success) return event
    const session = sessionIssue({
      actorId: challenge.data.userId,
      assurance: "multi_factor",
      authenticationMethod: context.data.primaryAuthenticationMethod,
      commandIndex: 1,
      correlationId,
      database: options.database,
      deviceMetadata: {
        ...(challenge.data.deviceDescription === null ? {} : { description: challenge.data.deviceDescription }),
        ...(challenge.data.deviceFingerprint === null ? {} : { fingerprint: challenge.data.deviceFingerprint }),
        ...(challenge.data.ipAddress === null ? {} : { ipAddress: challenge.data.ipAddress }),
        ...(challenge.data.userAgent === null ? {} : { userAgent: challenge.data.userAgent }),
      },
      executor: transaction,
      mfaChallengeId: challenge.data.id,
      mfaMethod: "totp",
      organizationId: challenge.data.organizationId ?? undefined,
      realmId: options.realmId,
      runtime,
      userId: challenge.data.userId,
    })
    if (!session.success)
      return resultErrorCreate(op, "The multi-factor session could not be created.", "mfa.write-failed")
    return resultCreate({
      authentication: { authenticatedAt: now, realmId: options.realmId, userId: challenge.data.userId },
      session: session.data,
    })
  })
}
