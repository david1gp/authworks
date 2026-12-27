import { and, desc, eq } from "drizzle-orm"
import * as v from "valibot"
import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate as resultErrorCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { otpLockoutRepositoryCreate } from "../../../platform/lockout/otpLockoutRepositoryCreate.js"
import { storageEventTable } from "../../../platform/storage/storageEventTable.js"
import type { StorageExecutor } from "../../../platform/storage/storageSchema.js"
import { userEventTypes } from "../../users/events/userEventTypes.js"
import { userStateChangedEventPayloadSchema } from "../../users/events/userStateChangedEventPayloadSchema.js"
import { passwordRepositoryCreate } from "../persistence/passwordRepositoryCreate.js"

const lockEventMetadataSchema = v.object({ source: v.picklist(["passwords", "email_otp", "whatsapp_otp"]) })

/**
 * The one rule for every sign-in method: whether a user in state `locked` was locked automatically
 * by failed sign-in attempts and no such lockout is still running. An administrator can lock while
 * old expired lockout rows remain, so the lock event itself must prove the automatic cause.
 * Anything unclear counts as still locked.
 */
export function passwordLockoutExpired(
  executor: StorageExecutor,
  input: { readonly now: number; readonly realmId: string; readonly userId: string },
): Result<boolean> {
  const op = "passwordLockoutExpired"
  const lockout = passwordRepositoryCreate(executor).passwordLockoutGet(input.realmId, input.userId)
  if (!lockout.success) return lockout
  const lockedUntil = lockout.data?.lockedUntil
  if (lockedUntil !== null && lockedUntil !== undefined && lockedUntil > input.now) return resultCreate(false)
  const otpLockout = otpLockoutRepositoryCreate(executor).otpLockoutGet(input.realmId, input.userId)
  if (!otpLockout.success) return otpLockout
  const otpLockedUntil = otpLockout.data?.lockedUntil
  if (otpLockedUntil !== null && otpLockedUntil !== undefined && otpLockedUntil > input.now) return resultCreate(false)
  try {
    const stateChange = executor
      .select({ metadata: storageEventTable.metadata, payload: storageEventTable.payload })
      .from(storageEventTable)
      .where(
        and(
          eq(storageEventTable.realmId, input.realmId),
          eq(storageEventTable.aggregateType, "user"),
          eq(storageEventTable.aggregateId, input.userId),
          eq(storageEventTable.eventType, userEventTypes.stateChanged),
        ),
      )
      .orderBy(desc(storageEventTable.position))
      .get()
    const payload = v.safeParse(userStateChangedEventPayloadSchema, stateChange?.payload)
    const metadata = v.safeParse(lockEventMetadataSchema, stateChange?.metadata)
    return resultCreate(
      payload.success && payload.output.from === "active" && payload.output.to === "locked" && metadata.success,
    )
  } catch (_error) {
    return resultErrorCreate(op, "The lockout history could not be read.", "passwords.read-failed")
  }
}
