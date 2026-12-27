import { and, eq } from "drizzle-orm"
import * as v from "valibot"
import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { uuidv7Create } from "../../../platform/ids/uuidv7Create.js"
import { runtimeCreate } from "../../../platform/runtime/runtimeCreate.js"
import type { Secret } from "../../../platform/secrets/Secret.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { storageEventAppend } from "../../../platform/storage/storageEventAppend.js"
import type { StorageTransaction } from "../../../platform/storage/storageSchema.js"
import { storageTransactionRun } from "../../../platform/storage/storageTransactionRun.js"
import { machineClientCredentialsAuthenticate } from "../../machineUsers/actions/machineClientCredentialsAuthenticate.js"
import { machineClientCredentialsIssue } from "../../machineUsers/actions/machineClientCredentialsIssue.js"
import { projectSubjectProjectRoleResolve } from "../../projects/server/projectSubjectProjectRoleResolve.js"
import { realmGet } from "../../realms/actions/realmGet.js"
import { realmSystemContextCreate } from "../../realms/domain/realmSystemContextCreate.js"
import { type SessionRow, sessionTable } from "../../sessions/persistence/sessionTable.js"
import { sessionImpersonatorAccessRetained } from "../../sessions/server/sessionImpersonatorAccessRetained.js"
import { sessionUserAccessRetained } from "../../sessions/server/sessionUserAccessRetained.js"
import { type UserProfileRow, userProfileTable } from "../../users/persistence/userProfileTable.js"
import { type UserRow, userTable } from "../../users/persistence/userTable.js"
import { oidcAccessTokenRoleClaimsCreate } from "../domain/oidcAccessTokenRoleClaimsCreate.js"
import { oidcClientSecretMatches } from "../domain/oidcClientSecretMatches.js"
import { oidcHashCreate } from "../domain/oidcHashCreate.js"
import { oidcIssuerCreate } from "../domain/oidcIssuerCreate.js"
import { oidcJwtSign } from "../domain/oidcJwtSign.js"
import { oidcPkceVerify } from "../domain/oidcPkceVerify.js"
import { oidcRefreshTokenCreate } from "../domain/oidcRefreshTokenCreate.js"
import { oidcResourceOwnerOrganizationIdResolve } from "../domain/oidcResourceOwnerOrganizationIdResolve.js"
import { oidcResourceOwnerScope } from "../domain/oidcResourceOwnerScope.js"
import { oidcUserInfoClaimsCreate } from "../domain/oidcUserInfoClaimsCreate.js"
import { oidcValueDecrypt } from "../domain/oidcValueEncrypt.js"
import { oidcErrorCreate as resultErrorCreate } from "../errors/oidcErrorCreate.js"
import { oidcAccessTokenIssuedEventPayloadSchema } from "../events/oidcAccessTokenIssuedEventPayloadSchema.js"
import { oidcAuthorizationCodeConsumedEventPayloadSchema } from "../events/oidcAuthorizationCodeConsumedEventPayloadSchema.js"
import { oidcEventTypes } from "../events/oidcEventTypes.js"
import { oidcRefreshTokenIssuedEventPayloadSchema } from "../events/oidcRefreshTokenIssuedEventPayloadSchema.js"
import { oidcRefreshTokenReplayDetectedEventPayloadSchema } from "../events/oidcRefreshTokenReplayDetectedEventPayloadSchema.js"
import { oidcRefreshTokenRotatedEventPayloadSchema } from "../events/oidcRefreshTokenRotatedEventPayloadSchema.js"
import type { OidcClientRow } from "../persistence/oidcClientTable.js"
import { oidcRepositoryCreate } from "../persistence/oidcRepositoryCreate.js"
import { oidcPublicJwkSchema } from "../public/oidcPublicJwkSchema.js"
import { oidcResourceOwnerClaim } from "../public/oidcResourceOwnerClaim.js"
import { oidcScopeSchema } from "../public/oidcScopeSchema.js"
import type { OidcTokenRequest } from "../public/oidcTokenRequestSchema.js"
import { oidcTokenRequestSchema } from "../public/oidcTokenRequestSchema.js"
import type { OidcTokenResponse } from "../public/oidcTokenResponseSchema.js"
import { oidcClientContextValidate } from "../server/oidcClientContextValidate.js"

const oidcAccessTokenLifetimeSecondsDefault = 300
const oidcAccessTokenLifetimeSecondsMax = 86400
const oidcRefreshTokenLifetimeSecondsDefault = 30 * 24 * 60 * 60
const oidcRefreshTokenLifetimeSecondsMax = 31536000

type OidcTokenIssueOptions = {
  readonly database: StorageDatabase
  readonly encryptionSecret?: Secret | string
  readonly input: OidcTokenRequest
  readonly realmId: string
  readonly runtime?: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
  readonly correlationId?: string
  readonly onStage?: (stage: OidcTokenStage) => void
}

type OidcTokenStage =
  | "request_parse"
  | "client_auth"
  | "code_lookup"
  | "code_state"
  | "redirect"
  | "pkce"
  | "session"
  | "user"
  | "membership"
  | "signing_key"
  | "token_schema"
  | "token_persistence"
  | "event_schema"
  | "event_persistence"
  | "unexpected"

