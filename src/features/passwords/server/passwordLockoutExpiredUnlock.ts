import { and, eq } from "drizzle-orm"
import * as v from "valibot"
import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate as resultErrorCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { otpLockoutRepositoryCreate } from "../../../platform/lockout/otpLockoutRepositoryCreate.js"
import type { runtimeCreate } from "../../../platform/runtime/runtimeCreate.js"
import { storageEventAppend } from "../../../platform/storage/storageEventAppend.js"
import type { StorageTransaction } from "../../../platform/storage/storageSchema.js"
import { eventSecurityEventAppend } from "../../events/server/eventSecurityEventAppend.js"
import { userEventTypes } from "../../users/events/userEventTypes.js"
import { userStateChangedEventPayloadSchema } from "../../users/events/userStateChangedEventPayloadSchema.js"
import { userTable } from "../../users/persistence/userTable.js"
import { passwordEventTypes } from "../events/passwordEventTypes.js"
import { passwordUnlockedEventPayloadSchema } from "../events/passwordUnlockedEventPayloadSchema.js"
import { passwordRepositoryCreate } from "../persistence/passwordRepositoryCreate.js"

type PasswordLockoutExpiredUnlockInput = {
  readonly correlationId: string
  readonly now: number
  readonly realmId: string
  readonly runtime: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
  readonly source: string
  readonly userId: string
}

/**
 * Reactivates a user and resets the lockout, with the same events as password sign-in.
 * Call only after `passwordLockoutExpired` returned true, in the transaction of the sign-in.
 */
export function passwordLockoutExpiredUnlock(
  transaction: StorageTransaction,
  input: PasswordLockoutExpiredUnlockInput,
): Result<void> {
  const op = "passwordLockoutExpiredUnlock"
  const repository = passwordRepositoryCreate(transaction)
  const user = repository.passwordUserGet(input.realmId, input.userId)
  if (!user.success) return user
  if (user.data === null || user.data.state !== "locked")
    return resultErrorCreate(op, "The user is not locked.", "passwords.unauthorized")
  const unlocked = transaction
    .update(userTable)
    .set({ state: "active", updatedAt: input.now, version: user.data.version + 1 })
    .where(and(eq(userTable.id, input.userId), eq(userTable.realmId, input.realmId)))
    .returning()
    .get()
  if (unlocked === undefined) return resultErrorCreate(op, "The user is not locked.", "passwords.unauthorized")
  const statePayload = v.safeParse(userStateChangedEventPayloadSchema, { from: "locked", to: "active" })
  const unlockedPayload = v.safeParse(passwordUnlockedEventPayloadSchema, { unlockedAt: input.now })
  if (!statePayload.success || !unlockedPayload.success)
    return resultErrorCreate(op, "The unlock event payload is invalid.", "passwords.event-invalid")
  const stateEvent = storageEventAppend(
    transaction,
    {
      actorId: null,
      aggregateId: input.userId,
      aggregateType: "user",
      aggregateVersion: unlocked.version,
      commandIndex: 0,
      correlationId: input.correlationId,
      eventType: userEventTypes.stateChanged,
      realmId: input.realmId,
      metadata: { auditSafe: true, source: input.source },
      occurredAt: input.now,
      payload: statePayload.output,
    },
    input.runtime,
  )
  if (!stateEvent.success) return stateEvent
  const lockout = repository.passwordLockoutGet(input.realmId, input.userId)
  if (!lockout.success) return lockout
  const reset = repository.passwordLockoutSet({
    failedAttempts: 0,
    lockedUntil: null,
    realmId: input.realmId,
    updatedAt: input.now,
    userId: input.userId,
    version: (lockout.data?.version ?? 0) + 1,
  })
  if (!reset.success) return reset
  const otpLockouts = otpLockoutRepositoryCreate(transaction)
  const otpLockout = otpLockouts.otpLockoutGet(input.realmId, input.userId)
  if (!otpLockout.success) return otpLockout
  if (otpLockout.data !== null) {
    const otpReset = otpLockouts.otpLockoutSet({
      failedAttempts: 0,
      lockedUntil: null,
      realmId: input.realmId,
      updatedAt: input.now,
      userId: input.userId,
      version: otpLockout.data.version + 1,
    })
    if (!otpReset.success) return otpReset
  }
  const eventVersion = repository.passwordEventVersionGet(input.realmId, input.userId)
  if (!eventVersion.success) return eventVersion
  const unlockedEvent = eventSecurityEventAppend(
    transaction,
    {
      actorId: null,
      aggregateId: input.userId,
      aggregateType: "password",
      aggregateVersion: eventVersion.data + 1,
      commandIndex: 0,
      correlationId: input.correlationId,
      eventType: passwordEventTypes.unlocked,
      realmId: input.realmId,
      metadata: { auditSafe: true, source: input.source },
      occurredAt: input.now,
      payload: unlockedPayload.output,
      userSubjectId: input.userId,
    },
    input.runtime,
  )
  if (!unlockedEvent.success) return unlockedEvent
  return resultCreate(undefined)
}
