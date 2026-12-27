import { and, eq } from "drizzle-orm"
import * as v from "valibot"
import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate as resultErrorCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { uuidv7Create } from "../../../platform/ids/uuidv7Create.js"
import { otpLockoutRepositoryCreate } from "../../../platform/lockout/otpLockoutRepositoryCreate.js"
import type { runtimeCreate } from "../../../platform/runtime/runtimeCreate.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { storageEventAppend } from "../../../platform/storage/storageEventAppend.js"
import { storageTransactionRun } from "../../../platform/storage/storageTransactionRun.js"
import { eventSecurityEventAppend } from "../../events/server/eventSecurityEventAppend.js"
import type { RealmSystemContext } from "../../realms/domain/realmSystemContext.js"
import type { RealmTenantContext } from "../../realms/domain/realmTenantContext.js"
import { userEventTypes } from "../../users/events/userEventTypes.js"
import { userStateChangedEventPayloadSchema } from "../../users/events/userStateChangedEventPayloadSchema.js"
import { userTable } from "../../users/persistence/userTable.js"
import { passwordLoginRegistrationVerified } from "../domain/passwordLoginRegistrationVerified.js"
import { passwordPolicyResolve } from "../domain/passwordPolicyResolve.js"
import { passwordEventTypes } from "../events/passwordEventTypes.js"
import { passwordLockoutEventPayloadSchema } from "../events/passwordLockoutEventPayloadSchema.js"
import { passwordLoginEventPayloadSchema } from "../events/passwordLoginEventPayloadSchema.js"
import { passwordUnlockedEventPayloadSchema } from "../events/passwordUnlockedEventPayloadSchema.js"
import { passwordRepositoryCreate } from "../persistence/passwordRepositoryCreate.js"
import { passwordLockoutExpired } from "../server/passwordLockoutExpired.js"

type PasswordLoginFailureRecordOptions = {
  readonly context: RealmSystemContext | RealmTenantContext
  readonly database: StorageDatabase
  readonly realmId: string
  readonly runtime?: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
  readonly correlationId?: string
}

