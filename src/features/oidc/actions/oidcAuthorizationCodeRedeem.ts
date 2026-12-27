import { and, eq } from "drizzle-orm"
import * as v from "valibot"
import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { uuidv7Create } from "../../../platform/ids/uuidv7Create.js"
import { runtimeCreate } from "../../../platform/runtime/runtimeCreate.js"
import type { Secret } from "../../../platform/secrets/Secret.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { storageEventAppend } from "../../../platform/storage/storageEventAppend.js"
import { storageTransactionRun } from "../../../platform/storage/storageTransactionRun.js"
import { sessionTable } from "../../sessions/persistence/sessionTable.js"
import { sessionImpersonatorAccessRetained } from "../../sessions/server/sessionImpersonatorAccessRetained.js"
import { sessionUserAccessRetained } from "../../sessions/server/sessionUserAccessRetained.js"
import { userTable } from "../../users/persistence/userTable.js"
import { oidcClientSecretMatches } from "../domain/oidcClientSecretMatches.js"
import { oidcHashCreate } from "../domain/oidcHashCreate.js"
import { oidcPkceVerify } from "../domain/oidcPkceVerify.js"
import { oidcRedirectUriMatches } from "../domain/oidcRedirectUriMatches.js"
import { oidcValueDecrypt } from "../domain/oidcValueEncrypt.js"
import { oidcErrorCreate as resultErrorCreate } from "../errors/oidcErrorCreate.js"
import { oidcAuthorizationCodeConsumedEventPayloadSchema } from "../events/oidcAuthorizationCodeConsumedEventPayloadSchema.js"
import { oidcEventTypes } from "../events/oidcEventTypes.js"
import { oidcRepositoryCreate } from "../persistence/oidcRepositoryCreate.js"
import type { OidcAuthorizationCodeRedeemRequest } from "../public/oidcAuthorizationCodeRedeemRequestSchema.js"
import { oidcAuthorizationCodeRedeemRequestSchema } from "../public/oidcAuthorizationCodeRedeemRequestSchema.js"
import type { OidcAuthorizationCodeRedeemResponse } from "../public/oidcAuthorizationCodeRedeemResponseSchema.js"
import { oidcScopeSchema } from "../public/oidcScopeSchema.js"
import { oidcClientContextValidate } from "../server/oidcClientContextValidate.js"

type OidcAuthorizationCodeRedeemOptions = {
  readonly database: StorageDatabase
  readonly encryptionSecret?: Secret | string
  readonly input: OidcAuthorizationCodeRedeemRequest
  readonly realmId: string
  readonly runtime?: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
  readonly correlationId?: string
}

