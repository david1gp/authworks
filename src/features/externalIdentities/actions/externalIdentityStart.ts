import { and, eq } from "drizzle-orm"
import * as v from "valibot"
import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate as resultErrorCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { uuidv7Create } from "../../../platform/ids/uuidv7Create.js"
import { runtimeCreate } from "../../../platform/runtime/runtimeCreate.js"
import type { Secret } from "../../../platform/secrets/Secret.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { storageEventAppend } from "../../../platform/storage/storageEventAppend.js"
import { storageTransactionRun } from "../../../platform/storage/storageTransactionRun.js"
import { oidcInteractionOrganizationContextGet } from "../../oidc/server/oidcInteractionOrganizationContextGet.js"
import { oidcInteractionOrganizationContextSet } from "../../oidc/server/oidcInteractionOrganizationContextSet.js"
import { organizationLoginPolicyEnforce } from "../../organizations/actions/organizationLoginPolicyEnforce.js"
import { organizationTable } from "../../organizations/persistence/organizationTable.js"
import { organizationLoginContextResolve } from "../../organizations/server/organizationLoginContextResolve.js"
import { realmGet } from "../../realms/actions/realmGet.js"
import { realmTenantContextCreate } from "../../realms/domain/realmTenantContextCreate.js"
import { externalIdentityOpaqueSecretCreate } from "../domain/externalIdentityOpaqueSecretCreate.js"
import { externalIdentityPkceChallengeCreate } from "../domain/externalIdentityPkceChallengeCreate.js"
import { externalIdentityProviderAuthorizationUrlCreate } from "../domain/externalIdentityProviderAuthorizationUrlCreate.js"
import { externalIdentityProviderDefaults } from "../domain/externalIdentityProviderDefaults.js"
import type { ExternalIdentityProviderPorts } from "../domain/externalIdentityProviderPort.js"
import { externalIdentityProviderScopesValidate } from "../domain/externalIdentityProviderScopesValidate.js"
import { externalIdentityProviderSecretResolve } from "../domain/externalIdentityProviderSecretResolve.js"
import { externalIdentitySecretHashCreate } from "../domain/externalIdentitySecretHashCreate.js"
import { externalIdentityEventPayloadSchema } from "../events/externalIdentityEventPayloadSchema.js"
import { externalIdentityEventTypes } from "../events/externalIdentityEventTypes.js"
import { externalIdentityRepositoryCreate } from "../persistence/externalIdentityRepositoryCreate.js"
import type { ExternalIdentityStartRequest } from "../public/externalIdentityStartRequestSchema.js"
import { externalIdentityStartRequestSchema } from "../public/externalIdentityStartRequestSchema.js"
import type { ExternalIdentityStartResponse } from "../public/externalIdentityStartResponseSchema.js"

const externalIdentityStateLifetimeMs = 10 * 60 * 1_000

type ExternalIdentityStartOptions = {
  readonly allowDevelopmentFallback?: boolean
  readonly database: StorageDatabase
  readonly encryptionSecret?: Secret | string
  readonly input: ExternalIdentityStartRequest
  readonly realmId: string
  readonly providerId: string
  readonly providerPorts: ExternalIdentityProviderPorts
  readonly runtime?: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
  readonly correlationId?: string
}

