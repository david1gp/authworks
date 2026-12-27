import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { runtimeCreate } from "../../../platform/runtime/runtimeCreate.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import type { StorageTransaction } from "../../../platform/storage/storageSchema.js"
import { mfaUserChallengesInvalidate } from "../../mfa/server/mfaUserChallengesInvalidate.js"
import { oidcUserAccessRevoke } from "../../oidc/server/oidcUserAccessRevoke.js"
import { sessionUserRevokeAll } from "../../sessions/server/sessionUserRevokeAll.js"

type UserAccessRevokeOptions = {
  readonly actorId: string
  readonly correlationId: string
  readonly database: StorageDatabase
  readonly now: number
  readonly realmId: string
  readonly runtime: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
  readonly transaction: StorageTransaction
  readonly userId: string
}

/**
 * Ends everything that was signed in or half signed in as this user, so that it stays dead after a
 * reactivation. For blocks decided by an administrator and for deletion, never for automatic lockouts.
 */
export function userAccessRevoke(options: UserAccessRevokeOptions): Result<void> {
  const sessions = sessionUserRevokeAll(options)
  if (!sessions.success) return sessions
  const tokens = oidcUserAccessRevoke({ ...options, sessionIds: sessions.data.impersonationSessionIds })
  if (!tokens.success) return tokens
  const challenges = mfaUserChallengesInvalidate(options.transaction, options)
  if (!challenges.success) return challenges
  return resultCreate(undefined)
}