type OidcTokenSubject = {
  readonly profile: UserProfileRow | null
  readonly resourceOwnerOrganizationId: string | undefined
  readonly session: SessionRow
  readonly user: UserRow
}

type OidcTokenSigningKey = {
  readonly id: string
  readonly privateKey: string
}

type OidcTokenTransactionResult =
  { readonly kind: "issued"; readonly response: OidcTokenResponse } | { readonly kind: "replay" }

export function oidcTokenIssue(options: OidcTokenIssueOptions): Result<OidcTokenResponse> {
  const op = "oidcTokenIssue"
  const parsed = v.safeParse(oidcTokenRequestSchema, options.input)
  if (!parsed.success) {
    oidcTokenStageReport(options, "token_schema")
    return resultErrorCreate("oidcTokenInvalidRequest", "The token request is invalid.")
  }
  if (options.realmId.length === 0) {
    oidcTokenStageReport(options, "unexpected")
    return resultErrorCreate("oidcTokenInvalidRequest", "The token request is invalid.")
  }

  const runtime = options.runtime ?? options.database.runtime
  const now = runtime.now()
  if (!Number.isSafeInteger(now) || now < 0) {
    oidcTokenStageReport(options, "unexpected")
    return resultErrorCreate(
      "oidcTokenInvalidRequest",
      "The token timestamp is invalid.",
      undefined,
      "oidc.invalid-timestamp",
    )
  }
  const realm = realmGet({
    context: realmSystemContextCreate(),
    database: options.database,
    realmId: options.realmId,
  })
  if (!realm.success) {
    oidcTokenStageReport(options, "unexpected")
    return realm
  }
  if (realm.data.realm.status !== "active") {
    oidcTokenStageReport(options, "unexpected")
    return resultErrorCreate(op, "The realm is not active.")
  }
  const issuer = oidcIssuerCreate(realm.data.realm.domain)
  const clientId = parsed.output.client_id
  if (clientId === undefined) {
    oidcTokenStageReport(options, "client_auth")
    return resultErrorCreate("oidcTokenInvalidClient", "Client authentication failed.")
  }
  const correlationId = options.correlationId ?? uuidv7Create(runtime)

  if (parsed.output.grant_type === "client_credentials") {
    if (parsed.output.client_secret === undefined)
      return resultErrorCreate("oidcTokenInvalidClient", "Client authentication failed.")
    const machineAuthentication = machineClientCredentialsAuthenticate({
      database: options.database,
      input: {
        clientId,
        clientSecret: parsed.output.client_secret,
        ...(parsed.output.scope === undefined ? {} : { scope: parsed.output.scope.split(" ") }),
      },
      realmId: options.realmId,
    })
    if (!machineAuthentication.success) {
      if (machineAuthentication.op === "machineClientCredentialsInvalidScope")
        return resultErrorCreate("oidcTokenInvalidScope", "The requested scope is invalid.")
      if (machineAuthentication.op === "machineClientCredentialsInvalidClient")
        return resultErrorCreate("oidcTokenInvalidClient", "Client authentication failed.")
      return machineAuthentication
    }
    const expiresAt = now + 5 * 60 * 1_000
    let accessToken: string | undefined
    const signingKey = oidcTokenSigningKeyGet(
      oidcRepositoryCreate(options.database.db).signingKeyList(options.realmId),
      options.encryptionSecret,
      options.onStage,
    )
    if (signingKey.success) {
      const signed = oidcJwtSign(
        { alg: "RS256", kid: signingKey.data.id, typ: "at+jwt" },
        {
          aud: clientId,
          client_id: clientId,
          exp: Math.floor(expiresAt / 1_000),
          iat: Math.floor(now / 1_000),
          iss: issuer,
          jti: uuidv7Create(runtime),
          scope: machineAuthentication.data.scopes.join(" "),
          sub: machineAuthentication.data.machineUserId,
        },
        signingKey.data.privateKey,
      )
      if (!signed.success) return oidcTokenStageResult(signed, options, "signing_key")
      accessToken = signed.data
    }
    const issued = machineClientCredentialsIssue({
      ...(accessToken === undefined ? {} : { accessToken }),
      database: options.database,
      input: {
        clientId,
        clientSecret: parsed.output.client_secret,
        ...(parsed.output.scope === undefined ? {} : { scope: parsed.output.scope.split(" ") }),
      },
      realmId: options.realmId,
      runtime,
    })
    if (!issued.success) {
      if (issued.op === "machineClientCredentialsInvalidClient")
        return resultErrorCreate("oidcTokenInvalidClient", "Client authentication failed.")
      if (issued.op === "machineClientCredentialsInvalidScope")
        return resultErrorCreate("oidcTokenInvalidScope", "The requested scope is invalid.")
      return issued
    }
    return resultCreate({
      access_token: issued.data.accessToken,
      expires_in: issued.data.expiresIn,
      scope: issued.data.scope,
      token_type: "Bearer",
    } as OidcTokenResponse)
  }

  const completed = storageTransactionRun(options.database, (transaction) => {
    const repository = oidcRepositoryCreate(transaction)
    const client = oidcTokenClientAuthenticate(repository.clientGet(options.realmId, clientId), parsed.output)
    if (!client.success) {
      oidcTokenStageReport(options, "client_auth")
      return client
    }
    const grant = oidcTokenGrantAuthorize(client.data, parsed.output.grant_type)
    if (!grant.success) {
      oidcTokenStageReport(options, "client_auth")
      return grant
    }
    if (parsed.output.grant_type === "authorization_code")
      return oidcTokenAuthorizationCodeExchange({
        client: client.data,
        correlationId,
        encryptionSecret: options.encryptionSecret,
        input: parsed.output,
        realmId: options.realmId,
        issuer,
        now,
        repository,
        runtime,
        transaction,
        onStage: options.onStage,
      })
    return oidcTokenRefreshExchange({
      client: client.data,
      correlationId,
      encryptionSecret: options.encryptionSecret,
      input: parsed.output,
      realmId: options.realmId,
      issuer,
      now,
      repository,
      runtime,
      transaction,
      onStage: options.onStage,
    })
  })
  if (!completed.success) return completed
  if (completed.data.kind === "replay")
    return resultErrorCreate("oidcTokenInvalidGrant", "The refresh token is invalid.")
  return resultCreate(completed.data.response)
}