export async function externalIdentityStart(
  options: ExternalIdentityStartOptions,
): Promise<Result<ExternalIdentityStartResponse>> {
  const op = "externalIdentityStart"
  const parsed = v.safeParse(externalIdentityStartRequestSchema, options.input)
  if (!parsed.success)
    return resultErrorCreate(op, "The external identity start request is invalid.", "external-identities.invalid")
  const context = realmTenantContextCreate(options.realmId, "anonymous")
  const realm = realmGet({ context, database: options.database, realmId: options.realmId })
  if (!realm.success || realm.data.realm.status !== "active")
    return resultErrorCreate(op, "The external identity provider is unavailable.", "external-identities.read-failed")
  // A running OIDC request keeps its organization when a later start omits it. A different one from the client
  // is refused below, where the interaction context is set.
  let requestedOrganizationId = parsed.output.organizationId
  if (requestedOrganizationId === undefined && parsed.output.interaction !== undefined) {
    const interactionOrganization = oidcInteractionOrganizationContextGet({
      database: options.database,
      handle: parsed.output.interaction,
      realmId: options.realmId,
    })
    if (!interactionOrganization.success) return interactionOrganization
    requestedOrganizationId = interactionOrganization.data
  }
  const repository = externalIdentityRepositoryCreate(options.database.db)
  const provider = repository.externalIdentityProviderGet(options.realmId, options.providerId)
  if (!provider.success) return provider
  if (
    provider.data === null ||
    !provider.data.enabled ||
    (requestedOrganizationId === undefined && provider.data.organizationId !== null) ||
    (requestedOrganizationId !== undefined &&
      provider.data.organizationId !== null &&
      provider.data.organizationId !== requestedOrganizationId)
  )
    return resultErrorCreate(op, "The external identity provider is unavailable.", "external-identities.read-failed")
  if (requestedOrganizationId !== undefined) {
    const organization = options.database.db
      .select({ id: organizationTable.id, realmId: organizationTable.realmId, status: organizationTable.status })
      .from(organizationTable)
      .where(and(eq(organizationTable.id, requestedOrganizationId), eq(organizationTable.realmId, options.realmId)))
      .get()
    if (organization === undefined || organization.status !== "active")
      return resultErrorCreate(op, "The external identity provider is unavailable.", "external-identities.read-failed")
  }
  const loginContext = organizationLoginContextResolve({
    executor: options.database.db,
    organizationId: provider.data.organizationId ?? requestedOrganizationId,
    realmId: options.realmId,
  })
  if (!loginContext.success)
    return resultErrorCreate(op, "The external identity provider is unavailable.", "external-identities.read-failed")
  const organizationId = loginContext.data.organizationId
  const policy = organizationLoginPolicyEnforce({
    database: options.database,
    realmId: options.realmId,
    method: "external_identity",
    organizationId,
    providerId: options.providerId,
  })
  if (!policy.success)
    return resultErrorCreate(op, "The external identity provider is unavailable.", "external-identities.read-failed")
  if (organizationId !== undefined && parsed.output.interaction !== undefined) {
    const interaction = oidcInteractionOrganizationContextSet({
      database: options.database,
      handle: parsed.output.interaction,
      organizationId,
      realmId: options.realmId,
    })
    if (!interaction.success)
      return resultErrorCreate(op, "The external identity provider is unavailable.", "external-identities.read-failed")
  }
  const port = options.providerPorts[provider.data.type as keyof ExternalIdentityProviderPorts]
  if (port === undefined)
    return resultErrorCreate(op, "The external identity provider is unavailable.", "external-identities.read-failed")
  const runtime = options.runtime ?? options.database.runtime
  const now = runtime.now()
  if (!Number.isSafeInteger(now) || now < 0)
    return resultErrorCreate(op, "The external identity timestamp is invalid.", "external-identities.invalid-timestamp")
  const state = externalIdentityOpaqueSecretCreate(runtime)
  const nonce = externalIdentityProviderDefaults[provider.data.type as keyof typeof externalIdentityProviderDefaults]
    .usesNonce
    ? externalIdentityOpaqueSecretCreate(runtime)
    : undefined
  const pkceVerifier = externalIdentityOpaqueSecretCreate(runtime, 48)
  const stateHash = externalIdentitySecretHashCreate(state)
  const nonceHash = nonce === undefined ? null : externalIdentitySecretHashCreate(nonce)
  const pkceChallenge = externalIdentityPkceChallengeCreate(pkceVerifier)
  const scopes = externalIdentityProviderScopesValidate(
    provider.data.type as "apple" | "github" | "google" | "microsoft" | "oidc",
    provider.data.scopes,
  )
  if (!scopes.success)
    return resultErrorCreate(op, "The external identity provider is unavailable.", "external-identities.read-failed")
  const clientSecret = externalIdentityProviderSecretResolve({
    allowDevelopmentFallback: options.allowDevelopmentFallback,
    encryptionSecret: options.encryptionSecret,
    realmId: options.realmId,
    storedSecret: provider.data.clientSecret,
  })
  if (!clientSecret.success)
    return resultErrorCreate(op, "The external identity provider is unavailable.", "external-identities.read-failed")
  const authorizationUrl = await externalIdentityProviderAuthorizationUrlCreate(
    port,
    {
      ...(provider.data.appleKeyId === null ? {} : { appleKeyId: provider.data.appleKeyId }),
      ...(provider.data.appleTeamId === null ? {} : { appleTeamId: provider.data.appleTeamId }),
      clientId: provider.data.clientId,
      clientSecret: clientSecret.data,
      ...(provider.data.issuer === null ? {} : { issuer: provider.data.issuer }),
      redirectUri: provider.data.redirectUri,
      scopes: scopes.data,
      type: provider.data.type as keyof ExternalIdentityProviderPorts,
    },
    { ...(nonce === undefined ? {} : { nonce }), pkceChallenge, state },
  )
  if (!authorizationUrl.success) return authorizationUrl
  const transactionId = uuidv7Create(runtime)
  const expiresAt = now + externalIdentityStateLifetimeMs
  const correlationId = options.correlationId ?? uuidv7Create(runtime)
  const committed = storageTransactionRun(options.database, (transaction) => {
    const currentRepository = externalIdentityRepositoryCreate(transaction)
    const created = currentRepository.externalIdentityOAuthTransactionCreate({
      callbackValidatedAt: null,
      confirmationTokenHash: null,
      consumedAt: null,
      createdAt: now,
      externalDisplayName: null,
      externalEmail: null,
      externalEmailVerified: null,
      externalIssuer: null,
      externalSubject: null,
      externalUsername: null,
      expiresAt,
      id: transactionId,
      interactionHandle: parsed.output.interaction ?? null,
      realmId: options.realmId,
      intent: "sign_in",
      nonce,
      nonceHash,
      organizationId: organizationId ?? null,
      pkceVerifier,
      providerId: options.providerId,
      redirectUri: provider.data?.redirectUri ?? "",
      stateHash,
      userId: null,
      version: 1,
    })
    if (!created.success) return created
    const payload = v.safeParse(externalIdentityEventPayloadSchema, {
      action: "authentication_started",
      providerId: options.providerId,
      providerType: provider.data?.type,
    })
    if (!payload.success)
      return resultErrorCreate(
        op,
        "The external identity event payload is invalid.",
        "external-identities.event-invalid",
      )
    const event = storageEventAppend(
      transaction,
      {
        actorId: null,
        aggregateId: transactionId,
        aggregateType: "external_identity_oauth",
        aggregateVersion: 1,
        commandIndex: 0,
        correlationId,
        eventType: externalIdentityEventTypes.authenticationStarted,
        realmId: options.realmId,
        metadata: { auditSafe: true, source: "external_identities" },
        occurredAt: now,
        payload: payload.output,
      },
      runtime,
    )
    if (!event.success) return event
    return resultCreate({ authorizationUrl: authorizationUrl.data, expiresAt, providerId: options.providerId })
  })
  if (!committed.success) return committed
  return resultCreate(committed.data)
}
