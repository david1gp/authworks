import { and, count, eq, gt } from "drizzle-orm"
import * as v from "valibot"
import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate as resultErrorCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import type { runtimeCreate } from "../../../platform/runtime/runtimeCreate.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { storageEventTable } from "../../../platform/storage/storageEventTable.js"
import { storageTransactionRun } from "../../../platform/storage/storageTransactionRun.js"
import { eventSecurityEventAppend } from "../../events/server/eventSecurityEventAppend.js"
import { passwordEventTypes } from "../events/passwordEventTypes.js"
import { passwordLoginEventPayloadSchema } from "../events/passwordLoginEventPayloadSchema.js"
import { passwordRepositoryCreate } from "../persistence/passwordRepositoryCreate.js"
import type { PasswordPolicy } from "../public/passwordPolicySchema.js"

type PasswordLoginRegistrationRejectionRecordOptions = {
  readonly actorId: string | null
  readonly correlationId: string
  readonly database: StorageDatabase
  readonly now: number
  readonly policy: Pick<PasswordPolicy, "lockoutDurationMs" | "maximumAttempts">
  readonly realmId: string
  readonly runtime: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
  readonly userId: string
}

/**
 * Records a sign-in rejected by the registration gate, right or wrong password alike. Lockout attempts are not
 * touched. As with failed logins, at most the policy's maximum attempts are recorded per lockout duration.
 */
export function passwordLoginRegistrationRejectionRecord(
  options: PasswordLoginRegistrationRejectionRecordOptions,
): Result<unknown> {
  const op = "passwordLoginRegistrationRejectionRecord"
  return storageTransactionRun<unknown>(options.database, (transaction) => {
    const recent = transaction
      .select({ total: count() })
      .from(storageEventTable)
      .where(
        and(
          eq(storageEventTable.realmId, options.realmId),
          eq(storageEventTable.aggregateType, "password"),
          eq(storageEventTable.aggregateId, options.userId),
          eq(storageEventTable.eventType, passwordEventTypes.loginFailed),
          gt(storageEventTable.occurredAt, options.now - options.policy.lockoutDurationMs),
        ),
      )
      .get()
    if ((recent?.total ?? 0) >= options.policy.maximumAttempts) return resultCreate(undefined)
    const eventVersion = passwordRepositoryCreate(transaction).passwordEventVersionGet(options.realmId, options.userId)
    if (!eventVersion.success) return eventVersion
    const payload = v.safeParse(passwordLoginEventPayloadSchema, { reason: "not_verified" })
    if (!payload.success) return resultErrorCreate(op, "The login event payload is invalid.", "passwords.event-invalid")
    return eventSecurityEventAppend(
      transaction,
      {
        actorId: options.actorId,
        aggregateId: options.userId,
        aggregateType: "password",
        aggregateVersion: eventVersion.data + 1,
        commandIndex: 0,
        correlationId: options.correlationId,
        eventType: passwordEventTypes.loginFailed,
        realmId: options.realmId,
        metadata: { auditSafe: true, source: "passwords" },
        occurredAt: options.now,
        payload: payload.output,
        userSubjectId: options.userId,
      },
      options.runtime,
    )
  })
}