function oidcTokenClientAuthenticate(
  clientResult: ReturnType<ReturnType<typeof oidcRepositoryCreate>["clientGet"]>,
  input: OidcTokenRequest,
): Result<OidcClientRow> {
  if (!clientResult.success) return clientResult
  const client = clientResult.data
  if (client === null || client.status !== "active")
    return resultErrorCreate("oidcTokenInvalidClient", "Client authentication failed.")
  if (client.clientType === "confidential") {
    if (input.client_secret === undefined || client.secretHash === null)
      return resultErrorCreate("oidcTokenInvalidClient", "Client authentication failed.")
    if (!oidcClientSecretMatches(input.client_secret, client.secretHash))
      return resultErrorCreate("oidcTokenInvalidClient", "Client authentication failed.")
    return resultCreate(client)
  }
  if (input.client_secret !== undefined)
    return resultErrorCreate("oidcTokenInvalidClient", "Client authentication failed.")
  return resultCreate(client)
}

function oidcTokenGrantAuthorize(client: OidcClientRow, grantType: string): Result<void> {
  let grantTypes: unknown
  try {
    grantTypes = JSON.parse(client.grantTypes)
  } catch (_error) {
    return resultErrorCreate("oidcTokenUnauthorizedClient", "The grant type is not authorized for this client.")
  }
  const allowed =
    Array.isArray(grantTypes) && grantTypes.every((grant): grant is string => typeof grant === "string")
      ? grantTypes
      : ["authorization_code", "refresh_token"]
  if (!allowed.includes(grantType))
    return resultErrorCreate("oidcTokenUnauthorizedClient", "The grant type is not authorized for this client.")
  return resultCreate(undefined)
}

function oidcTokenLifetimeResolve(client: OidcClientRow): {
  readonly accessTokenLifetimeMs: number
  readonly idTokenLifetimeMs: number
  readonly refreshTokenAbsoluteLifetimeMs: number
  readonly refreshTokenIdleLifetimeMs: number | null
} {
  const accessSeconds = client.accessTokenLifetimeSeconds ?? oidcAccessTokenLifetimeSecondsDefault
  const idSeconds = client.idTokenLifetimeSeconds ?? accessSeconds
  const absoluteSeconds = client.refreshTokenAbsoluteLifetimeSeconds ?? oidcRefreshTokenLifetimeSecondsDefault
  const idleSeconds = client.refreshTokenIdleLifetimeSeconds
  return {
    accessTokenLifetimeMs: Math.min(accessSeconds, oidcAccessTokenLifetimeSecondsMax) * 1_000,
    idTokenLifetimeMs: Math.min(idSeconds, oidcAccessTokenLifetimeSecondsMax) * 1_000,
    refreshTokenAbsoluteLifetimeMs: Math.min(absoluteSeconds, oidcRefreshTokenLifetimeSecondsMax) * 1_000,
    refreshTokenIdleLifetimeMs:
      idleSeconds === null ? null : Math.min(idleSeconds, oidcRefreshTokenLifetimeSecondsMax) * 1_000,
  }
}

type OidcTokenExchangeOptions = {
  readonly client: OidcClientRow
  readonly correlationId: string
  readonly encryptionSecret?: Secret | string
  readonly input: OidcTokenRequest
  readonly realmId: string
  readonly issuer: string
  readonly now: number
  readonly repository: ReturnType<typeof oidcRepositoryCreate>
  readonly runtime: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
  readonly transaction: StorageTransaction
  readonly onStage?: (stage: OidcTokenStage) => void
}

