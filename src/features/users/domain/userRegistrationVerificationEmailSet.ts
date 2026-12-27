import * as v from "valibot"
import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate as resultErrorCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import type { runtimeCreate } from "../../../platform/runtime/runtimeCreate.js"
import { storageEventAppend } from "../../../platform/storage/storageEventAppend.js"
import type { StorageTransaction } from "../../../platform/storage/storageSchema.js"
import { userEventTypes } from "../events/userEventTypes.js"
import { userRegistrationVerificationChangedEventPayloadSchema } from "../events/userRegistrationVerificationChangedEventPayloadSchema.js"
import { type UserRecord, userRepositoryCreate } from "../persistence/userRepositoryCreate.js"

type UserRegistrationVerificationEmailSetOptions = {
  readonly actorId: string
  readonly commandIndex: number
  readonly correlationId: string
  readonly database: StorageTransaction
  readonly now: number
  readonly realmId: string
  readonly runtime: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
  readonly userId: string
}

/**
 * Records email registration verification for a user whose primary email was proven after registration.
 * Returns null and changes nothing if the email is unverified or either registration field is set.
 */
export function userRegistrationVerificationEmailSet(
  options: UserRegistrationVerificationEmailSetOptions,
): Result<UserRecord | null> {
  const op = "userRegistrationVerificationEmailSet"
  const repository = userRepositoryCreate(options.database)
  const user = repository.userGet(options.realmId, options.userId)
  if (!user.success) return user
  if (
    user.data === null ||
    user.data.emailVerifiedAt === null ||
    user.data.registrationVerifiedAt !== null ||
    user.data.registrationVerificationMethod !== null
  )
    return resultCreate(null)
  const updated = repository.userUpdate(options.realmId, options.userId, {
    registrationVerifiedAt: user.data.emailVerifiedAt,
    registrationVerificationMethod: "email",
    updatedAt: options.now,
    version: user.data.version + 1,
  })
  if (!updated.success) return updated
  if (updated.data === null) return resultErrorCreate(op, "The user was not found.", "users.not-found")
  const payload = v.safeParse(userRegistrationVerificationChangedEventPayloadSchema, {
    registrationVerificationMethod: "email",
    state: "verified",
  })
  if (!payload.success)
    return resultErrorCreate(op, "The registration verification event payload is invalid.", "users.event-invalid")
  const event = storageEventAppend(
    options.database,
    {
      actorId: options.actorId,
      aggregateId: options.userId,
      aggregateType: "user",
      aggregateVersion: updated.data.version,
      commandIndex: options.commandIndex,
      correlationId: options.correlationId,
      eventType: userEventTypes.registrationVerificationChanged,
      realmId: options.realmId,
      metadata: { auditSafe: true, source: "users" },
      occurredAt: options.now,
      payload: payload.output,
    },
    options.runtime,
  )
  if (!event.success) return event
  return resultCreate(updated.data)
}
