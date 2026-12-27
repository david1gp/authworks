import { and, desc, eq } from "drizzle-orm"
import * as v from "valibot"
import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate as resultErrorCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { storageEventTable } from "../../../platform/storage/storageEventTable.js"
import type { StorageExecutor } from "../../../platform/storage/storageSchema.js"
import { userEventTypes } from "../../users/events/userEventTypes.js"
import { userStateChangedEventPayloadSchema } from "../../users/events/userStateChangedEventPayloadSchema.js"

const lockEventMetadataSchema = v.object({ source: v.picklist(["passwords", "email_otp", "whatsapp_otp"]) })

/**
 * Whether the lock of a user in state `locked` came from failed sign-in attempts, running or expired.
 * An administrator can lock while old lockout rows remain, so the latest state event itself must prove
 * the automatic cause. Anything unclear counts as not automatic.
 */
export function passwordLockoutAutomatic(
  executor: StorageExecutor,
  input: { readonly realmId: string; readonly userId: string },
): Result<boolean> {
  const op = "passwordLockoutAutomatic"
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