function oidcTokenAuthorizationCodeExchange(options: OidcTokenExchangeOptions): Result<OidcTokenTransactionResult> {
  const { input } = options
  if (input.code === undefined || input.code_verifier === undefined || input.redirect_uri === undefined)
    return oidcTokenStageError(options, "code_state")
  const code = options.repository.authorizationCodeGetByTokenHash(options.realmId, oidcHashCreate(input.code))
  if (!code.success) return oidcTokenStageResult(code, options, "code_lookup")
  if (code.data === null) return oidcTokenStageError(options, "code_state")
  if (
    code.data.realmId !== options.realmId ||
    code.data.clientId !== options.client.id ||
    code.data.issuer !== options.issuer ||
    code.data.usedAt !== null ||
    code.data.expiresAt <= options.now
  )
    return oidcTokenStageError(options, "code_state")
  if (code.data.redirectUri !== input.redirect_uri) return oidcTokenStageError(options, "redirect")
  const pkce = oidcPkceVerify(input.code_verifier, code.data.codeChallenge, code.data.codeChallengeMethod)
  if (!pkce.success) return oidcTokenStageError(options, "pkce")
  const scope = oidcTokenStoredScopeParse(code.data.scope)
  if (!scope.success) return oidcTokenStageResult(scope, options, "token_schema")
  const nonce =
    code.data.nonceEncrypted === null
      ? resultCreate<string | null>(null)
      : oidcValueDecrypt(code.data.nonceEncrypted, options.realmId, options.encryptionSecret)
  if (!nonce.success) return oidcTokenStageError(options, "code_state")
  const subject = oidcTokenSubjectGet(
    options.transaction,
    options.realmId,
    code.data.userId,
    code.data.sessionId,
    options.now,
    scope.data,
    options.onStage,
  )
  if (!subject.success) return subject
  const clientContext = oidcClientContextValidate({
    applicationId: options.client.applicationId,
    executor: options.transaction,
    organizationId: subject.data.session.impersonationOrganizationId ?? subject.data.session.organizationId,
    projectId: options.client.projectId,
    realmId: options.realmId,
  })
  if (!clientContext.success) return oidcTokenStageError(options, "code_state")
  const consumed = options.repository.authorizationCodeConsume(
    options.realmId,
    options.client.id,
    code.data.id,
    oidcHashCreate(input.code),
    options.now,
    options.now,
  )
  if (!consumed.success) return oidcTokenStageResult(consumed, options, "token_persistence")
  if (consumed.data === null) return oidcTokenStageError(options, "code_state")

  const consumedPayload = v.safeParse(oidcAuthorizationCodeConsumedEventPayloadSchema, {
    authorizationCodeId: consumed.data.id,
    clientId: consumed.data.clientId,
    nonceProvided: consumed.data.nonceEncrypted !== null,
    redirectUri: consumed.data.redirectUri,
    scope: scope.data,
    sessionId: consumed.data.sessionId,
    userId: consumed.data.userId,
  })
  if (!consumedPayload.success)
    return oidcTokenStageError(options, "event_schema", "The token event payload is invalid.", "oidcTokenIssue")
  const consumedEvent = storageEventAppend(
    options.transaction,
    {
      actorId: consumed.data.userId,
      aggregateId: consumed.data.id,
      aggregateType: "oidc_authorization_code",
      aggregateVersion: 2,
      commandIndex: 0,
      correlationId: options.correlationId,
      eventType: oidcEventTypes.authorizationCodeConsumed,
      realmId: options.realmId,
      metadata: { auditSafe: true, source: "oidc" },
      occurredAt: options.now,
      payload: consumedPayload.output,
    },
    options.runtime,
  )
  if (!consumedEvent.success) return oidcTokenStageResult(consumedEvent, options, "event_persistence")
  return oidcTokenArtifactsIssue({
    ...options,
    nonce: nonce.data,
    nonceEncrypted: consumed.data.nonceEncrypted,
    scope: scope.data,
    subject: subject.data,
  })
}

