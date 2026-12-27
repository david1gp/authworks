import { and, eq, inArray, isNull, or } from "drizzle-orm"
import * as v from "valibot"
import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate as resultErrorCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { runtimeCreate } from "../../../platform/runtime/runtimeCreate.js"
import type { StorageTransaction } from "../../../platform/storage/storageSchema.js"
import { eventSecurityEventAppend } from "../../events/server/eventSecurityEventAppend.js"
import { oidcRefreshTokenFamilyRevokeExecute } from "../actions/oidcRefreshTokenFamilyRevokeExecute.js"
import { oidcAccessTokenRevokedEventPayloadSchema } from "../events/oidcAccessTokenRevokedEventPayloadSchema.js"
import { oidcEventTypes } from "../events/oidcEventTypes.js"
import { oidcAccessTokenTable } from "../persistence/oidcAccessTokenTable.js"
import { oidcAuthorizationCodeTable } from "../persistence/oidcAuthorizationCodeTable.js"
import { oidcRefreshTokenTable } from "../persistence/oidcRefreshTokenTable.js"

type OidcUserAccessRevokeOptions = {
  readonly actorId: string
  readonly correlationId: string
  readonly now: number
  readonly realmId: string
  readonly runtime: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
  /** Sessions of other users whose codes and tokens must go too, such as impersonations by this user. */
  readonly sessionIds: readonly string[]
  readonly transaction: StorageTransaction
  readonly userId: string
}

/** Uses up the unused authorization codes and revokes every access and refresh token family of the user. */
export function oidcUserAccessRevoke(options: OidcUserAccessRevokeOptions): Result<void> {
  const op = "oidcUserAccessRevoke"
  const { transaction, realmId, userId } = options
  const sessionIds = [...options.sessionIds]
  try {
    transaction
      .update(oidcAuthorizationCodeTable)
      .set({ usedAt: options.now })
      .where(
        and(
          eq(oidcAuthorizationCodeTable.realmId, realmId),
          or(eq(oidcAuthorizationCodeTable.userId, userId), inArray(oidcAuthorizationCodeTable.sessionId, sessionIds)),
          isNull(oidcAuthorizationCodeTable.usedAt),
        ),
      )
      .run()

    const refreshTokens = transaction
      .select()
      .from(oidcRefreshTokenTable)
      .where(
        and(
          eq(oidcRefreshTokenTable.realmId, realmId),
          or(eq(oidcRefreshTokenTable.userId, userId), inArray(oidcRefreshTokenTable.sessionId, sessionIds)),
          isNull(oidcRefreshTokenTable.revokedAt),
        ),
      )
      .all()
    const families = new Map(refreshTokens.map((token) => [`${token.userId}:${token.familyId}`, token]))
    for (const family of families.values()) {
      const revoked = oidcRefreshTokenFamilyRevokeExecute({
        correlationId: options.correlationId,
        family,
        now: options.now,
        runtime: options.runtime,
        transaction,
      })
      if (!revoked.success) return revoked
    }

    // Access tokens without a refresh token family, or whose family was already revoked.
    const accessTokens = transaction
      .update(oidcAccessTokenTable)
      .set({ revokedAt: options.now })
      .where(
        and(
          eq(oidcAccessTokenTable.realmId, realmId),
          or(eq(oidcAccessTokenTable.userId, userId), inArray(oidcAccessTokenTable.sessionId, sessionIds)),
          isNull(oidcAccessTokenTable.revokedAt),
        ),
      )
      .returning()
      .all()
    for (const [commandIndex, token] of accessTokens.entries()) {
      const payload = v.safeParse(oidcAccessTokenRevokedEventPayloadSchema, {
        clientId: token.clientId,
        sessionId: token.sessionId,
        userId: token.userId,
      })
      if (!payload.success)
        return resultErrorCreate(op, "The access-token revocation event payload is invalid.", "oidc.event-invalid")
      const event = eventSecurityEventAppend(
        transaction,
        {
          actorId: options.actorId,
          aggregateId: token.id,
          aggregateType: "oidc_access_token",
          aggregateVersion: 2,
          commandIndex,
          correlationId: options.correlationId,
          eventType: oidcEventTypes.accessTokenRevoked,
          realmId,
          metadata: { auditSafe: true, source: "oidc" },
          occurredAt: options.now,
          payload: payload.output,
          userSubjectId: token.userId,
        },
        options.runtime,
      )
      if (!event.success) return event
    }
    return resultCreate(undefined)
  } catch (_error) {
    return resultErrorCreate(op, "The OIDC access of the user could not be revoked.", "oidc.write-failed")
  }
}
