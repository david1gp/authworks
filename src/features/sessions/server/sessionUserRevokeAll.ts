import { and, eq, or } from "drizzle-orm"
import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate as resultErrorCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { runtimeCreate } from "../../../platform/runtime/runtimeCreate.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { sessionRevoke } from "../actions/sessionRevoke.js"
import { sessionTable } from "../persistence/sessionTable.js"

type SessionUserRevokeAllOptions = {
  readonly actorId: string
  readonly database: StorageDatabase
  readonly realmId: string
  readonly runtime: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
  readonly userId: string
}

/**
 * Revokes the user's own sessions and the sessions in which the user impersonates someone else.
 * Call it inside the transaction of the change that takes the access away.
 */
export function sessionUserRevokeAll(
  options: SessionUserRevokeAllOptions,
): Result<{ impersonationSessionIds: string[] }> {
  const op = "sessionUserRevokeAll"
  let sessions: (typeof sessionTable.$inferSelect)[]
  try {
    sessions = options.database.db
      .select()
      .from(sessionTable)
      .where(
        and(
          eq(sessionTable.realmId, options.realmId),
          or(
            and(eq(sessionTable.subjectType, "user"), eq(sessionTable.subjectId, options.userId)),
            eq(sessionTable.impersonatorId, options.userId),
          ),
        ),
      )
      .all()
  } catch (_error) {
    return resultErrorCreate(op, "The sessions could not be read.", "sessions.read-failed")
  }
  for (const session of sessions) {
    if (session.revokedAt !== null) continue
    const revoked = sessionRevoke({
      actorId: options.actorId,
      database: options.database,
      reason: "administrator_requested",
      realmId: options.realmId,
      runtime: options.runtime,
      sessionId: session.id,
      subjectType: "user",
      userId: session.subjectId,
    })
    if (!revoked.success) return revoked
  }
  return resultCreate({
    impersonationSessionIds: sessions
      .filter((session) => session.impersonatorId === options.userId)
      .map((session) => session.id),
  })
}