function oidcTokenRefreshExchange(options: OidcTokenExchangeOptions): Result<OidcTokenTransactionResult> {
  const { input } = options
  if (input.refresh_token === undefined)
    return resultErrorCreate("oidcTokenInvalidGrant", "The refresh token is invalid.")
  const tokenHash = oidcHashCreate(input.refresh_token)
  const refresh = options.repository.refreshTokenGetByTokenHash(options.realmId, tokenHash)
  if (!refresh.success) return refresh
  if (refresh.data === null || refresh.data.realmId !== options.realmId || refresh.data.clientId !== options.client.id)
    return resultErrorCreate("oidcTokenInvalidGrant", "The refresh token is invalid.")
  if (refresh.data.revokedAt !== null) {
    if (refresh.data.replacedByHash === null)
      return resultErrorCreate("oidcTokenInvalidGrant", "The refresh token is invalid.")
    const refreshRevoked = options.repository.refreshTokenFamilyRevoke(
      options.realmId,
      refresh.data.clientId,
      refresh.data.familyId,
      options.now,
    )
    if (!refreshRevoked.success) return refreshRevoked
    const accessRevoked = options.repository.accessTokenFamilyRevoke(
      options.realmId,
      refresh.data.clientId,
      refresh.data.familyId,
      options.now,
    )
    if (!accessRevoked.success) return accessRevoked
    const payload = v.safeParse(oidcRefreshTokenReplayDetectedEventPayloadSchema, {
      clientId: refresh.data.clientId,
      familyId: refresh.data.familyId,
      userId: refresh.data.userId,
    })
    if (!payload.success) return resultErrorCreate("oidcTokenIssue", "The token event payload is invalid.")
    const event = storageEventAppend(
      options.transaction,
      {
        actorId: refresh.data.userId,
        aggregateId: refresh.data.id,
        aggregateType: "oidc_refresh_token",
        aggregateVersion: 3,
        commandIndex: 0,
        correlationId: options.correlationId,
        eventType: oidcEventTypes.refreshTokenReplayDetected,
        realmId: options.realmId,
        metadata: { auditSafe: true, source: "oidc" },
        occurredAt: options.now,
        payload: payload.output,
      },
      options.runtime,
    )
    if (!event.success) return event
    return resultCreate({ kind: "replay" })
  }
  if (refresh.data.expiresAt <= options.now)
    return resultErrorCreate("oidcTokenInvalidGrant", "The refresh token is invalid.")
  const lifetimes = oidcTokenLifetimeResolve(options.client)
  const bounds = options.repository.refreshTokenFamilyBoundsGet(
    options.realmId,
    options.client.id,
    refresh.data.familyId,
  )
  if (!bounds.success) return bounds
  const familyCreatedAt = bounds.data?.createdAt ?? refresh.data.createdAt
  const familyLastActivityAt = bounds.data?.lastActivityAt ?? refresh.data.lastUsedAt ?? refresh.data.createdAt
  if (familyCreatedAt + lifetimes.refreshTokenAbsoluteLifetimeMs <= options.now) {
    const revoked = oidcTokenRefreshFamilyKill(options, refresh.data.clientId, refresh.data.familyId)
    if (!revoked.success) return revoked
    return resultErrorCreate("oidcTokenInvalidGrant", "The refresh token is invalid.")
  }
  if (
    lifetimes.refreshTokenIdleLifetimeMs !== null &&
    familyLastActivityAt + lifetimes.refreshTokenIdleLifetimeMs <= options.now
  ) {
    const revoked = oidcTokenRefreshFamilyKill(options, refresh.data.clientId, refresh.data.familyId)
    if (!revoked.success) return revoked
    return resultErrorCreate("oidcTokenInvalidGrant", "The refresh token is invalid.")
  }
  const scope = oidcTokenRefreshScopeParse(input.scope, refresh.data.scope)
  if (!scope.success) return scope
  const nonce =
    refresh.data.nonceEncrypted === null
      ? resultCreate<string | null>(null)
      : oidcValueDecrypt(refresh.data.nonceEncrypted, options.realmId, options.encryptionSecret)
  if (!nonce.success) return resultErrorCreate("oidcTokenInvalidGrant", "The refresh token is invalid.")
  const subject = oidcTokenSubjectGet(
    options.transaction,
    options.realmId,
    refresh.data.userId,
    refresh.data.sessionId,
    options.now,
    scope.data,
  )
  if (!subject.success) return subject
  const clientContext = oidcClientContextValidate({
    applicationId: options.client.applicationId,
    executor: options.transaction,
    organizationId: subject.data.session.impersonationOrganizationId ?? subject.data.session.organizationId,
    projectId: options.client.projectId,
    realmId: options.realmId,
  })
  if (!clientContext.success) return resultErrorCreate("oidcTokenInvalidGrant", "The refresh token is invalid.")
  const nextRefresh = oidcRefreshTokenCreate(options.runtime)
  if (!nextRefresh.success) return nextRefresh
  const rotated = options.repository.refreshTokenRotate(
    options.realmId,
    options.client.id,
    tokenHash,
    oidcHashCreate(nextRefresh.data),
    options.now,
  )
  if (!rotated.success) return rotated
  if (rotated.data === null) return resultErrorCreate("oidcTokenInvalidGrant", "The refresh token is invalid.")
  const result = oidcTokenArtifactsIssue({
    ...options,
    nonce: nonce.data,
    nonceEncrypted: refresh.data.nonceEncrypted,
    refreshFamilyId: refresh.data.familyId,
    refreshFamilyCreatedAt: familyCreatedAt,
    rotatedFrom: refresh.data.id,
    scope: scope.data,
    subject: subject.data,
    refreshToken: nextRefresh.data,
  })
  return result
}

type OidcTokenArtifactsOptions = OidcTokenExchangeOptions & {
  readonly nonce: string | null
  readonly nonceEncrypted: string | null
  readonly scope: string[]
  readonly subject: OidcTokenSubject
  readonly refreshFamilyId?: string
  readonly refreshFamilyCreatedAt?: number
  readonly rotatedFrom?: string
  readonly refreshToken?: string
}

function oidcTokenRefreshFamilyKill(
  options: OidcTokenExchangeOptions,
  clientId: string,
  familyId: string,
): Result<void> {
  const refreshRevoked = options.repository.refreshTokenFamilyRevoke(options.realmId, clientId, familyId, options.now)
  if (!refreshRevoked.success) return refreshRevoked
  const accessRevoked = options.repository.accessTokenFamilyRevoke(options.realmId, clientId, familyId, options.now)
  if (!accessRevoked.success) return accessRevoked
  return resultCreate(undefined)
}

