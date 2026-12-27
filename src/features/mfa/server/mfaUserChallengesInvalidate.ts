import { and, eq, isNull, sql } from "drizzle-orm"
import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate as resultErrorCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import type { StorageExecutor } from "../../../platform/storage/storageSchema.js"
import { mfaChallengeTable } from "../persistence/mfaChallengeTable.js"

/** Consumes every unfinished MFA challenge of the user, whatever its purpose and factor. */
export function mfaUserChallengesInvalidate(
  executor: StorageExecutor,
  input: { readonly now: number; readonly realmId: string; readonly userId: string },
): Result<void> {
  try {
    executor
      .update(mfaChallengeTable)
      .set({ consumedAt: input.now, version: sql`${mfaChallengeTable.version} + 1` })
      .where(
        and(
          eq(mfaChallengeTable.realmId, input.realmId),
          eq(mfaChallengeTable.userId, input.userId),
          isNull(mfaChallengeTable.consumedAt),
        ),
      )
      .run()
    return resultCreate(undefined)
  } catch (_error) {
    return resultErrorCreate(
      "mfaUserChallengesInvalidate",
      "The MFA challenges could not be invalidated.",
      "mfa.write-failed",
    )
  }
}