export function oidcAuthorizationCodeRedeem(
  options: OidcAuthorizationCodeRedeemOptions,
): Result<OidcAuthorizationCodeRedeemResponse> {
  const op = "oidcAuthorizationCodeRedeem"
  const parsed = v.safeParse(oidcAuthorizationCodeRedeemRequestSchema, options.input)
  if (!parsed.success) return resultErrorCreate(op, "The authorization code request is invalid.")
  const runtime = options.runtime ?? options.database.runtime
  const now = runtime.now()
  if (!Number.isSafeInteger(now) || now < 0)
    return resultErrorCreate(op, "The authorization code timestamp is invalid.", undefined, "oidc.invalid-timestamp")
  const tokenHash = oidcHashCreate(parsed.output.code)
  const correlationId = options.correlationId ?? uuidv7Create(runtime)

  return storageTransactionRun(options.database, (transaction) => {
    const repository = oidcRepositoryCreate(transaction)
    const client = repository.clientGet(options.realmId, parsed.output.client_id)
    if (!client.success) return client
    if (client.data === null || client.data.status !== "active")
      return resultErrorCreate(op, "The authorization code is invalid.")
    if (client.data.clientType === "confidential") {
      if (
        parsed.output.client_secret === undefined ||
        client.data.secretHash === null ||
        !oidcClientSecretMatches(parsed.output.client_secret, client.data.secretHash)
      )
        return resultErrorCreate(op, "The authorization code is invalid.")
    } else if (parsed.output.client_secret !== undefined) {
      return resultErrorCreate(op, "The authorization code is invalid.")
    }

    const redirectUris = oidcStringArrayParse(client.data.redirectUris)
    if (!redirectUris.success) return resultErrorCreate(op, "The authorization code is invalid.")
    if (!oidcRedirectUriMatches(parsed.output.redirect_uri, redirectUris.data).success)
      return resultErrorCreate(op, "The authorization code is invalid.")

    const code = repository.authorizationCodeGetByTokenHash(options.realmId, tokenHash)
    if (!code.success) return code
    if (
      code.data === null ||
      code.data.realmId !== options.realmId ||
      code.data.clientId !== parsed.output.client_id ||
      code.data.redirectUri !== parsed.output.redirect_uri ||
      code.data.usedAt !== null ||
      code.data.expiresAt <= now
    )
      return resultErrorCreate(op, "The authorization code is invalid.")

    const session = transaction
      .select({
        expiresAt: sessionTable.expiresAt,
        impersonationOrganizationId: sessionTable.impersonationOrganizationId,
        impersonatorId: sessionTable.impersonatorId,
        organizationId: sessionTable.organizationId,
        revokedAt: sessionTable.revokedAt,
      })
      .from(sessionTable)
      .where(
        and(
          eq(sessionTable.realmId, options.realmId),
          eq(sessionTable.id, code.data.sessionId),
          eq(sessionTable.userId, code.data.userId),
        ),
      )
      .get()
    if (session === undefined || session.revokedAt !== null || session.expiresAt <= now)
      return resultErrorCreate(op, "The authorization code is invalid.")
    const user = transaction
      .select({ deletedAt: userTable.deletedAt, id: userTable.id, state: userTable.state })
      .from(userTable)
      .where(and(eq(userTable.realmId, options.realmId), eq(userTable.id, code.data.userId)))
      .get()
    const retained = sessionUserAccessRetained(transaction, { realmId: options.realmId, user })
    const impersonator = sessionImpersonatorAccessRetained(transaction, {
      impersonatorId: session.impersonatorId,
      realmId: options.realmId,
    })
    if (!retained.success || !retained.data || !impersonator.success || !impersonator.data)
      return resultErrorCreate(op, "The authorization code is invalid.")
    const clientContext = oidcClientContextValidate({
      applicationId: client.data.applicationId,
      executor: transaction,
      organizationId: session.impersonationOrganizationId ?? session.organizationId,
      projectId: client.data.projectId,
      realmId: options.realmId,
    })
    if (!clientContext.success) return resultErrorCreate(op, "The authorization code is invalid.")

    const pkce = oidcPkceVerify(parsed.output.code_verifier, code.data.codeChallenge, code.data.codeChallengeMethod)
    if (!pkce.success) return resultErrorCreate(op, "The authorization code is invalid.")

    const scope = oidcScopeParse(code.data.scope)
    if (!scope.success) return resultErrorCreate(op, "The authorization code is invalid.")
    const nonce =
      code.data.nonceEncrypted === null
        ? resultCreate<string | null>(null)
        : oidcValueDecrypt(code.data.nonceEncrypted, options.realmId, options.encryptionSecret)
    if (!nonce.success) return resultErrorCreate(op, "The authorization code is invalid.")

    const consumed = repository.authorizationCodeConsume(
      options.realmId,
      parsed.output.client_id,
      code.data.id,
      tokenHash,
      now,
      now,
    )
    if (!consumed.success) return consumed
    if (consumed.data === null) return resultErrorCreate(op, "The authorization code is invalid.")

    const payload = v.safeParse(oidcAuthorizationCodeConsumedEventPayloadSchema, {
      authorizationCodeId: consumed.data.id,
      clientId: consumed.data.clientId,
      nonceProvided: consumed.data.nonceEncrypted !== null,
      redirectUri: consumed.data.redirectUri,
      scope: scope.data,
      sessionId: consumed.data.sessionId,
      userId: consumed.data.userId,
    })
    if (!payload.success) return resultErrorCreate(op, "The authorization code event payload is invalid.")
    const event = storageEventAppend(
      transaction,
      {
        actorId: consumed.data.userId,
        aggregateId: consumed.data.id,
        aggregateType: "oidc_authorization_code",
        aggregateVersion: 2,
        commandIndex: 0,
        correlationId,
        eventType: oidcEventTypes.authorizationCodeConsumed,
        realmId: options.realmId,
        metadata: { auditSafe: true, source: "oidc" },
        occurredAt: now,
        payload: payload.output,
      },
      runtime,
    )
    if (!event.success) return event
    return resultCreate({
      client_id: consumed.data.clientId,
      realm_id: consumed.data.realmId,
      nonce: nonce.data,
      redirect_uri: consumed.data.redirectUri,
      scope: scope.data,
      session_id: consumed.data.sessionId,
      user_id: consumed.data.userId,
    })
  })
}

function oidcScopeParse(value: string): Result<string[]> {
  try {
    const parsed = v.safeParse(v.pipe(v.array(oidcScopeSchema), v.minLength(1)), JSON.parse(value))
    if (!parsed.success) return resultErrorCreate("oidcScopeParse", "The authorization scope is invalid.")
    return resultCreate(parsed.output)
  } catch (_error) {
    return resultErrorCreate("oidcScopeParse", "The authorization scope is invalid.")
  }
}

function oidcStringArrayParse(value: string): Result<string[]> {
  try {
    const parsed = v.safeParse(v.array(v.pipe(v.string(), v.minLength(1), v.maxLength(2048))), JSON.parse(value))
    if (!parsed.success) return resultErrorCreate("oidcStringArrayParse", "The OIDC client configuration is invalid.")
    return resultCreate(parsed.output)
  } catch (_error) {
    return resultErrorCreate("oidcStringArrayParse", "The OIDC client configuration is invalid.")
  }
}