function oidcTokenArtifactsIssue(options: OidcTokenArtifactsOptions): Result<OidcTokenTransactionResult> {
  const lifetimes = oidcTokenLifetimeResolve(options.client)
  const accessExpiresAt = options.now + lifetimes.accessTokenLifetimeMs
  const refreshExpiresAt = (options.refreshFamilyCreatedAt ?? options.now) + lifetimes.refreshTokenAbsoluteLifetimeMs
  if (!Number.isSafeInteger(accessExpiresAt) || !Number.isSafeInteger(refreshExpiresAt))
    return oidcTokenStageError(options, "token_schema", "The token expiry is invalid.")
  const key = oidcTokenSigningKeyGet(
    options.repository.signingKeyList(options.realmId),
    options.encryptionSecret,
    options.onStage,
  )
  if (!key.success) return key
  const accessJti = uuidv7Create(options.runtime)
  const accessClaims = oidcTokenClaimsCreate(
    options.subject,
    options.scope,
    options.issuer,
    options.client.id,
    options.now,
    accessExpiresAt,
  )
  accessClaims.client_id = options.client.id
  accessClaims.jti = accessJti
  accessClaims.scope = options.scope.join(" ")
  if (options.client.accessTokenRoleAssertion === 1 && options.client.projectId !== null) {
    const projectRoles = projectSubjectProjectRoleResolve({
      executor: options.transaction,
      projectId: options.client.projectId,
      realmId: options.realmId,
      userId: options.subject.user.id,
    })
    if (!projectRoles.success) return oidcTokenStageResult(projectRoles, options, "membership")
    Object.assign(accessClaims, oidcAccessTokenRoleClaimsCreate(projectRoles.data))
  }
  const accessToken = oidcJwtSign({ alg: "RS256", kid: key.data.id, typ: "JWT" }, accessClaims, key.data.privateKey)
  if (!accessToken.success) return oidcTokenStageResult(accessToken, options, "signing_key")
  // The ID token expiry follows the client id-token lifetime (falling back
  // to the access-token lifetime, then the 300s default); the authorization
  // code lifetime stays a global 60s.
  const idExpiresAt = options.now + lifetimes.idTokenLifetimeMs
  if (!Number.isSafeInteger(idExpiresAt))
    return oidcTokenStageError(options, "token_schema", "The token expiry is invalid.")
  const idClaims = oidcTokenClaimsCreate(
    options.subject,
    options.scope,
    options.issuer,
    options.client.id,
    options.now,
    idExpiresAt,
  )
  idClaims.azp = options.client.id
  idClaims.sid = options.subject.session.id
  if (options.nonce !== null) idClaims.nonce = options.nonce
  if (options.client.idTokenUserinfoAssertion === 1)
    Object.assign(idClaims, oidcUserInfoClaimsCreate(options.subject, options.scope))
  // The ID token carries the same project-role claim shape as the access
  // token, gated by its own flag: idTokenRoleAssertion mirrors
  // accessTokenRoleAssertion end to end, and role resolution stays
  // claims-only (see oidcAccessTokenRoleClaimsCreate).
  if (options.client.idTokenRoleAssertion === 1 && options.client.projectId !== null) {
    const idProjectRoles = projectSubjectProjectRoleResolve({
      executor: options.transaction,
      projectId: options.client.projectId,
      realmId: options.realmId,
      userId: options.subject.user.id,
    })
    if (!idProjectRoles.success) return oidcTokenStageResult(idProjectRoles, options, "membership")
    Object.assign(idClaims, oidcAccessTokenRoleClaimsCreate(idProjectRoles.data))
  }
  const idToken = oidcJwtSign({ alg: "RS256", kid: key.data.id, typ: "JWT" }, idClaims, key.data.privateKey)
  if (!idToken.success) return oidcTokenStageResult(idToken, options, "signing_key")
  // Refresh tokens are only minted when the granted scope includes
  // offline_access (rotation always re-mints: the original grant had it).
  const refreshIssue = options.refreshToken !== undefined || options.scope.includes("offline_access")
  let refreshToken: string | null = null
  if (refreshIssue) {
    const created =
      options.refreshToken === undefined ? oidcRefreshTokenCreate(options.runtime) : resultCreate(options.refreshToken)
    if (!created.success) return oidcTokenStageResult(created, options, "token_schema")
    refreshToken = created.data
  }
  const refreshFamilyId = options.refreshFamilyId ?? uuidv7Create(options.runtime)
  const createdAccess = options.repository.accessTokenCreate({
    clientId: options.client.id,
    createdAt: options.now,
    expiresAt: accessExpiresAt,
    id: uuidv7Create(options.runtime),
    realmId: options.realmId,
    refreshFamilyId: refreshIssue ? refreshFamilyId : null,
    revokedAt: null,
    scope: JSON.stringify(options.scope),
    sessionId: options.subject.session.id,
    tokenHash: oidcHashCreate(accessToken.data),
    userId: options.subject.user.id,
  })
  if (!createdAccess.success) return oidcTokenStageResult(createdAccess, options, "token_persistence")
  const createdRefresh =
    refreshIssue && refreshToken !== null
      ? options.repository.refreshTokenCreate({
          clientId: options.client.id,
          createdAt: options.now,
          expiresAt: refreshExpiresAt,
          familyId: refreshFamilyId,
          id: uuidv7Create(options.runtime),
          lastUsedAt: null,
          realmId: options.realmId,
          nonceEncrypted: options.nonceEncrypted,
          replacedByHash: null,
          revokedAt: null,
          scope: JSON.stringify(options.scope),
          sessionId: options.subject.session.id,
          tokenHash: oidcHashCreate(refreshToken),
          userId: options.subject.user.id,
        })
      : null
  if (createdRefresh !== null && !createdRefresh.success)
    return oidcTokenStageResult(createdRefresh, options, "token_persistence")
  if (options.rotatedFrom !== undefined) {
    const rotatedPayload = v.safeParse(oidcRefreshTokenRotatedEventPayloadSchema, {
      clientId: options.client.id,
      familyId: refreshFamilyId,
      scope: options.scope,
      sessionId: options.subject.session.id,
      userId: options.subject.user.id,
    })
    if (!rotatedPayload.success)
      return oidcTokenStageError(options, "event_schema", "The token event payload is invalid.", "oidcTokenIssue")
    const rotatedEvent = storageEventAppend(
      options.transaction,
      {
        actorId: options.subject.user.id,
        aggregateId: options.rotatedFrom,
        aggregateType: "oidc_refresh_token",
        aggregateVersion: 2,
        commandIndex: 0,
        correlationId: options.correlationId,
        eventType: oidcEventTypes.refreshTokenRotated,
        realmId: options.realmId,
        metadata: { auditSafe: true, source: "oidc" },
        occurredAt: options.now,
        payload: rotatedPayload.output,
      },
      options.runtime,
    )
    if (!rotatedEvent.success) return oidcTokenStageResult(rotatedEvent, options, "event_persistence")
  }
  const accessPayload = v.safeParse(oidcAccessTokenIssuedEventPayloadSchema, {
    clientId: options.client.id,
    expiresAt: accessExpiresAt,
    idTokenIssued: true,
    refreshTokenIssued: refreshIssue,
    scope: options.scope,
    sessionId: options.subject.session.id,
    userId: options.subject.user.id,
  })
  const refreshPayload =
    refreshIssue && createdRefresh !== null && refreshToken !== null
      ? v.safeParse(oidcRefreshTokenIssuedEventPayloadSchema, {
          clientId: options.client.id,
          expiresAt: refreshExpiresAt,
          familyId: refreshFamilyId,
          scope: options.scope,
          sessionId: options.subject.session.id,
          userId: options.subject.user.id,
        })
      : null
  if (!accessPayload.success || (refreshIssue && refreshPayload !== null && !refreshPayload.success))
    return oidcTokenStageError(options, "event_schema", "The token event payload is invalid.", "oidcTokenIssue")
  const accessEvent = storageEventAppend(
    options.transaction,
    {
      actorId: options.subject.user.id,
      aggregateId: createdAccess.data.id,
      aggregateType: "oidc_access_token",
      aggregateVersion: 1,
      commandIndex: 1,
      correlationId: options.correlationId,
      eventType: oidcEventTypes.accessTokenIssued,
      realmId: options.realmId,
      metadata: { auditSafe: true, source: "oidc" },
      occurredAt: options.now,
      payload: accessPayload.output,
    },
    options.runtime,
  )
  if (!accessEvent.success) return oidcTokenStageResult(accessEvent, options, "event_persistence")
  if (refreshIssue && createdRefresh !== null && refreshPayload !== null && refreshPayload.success) {
    const refreshEvent = storageEventAppend(
      options.transaction,
      {
        actorId: options.subject.user.id,
        aggregateId: createdRefresh.data.id,
        aggregateType: "oidc_refresh_token",
        aggregateVersion: 1,
        commandIndex: 2,
        correlationId: options.correlationId,
        eventType: oidcEventTypes.refreshTokenIssued,
        realmId: options.realmId,
        metadata: { auditSafe: true, source: "oidc" },
        occurredAt: options.now,
        payload: refreshPayload.output,
      },
      options.runtime,
    )
    if (!refreshEvent.success) return oidcTokenStageResult(refreshEvent, options, "event_persistence")
  }
  return resultCreate({
    kind: "issued",
    response: {
      access_token: accessToken.data,
      expires_in: Math.floor((accessExpiresAt - options.now) / 1_000),
      id_token: idToken.data,
      ...(refreshToken === null ? {} : { refresh_token: refreshToken }),
      scope: options.scope.join(" "),
      token_type: "Bearer",
    },
  })
}