/** Records one failed password verification: increments attempts and locks the user at the policy maximum. */
export function passwordLoginFailureRecord(
  options: PasswordLoginFailureRecordOptions,
  userId: string,
  reason: "invalid_credentials" | "locked" | "not_verified" | "inactive",
  organizationId?: string,
): Result<never> {
  const runtime = options.runtime ?? options.database.runtime
  const now = runtime.now()
  if (!Number.isSafeInteger(now) || now < 0)
    return resultErrorCreate("passwordLogin", "The credentials are invalid.", "passwords.invalid-timestamp")
  const correlationId = options.correlationId ?? uuidv7Create(runtime)
  const resolved = passwordPolicyResolve({
    executor: options.database.db,
    ...(organizationId === undefined ? {} : { organizationId }),
    realmId: options.realmId,
  })
  if (!resolved.success)
    return resultErrorCreate("passwordLogin", "The credentials are invalid.", "passwords.unauthorized")
  const policy = resolved.data
  const recorded = storageTransactionRun(options.database, (transaction) => {
    const repository = passwordRepositoryCreate(transaction)
    const current = repository.passwordUserGet(options.realmId, userId)
    if (!current.success || current.data === null)
      return resultErrorCreate("passwordLogin", "The credentials are invalid.", "passwords.unauthorized")
    const currentLockout = repository.passwordLockoutGet(options.realmId, userId)
    if (!currentLockout.success)
      return resultErrorCreate("passwordLogin", "The credentials are invalid.", "passwords.unauthorized")
    if (
      currentLockout.data?.lockedUntil !== null &&
      currentLockout.data?.lockedUntil !== undefined &&
      currentLockout.data.lockedUntil > now
    )
      return resultErrorCreate("passwordLogin", "The credentials are invalid.", "passwords.unauthorized")
    const otpLockout = otpLockoutRepositoryCreate(transaction).otpLockoutGet(options.realmId, userId)
    if (!otpLockout.success)
      return resultErrorCreate("passwordLogin", "The credentials are invalid.", "passwords.unauthorized")
    if (
      otpLockout.data?.lockedUntil !== null &&
      otpLockout.data?.lockedUntil !== undefined &&
      otpLockout.data.lockedUntil > now
    )
      return resultErrorCreate("passwordLogin", "The credentials are invalid.", "passwords.unauthorized")
    if (current.data.state !== "active" && current.data.state !== "locked")
      return resultErrorCreate("passwordLogin", "The credentials are invalid.", "passwords.unauthorized")
    if (!passwordLoginRegistrationVerified(current.data))
      return resultErrorCreate("passwordLogin", "The credentials are invalid.", "passwords.unauthorized")
    let userVersion = current.data.version
    let userUnlocked = false
    if (current.data.state === "locked") {
      const expired = passwordLockoutExpired(transaction, { now, realmId: options.realmId, userId })
      if (!expired.success || !expired.data)
        return resultErrorCreate("passwordLogin", "The credentials are invalid.", "passwords.unauthorized")
      const unlocked = transaction
        .update(userTable)
        .set({ state: "active", updatedAt: now, version: current.data.version + 1 })
        .where(and(eq(userTable.id, current.data.id), eq(userTable.realmId, options.realmId)))
        .returning()
        .get()
      if (unlocked === undefined)
        return resultErrorCreate("passwordLogin", "The credentials are invalid.", "passwords.unauthorized")
      userVersion = unlocked.version
      const unlockedPayload = v.safeParse(userStateChangedEventPayloadSchema, { from: "locked", to: "active" })
      if (!unlockedPayload.success)
        return resultErrorCreate("passwordLogin", "The unlock event payload is invalid.", "passwords.event-invalid")
      const unlockedEvent = storageEventAppend(
        transaction,
        {
          actorId: options.context.actorId,
          aggregateId: current.data.id,
          aggregateType: "user",
          aggregateVersion: userVersion,
          commandIndex: 0,
          correlationId,
          eventType: userEventTypes.stateChanged,
          realmId: options.realmId,
          metadata: { auditSafe: true, source: "passwords" },
          occurredAt: now,
          payload: unlockedPayload.output,
        },
        runtime,
      )
      if (!unlockedEvent.success) return unlockedEvent
      userUnlocked = true
    }
    const attempts = (currentLockout.data?.failedAttempts ?? 0) + 1
    const locked = attempts >= policy.maximumAttempts
    const lockoutVersion = (currentLockout.data?.version ?? 0) + 1
    const lockout = repository.passwordLockoutSet({
      failedAttempts: attempts,
      realmId: options.realmId,
      lockedUntil: locked ? now + policy.lockoutDurationMs : null,
      updatedAt: now,
      userId,
      version: lockoutVersion,
    })
    if (!lockout.success) return lockout
    const eventVersion = repository.passwordEventVersionGet(options.realmId, userId)
    if (!eventVersion.success)
      return resultErrorCreate("passwordLogin", "The credentials are invalid.", "passwords.unauthorized")
    if (userUnlocked) {
      const unlockedPayload = v.safeParse(passwordUnlockedEventPayloadSchema, { unlockedAt: now })
      if (!unlockedPayload.success)
        return resultErrorCreate("passwordLogin", "The unlock event payload is invalid.", "passwords.event-invalid")
      const unlockedEvent = eventSecurityEventAppend(
        transaction,
        {
          actorId: options.context.actorId,
          aggregateId: userId,
          aggregateType: "password",
          aggregateVersion: eventVersion.data + 1,
          commandIndex: 0,
          correlationId,
          eventType: passwordEventTypes.unlocked,
          realmId: options.realmId,
          metadata: { auditSafe: true, source: "passwords" },
          occurredAt: now,
          payload: unlockedPayload.output,
          userSubjectId: userId,
        },
        runtime,
      )
      if (!unlockedEvent.success) return unlockedEvent
    }
    if (locked) {
      const updated = transaction
        .update(userTable)
        .set({ state: "locked", updatedAt: now, version: userVersion + 1 })
        .where(and(eq(userTable.id, userId), eq(userTable.realmId, options.realmId)))
        .returning()
        .get()
      if (updated === undefined)
        return resultErrorCreate("passwordLogin", "The credentials are invalid.", "passwords.unauthorized")
      const statePayload = v.safeParse(userStateChangedEventPayloadSchema, { from: "active", to: "locked" })
      if (!statePayload.success)
        return resultErrorCreate("passwordLogin", "The lock event payload is invalid.", "passwords.event-invalid")
      const stateEvent = storageEventAppend(
        transaction,
        {
          actorId: options.context.actorId,
          aggregateId: userId,
          aggregateType: "user",
          aggregateVersion: updated.version,
          commandIndex: 1,
          correlationId,
          eventType: userEventTypes.stateChanged,
          realmId: options.realmId,
          metadata: { auditSafe: true, source: "passwords" },
          occurredAt: now,
          payload: statePayload.output,
        },
        runtime,
      )
      if (!stateEvent.success) return stateEvent
    }
    const payload = v.safeParse(passwordLoginEventPayloadSchema, { reason })
    const lockoutPayload = v.safeParse(passwordLockoutEventPayloadSchema, {
      attempts,
      lockedUntil: now + policy.lockoutDurationMs,
    })
    if (!payload.success || !lockoutPayload.success)
      return resultErrorCreate("passwordLogin", "The login event payload is invalid.", "passwords.event-invalid")
    const event = eventSecurityEventAppend(
      transaction,
      {
        actorId: options.context.actorId,
        aggregateId: userId,
        aggregateType: "password",
        aggregateVersion: eventVersion.data + (userUnlocked ? 2 : 1),
        commandIndex: userUnlocked ? 1 : 0,
        correlationId,
        eventType: locked ? passwordEventTypes.locked : passwordEventTypes.loginFailed,
        realmId: options.realmId,
        metadata: { auditSafe: true, source: "passwords" },
        occurredAt: now,
        payload: locked ? lockoutPayload.output : payload.output,
        userSubjectId: userId,
      },
      runtime,
    )
    if (!event.success) return event
    return resultCreate(undefined)
  })
  if (!recorded.success) return recorded
  return resultErrorCreate("passwordLogin", "The credentials are invalid.", "passwords.unauthorized")
}