function oidcTokenSigningKeyGet(
  keysResult: ReturnType<ReturnType<typeof oidcRepositoryCreate>["signingKeyList"]>,
  encryptionSecret?: Secret | string,
  onStage?: (stage: OidcTokenStage) => void,
): Result<OidcTokenSigningKey> {
  if (!keysResult.success) {
    oidcTokenStageReport(onStage, "signing_key")
    return keysResult
  }
  const key = keysResult.data.find((candidate) => candidate.status === "active" && candidate.algorithm === "RS256")
  if (key === undefined) {
    oidcTokenStageReport(onStage, "signing_key")
    return resultErrorCreate("oidcTokenIssue", "No active signing key is available.")
  }
  const privateKey = oidcValueDecrypt(key.encryptedPrivateKey, key.realmId, encryptionSecret)
  if (!privateKey.success) {
    oidcTokenStageReport(onStage, "signing_key")
    return resultErrorCreate("oidcTokenIssue", "The signing key is invalid.")
  }
  try {
    const publicJwk = v.safeParse(oidcPublicJwkSchema, JSON.parse(key.publicJwk))
    if (!publicJwk.success || publicJwk.output.kid !== key.id) {
      oidcTokenStageReport(onStage, "signing_key")
      return resultErrorCreate("oidcTokenIssue", "The signing key is invalid.")
    }
  } catch (_error) {
    oidcTokenStageReport(onStage, "signing_key")
    return resultErrorCreate("oidcTokenIssue", "The signing key is invalid.")
  }
  return resultCreate({ id: key.id, privateKey: privateKey.data })
}

function oidcTokenSubjectGet(
  transaction: OidcTokenExchangeOptions["transaction"],
  realmId: string,
  userId: string,
  sessionId: string,
  now: number,
  scope: readonly string[],
  onStage?: (stage: OidcTokenStage) => void,
): Result<OidcTokenSubject> {
  const session = transaction
    .select()
    .from(sessionTable)
    .where(and(eq(sessionTable.realmId, realmId), eq(sessionTable.id, sessionId), eq(sessionTable.userId, userId)))
    .get()
  if (session === undefined || session.revokedAt !== null || session.expiresAt <= now) {
    oidcTokenStageReport(onStage, "session")
    return resultErrorCreate("oidcTokenInvalidGrant", "The authenticated session is no longer valid.")
  }
  const impersonator = sessionImpersonatorAccessRetained(transaction, {
    impersonatorId: session.impersonatorId,
    realmId,
  })
  if (!impersonator.success || !impersonator.data) {
    oidcTokenStageReport(onStage, "session")
    return resultErrorCreate("oidcTokenInvalidGrant", "The authenticated session is no longer valid.")
  }
  const user = transaction
    .select()
    .from(userTable)
    .where(and(eq(userTable.realmId, realmId), eq(userTable.id, userId)))
    .get()
  const retained = sessionUserAccessRetained(transaction, { realmId, user })
  if (user === undefined || !retained.success || !retained.data) {
    oidcTokenStageReport(onStage, "user")
    return resultErrorCreate("oidcTokenInvalidGrant", "The authenticated user is no longer valid.")
  }
  const profile = transaction.select().from(userProfileTable).where(eq(userProfileTable.userId, userId)).get() ?? null
  const resourceOwnerOrganizationId = scope.includes(oidcResourceOwnerScope)
    ? oidcResourceOwnerOrganizationIdResolve({ executor: transaction, realmId, session, userId })
    : resultCreate<string | undefined>(undefined)
  if (!resourceOwnerOrganizationId.success) {
    oidcTokenStageReport(onStage, "membership")
    return resourceOwnerOrganizationId
  }
  return resultCreate({ profile, resourceOwnerOrganizationId: resourceOwnerOrganizationId.data, session, user })
}

function oidcTokenStageReport(
  target: OidcTokenIssueOptions | OidcTokenExchangeOptions | ((stage: OidcTokenStage) => void) | undefined,
  stage: OidcTokenStage,
): void {
  if (typeof target === "function") {
    target(stage)
    return
  }
  target?.onStage?.(stage)
}

function oidcTokenStageError(
  options: OidcTokenExchangeOptions,
  stage: OidcTokenStage,
  message = "The authorization grant is invalid.",
  op = "oidcTokenInvalidGrant",
) {
  oidcTokenStageReport(options, stage)
  return resultErrorCreate(op, message)
}

function oidcTokenStageResult<T>(
  result: Result<T>,
  options: OidcTokenExchangeOptions | OidcTokenIssueOptions,
  stage: OidcTokenStage,
): Result<T> {
  oidcTokenStageReport(options, stage)
  return result
}

function oidcTokenClaimsCreate(
  subject: OidcTokenSubject,
  scope: readonly string[],
  issuer: string,
  clientId: string,
  now: number,
  expiresAt: number,
): Record<string, unknown> {
  const claims: Record<string, unknown> = {
    acr: subject.session.assurance,
    amr: [
      ...new Set(
        [subject.session.authenticationMethod, subject.session.mfaMethod ?? undefined].filter(
          (value): value is string => value !== undefined,
        ),
      ),
    ],
    auth_time: Math.floor(subject.session.createdAt / 1_000),
    aud: clientId,
    exp: Math.floor(expiresAt / 1_000),
    iat: Math.floor(now / 1_000),
    iss: issuer,
    sub: subject.user.id,
  }
  if (subject.session.impersonatorId !== null) claims.act = { sub: subject.session.impersonatorId }
  if (scope.includes(oidcResourceOwnerScope) && subject.resourceOwnerOrganizationId !== undefined)
    claims[oidcResourceOwnerClaim] = subject.resourceOwnerOrganizationId
  return claims
}

function oidcTokenStoredScopeParse(value: string): Result<string[]> {
  try {
    const parsed = v.safeParse(v.pipe(v.array(oidcScopeSchema), v.minLength(1)), JSON.parse(value))
    if (!parsed.success || new Set(parsed.output).size !== parsed.output.length)
      return resultErrorCreate("oidcTokenInvalidGrant", "The token scope is invalid.")
    return resultCreate(parsed.output)
  } catch (_error) {
    return resultErrorCreate("oidcTokenInvalidGrant", "The token scope is invalid.")
  }
}

function oidcTokenRefreshScopeParse(requested: string | undefined, stored: string): Result<string[]> {
  const original = oidcTokenStoredScopeParse(stored)
  if (!original.success) return original
  if (requested === undefined) return original
  const values = requested.split(" ")
  const parsed = v.safeParse(v.pipe(v.array(oidcScopeSchema), v.minLength(1)), values)
  if (!parsed.success || new Set(parsed.output).size !== parsed.output.length)
    return resultErrorCreate("oidcTokenInvalidScope", "The requested scope is invalid.")
  if (parsed.output.some((scope) => !original.data.includes(scope)))
    return resultErrorCreate("oidcTokenInvalidScope", "The requested scope is invalid.")
  return resultCreate(parsed.output)
}
