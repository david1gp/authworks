import { and, eq, isNull } from "drizzle-orm"
import * as v from "valibot"
import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate as resultErrorCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { uuidv7Create } from "../../../platform/ids/uuidv7Create.js"
import { runtimeCreate } from "../../../platform/runtime/runtimeCreate.js"
import type { Secret } from "../../../platform/secrets/Secret.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { storageEventAppend } from "../../../platform/storage/storageEventAppend.js"
import type { StorageTransaction } from "../../../platform/storage/storageSchema.js"
import { storageTransactionRun } from "../../../platform/storage/storageTransactionRun.js"
import { eventSecurityEventAppend } from "../../events/server/eventSecurityEventAppend.js"
import { mfaPrimaryAuthenticationComplete } from "../../mfa/actions/mfaPrimaryAuthenticationComplete.js"
import { oidcInteractionOrganizationContextValidate } from "../../oidc/server/oidcInteractionOrganizationContextValidate.js"
import { organizationLoginPolicyEnforce } from "../../organizations/actions/organizationLoginPolicyEnforce.js"
import { organizationLoginPolicyResolve } from "../../organizations/actions/organizationLoginPolicyResolve.js"
import { organizationLoginContextValidate } from "../../organizations/server/organizationLoginContextValidate.js"
import { organizationMembershipBaseGrant } from "../../organizations/server/organizationMembershipBaseGrant.js"
import { passwordLockoutExpired } from "../../passwords/server/passwordLockoutExpired.js"
import { passwordLockoutExpiredUnlock } from "../../passwords/server/passwordLockoutExpiredUnlock.js"
import { sessionIssue } from "../../sessions/actions/sessionIssue.js"
import type { SessionDeviceMetadata } from "../../sessions/public/sessionDeviceMetadataSchema.js"
import { userEmailNormalize } from "../../users/domain/userEmailNormalize.js"
import { userNameNormalize } from "../../users/domain/userNameNormalize.js"
import { userCreatedEventPayloadSchema } from "../../users/events/userCreatedEventPayloadSchema.js"
import { userEventTypes } from "../../users/events/userEventTypes.js"
import { userRepositoryCreate } from "../../users/persistence/userRepositoryCreate.js"
import { userTable } from "../../users/persistence/userTable.js"
import type { ExternalIdentityCallbackFailure } from "../domain/externalIdentityCallbackFailureSchema.js"
import { externalIdentityOpaqueSecretCreate } from "../domain/externalIdentityOpaqueSecretCreate.js"
import type { ExternalIdentityProviderIdentity } from "../domain/externalIdentityProviderIdentity.js"
import type { ExternalIdentityProviderPorts } from "../domain/externalIdentityProviderPort.js"
import { externalIdentityProviderFailureRead } from "../domain/externalIdentityProviderFailureRead.js"
import { externalIdentityProviderScopesValidate } from "../domain/externalIdentityProviderScopesValidate.js"
import { externalIdentityProviderSecretResolve } from "../domain/externalIdentityProviderSecretResolve.js"
import { externalIdentitySecretHashCreate } from "../domain/externalIdentitySecretHashCreate.js"
import { externalIdentityViewCreate } from "../domain/externalIdentityViewCreate.js"
import { externalIdentityEventPayloadSchema } from "../events/externalIdentityEventPayloadSchema.js"
import { externalIdentityEventTypes } from "../events/externalIdentityEventTypes.js"
import type { ExternalIdentityOAuthTransactionRow } from "../persistence/externalIdentityOAuthTransactionTable.js"
import type { ExternalIdentityProviderRow } from "../persistence/externalIdentityProviderTable.js"
import { externalIdentityRepositoryCreate } from "../persistence/externalIdentityRepositoryCreate.js"
import type { ExternalIdentityCallbackResponse } from "../public/externalIdentityCallbackResponseSchema.js"
import { externalIdentityCallbackFailureRecord } from "./externalIdentityCallbackFailureRecord.js"

const externalIdentityTransactionExpiryMessage = "The external identity callback is invalid."

type ExternalIdentityCallbackOptions = {
  readonly allowDevelopmentFallback?: boolean
  readonly appleUserField?: string
  readonly code: string
  readonly database: StorageDatabase
  readonly encryptionSecret?: Secret | string
  readonly deviceMetadata?: SessionDeviceMetadata
  readonly realmId: string
  readonly providerId: string
  readonly providerPorts: ExternalIdentityProviderPorts
  readonly profilePictureImport?: (input: {
    readonly pictureUrl: string
    readonly realmId: string
    readonly userId: string
  }) => Promise<Result<void>>
  readonly state: string
  readonly runtime?: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
  readonly correlationId?: string
}

type ExternalIdentityCallbackTrace = { failure: ExternalIdentityCallbackFailure }

export async function externalIdentityCallback(
  options: ExternalIdentityCallbackOptions,
): Promise<Result<ExternalIdentityCallbackResponse>> {
  const trace: ExternalIdentityCallbackTrace = { failure: { reason: "callback_invalid", step: "request" } }
  // Outside the sign-in transaction, so a rollback cannot discard the record.
  const record = (failure: ExternalIdentityCallbackFailure) =>
    externalIdentityCallbackFailureRecord({
      correlationId: options.correlationId,
      database: options.database,
      failure,
      providerId: options.providerId,
      realmId: options.realmId,
      runtime: options.runtime,
      state: options.state,
    })
  try {
    const result = await externalIdentityCallbackRun(options, trace)
    if (!result.success) record(trace.failure)
    return result
  } catch (error) {
    // The thrown value may contain provider text, so only the stage it interrupted is recorded.
    record({ reason: "unexpected_error", step: trace.failure.step })
    throw error
  }
}

async function externalIdentityCallbackRun(
  options: ExternalIdentityCallbackOptions,
  trace: ExternalIdentityCallbackTrace,
): Promise<Result<ExternalIdentityCallbackResponse>> {
  const op = "externalIdentityCallback"
  const failed = (reason: ExternalIdentityCallbackFailure["reason"], step: ExternalIdentityCallbackFailure["step"]) => {
    trace.failure = { reason, step }
    return resultErrorCreate(op, externalIdentityTransactionExpiryMessage, "external-identities.invalid")
  }
  if (
    options.code.length === 0 ||
    options.code.length > 4096 ||
    options.state.length < 20 ||
    options.state.length > 4096
  )
    return failed("callback_invalid", "request")
  const runtime = options.runtime ?? options.database.runtime
  const now = runtime.now()
  if (!Number.isSafeInteger(now) || now < 0) return failed("sign_in_failed", "request")
  const repository = externalIdentityRepositoryCreate(options.database.db)
  const transaction = repository.externalIdentityOAuthTransactionGetByState(
    options.realmId,
    externalIdentitySecretHashCreate(options.state),
  )
  if (!transaction.success) {
    trace.failure = { reason: "transaction_read_failed", step: "transaction" }
    return transaction
  }
  if (transaction.data === null) return failed("transaction_missing", "transaction")
  if (transaction.data.providerId !== options.providerId) return failed("transaction_mismatch", "transaction")
  if (transaction.data.consumedAt !== null) return failed("transaction_consumed", "transaction")
  if (transaction.data.expiresAt <= now) return failed("transaction_expired", "transaction")
  if (transaction.data.intent === "link" && transaction.data.callbackValidatedAt !== null)
    return failed("transaction_consumed", "transaction")
  const transactionRow = transaction.data
  const loginContext = organizationLoginContextValidate({
    context: {
      ...(transactionRow.organizationId === null ? {} : { organizationId: transactionRow.organizationId }),
      realmId: transactionRow.realmId,
    },
    executor: options.database.db,
    expectedRealmId: options.realmId,
  })
  if (!loginContext.success) return failed("login_context_invalid", "transaction")
  if (transactionRow.interactionHandle !== null && loginContext.data.organizationId !== undefined) {
    const interaction = oidcInteractionOrganizationContextValidate({
      database: options.database,
      handle: transactionRow.interactionHandle,
      ...(loginContext.data.organizationId === undefined ? {} : { organizationId: loginContext.data.organizationId }),
      realmId: options.realmId,
    })
    if (!interaction.success) return failed("interaction_invalid", "transaction")
  }
  const provider = externalIdentityCallbackProviderRead(options.database.db, transactionRow)
  if (!provider.success) {
    trace.failure = { reason: "sign_in_failed", step: "provider" }
    return provider
  }
  if ("refusal" in provider.data) return failed(provider.data.refusal, "provider")
  const providerRow = provider.data.provider
  const port = options.providerPorts[providerRow.type as keyof ExternalIdentityProviderPorts]
  if (port === undefined) return failed("provider_unsupported", "provider")
  const scopes = externalIdentityProviderScopesValidate(
    providerRow.type as "apple" | "github" | "google" | "microsoft" | "oidc",
    providerRow.scopes,
  )
  if (!scopes.success) return failed("provider_scopes_invalid", "provider")
  const clientSecret = externalIdentityProviderSecretResolve({
    allowDevelopmentFallback: options.allowDevelopmentFallback,
    encryptionSecret: options.encryptionSecret,
    realmId: options.realmId,
    storedSecret: providerRow.clientSecret,
  })
  if (!clientSecret.success) return failed("secret_unusable", "secret")
  trace.failure = { reason: "provider_exchange_failed", step: "token_exchange" }
  const identity = await port.callbackExchange(
    {
      ...(providerRow.appleKeyId === null ? {} : { appleKeyId: providerRow.appleKeyId }),
      ...(providerRow.appleTeamId === null ? {} : { appleTeamId: providerRow.appleTeamId }),
      clientId: providerRow.clientId,
      clientSecret: clientSecret.data,
      ...(providerRow.issuer === null ? {} : { issuer: providerRow.issuer }),
      redirectUri: transactionRow.redirectUri,
      scopes: scopes.data,
      type: providerRow.type as keyof ExternalIdentityProviderPorts,
    },
    {
      ...(options.appleUserField === undefined ? {} : { appleUserField: options.appleUserField }),
      code: options.code,
      ...(transactionRow.nonce === null ? {} : { nonce: transactionRow.nonce }),
      pkceVerifier: transactionRow.pkceVerifier,
    },
  )
  if (!identity.success) {
    trace.failure = externalIdentityProviderFailureRead(identity)
    return resultErrorCreate(op, externalIdentityTransactionExpiryMessage, "external-identities.invalid")
  }
  if (!externalIdentityClaimsValidate(identity.data, providerRow.type, transactionRow.nonceHash))
    return failed("claims_invalid", "claims")
  const correlationId = options.correlationId ?? uuidv7Create(runtime)
  if (transactionRow.intent === "link") {
    const confirmationToken = externalIdentityOpaqueSecretCreate(runtime)
    trace.failure = { reason: "link_confirmation_failed", step: "link_confirmation" }
    const committed = storageTransactionRun(options.database, (executor) =>
      externalIdentityLinkCallbackCommit({
        correlationId,
        database: executor,
        identity: identity.data,
        now,
        providerId: options.providerId,
        providerType: providerRow.type,
        runtime,
        token: confirmationToken,
        transaction: transactionRow,
      }),
    )
    if (!committed.success) return committed
    await externalIdentityPictureImportRun({
      identity: identity.data,
      importPicture: options.profilePictureImport,
      realmId: options.realmId,
      userId: transactionRow.userId,
    })
    return resultCreate({
      confirmationToken,
      expiresAt: transactionRow.expiresAt,
      kind: "link_confirmation",
      messageNonce: transactionRow.stateHash,
      providerId: options.providerId,
    })
  }
  trace.failure = { reason: "sign_in_failed", step: "sign_in" }
  const committed = storageTransactionRun(options.database, (executor) =>
    externalIdentitySignInCommit({
      trace,
      correlationId,
      database: executor,
      deviceMetadata: options.deviceMetadata,
      identity: identity.data,
      policyDatabase: options.database,
      realmId: options.realmId,
      now,
      providerId: providerRow.id,
      runtime,
      transaction: transactionRow,
    }),
  )
  if (!committed.success) return committed
  await externalIdentityPictureImportRun({
    identity: identity.data,
    importPicture: options.profilePictureImport,
    realmId: options.realmId,
    userId: committed.data.authentication.userId,
  })
  return resultCreate(committed.data)
}

async function externalIdentityPictureImportRun(options: {
  readonly identity: ExternalIdentityProviderIdentity
  readonly importPicture?: ExternalIdentityCallbackOptions["profilePictureImport"]
  readonly realmId: string
  readonly userId: string | null
}): Promise<void> {
  if (options.identity.picture === undefined || options.importPicture === undefined || options.userId === null) return
  try {
    await options.importPicture({
      pictureUrl: options.identity.picture,
      realmId: options.realmId,
      userId: options.userId,
    })
  } catch (_error) {
    return
  }
}

type ExternalIdentityLinkCallbackCommitOptions = {
  readonly correlationId: string
  readonly database: StorageTransaction
  readonly identity: ExternalIdentityProviderIdentity
  readonly now: number
  readonly providerId: string
  readonly providerType: string
  readonly runtime: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
  readonly token: string
  readonly transaction: ExternalIdentityOAuthTransactionRow
}

function externalIdentityLinkCallbackCommit(
  options: ExternalIdentityLinkCallbackCommitOptions & { readonly transaction: ExternalIdentityOAuthTransactionRow },
): Result<void> {
  const op = "externalIdentityCallback"
  const repository = externalIdentityRepositoryCreate(options.database)
  const loginContext = organizationLoginContextValidate({
    context: {
      ...(options.transaction.organizationId === null ? {} : { organizationId: options.transaction.organizationId }),
      realmId: options.transaction.realmId,
    },
    executor: options.database,
    expectedRealmId: options.transaction.realmId,
  })
  if (!loginContext.success)
    return resultErrorCreate(op, externalIdentityTransactionExpiryMessage, "external-identities.invalid")
  const updated = repository.externalIdentityOAuthTransactionValidateAndStore(options.transaction.id, {
    callbackValidatedAt: options.now,
    confirmationTokenHash: externalIdentitySecretHashCreate(options.token),
    externalDisplayName: options.identity.displayName ?? null,
    externalEmail: options.identity.email ?? null,
    externalEmailVerified: options.identity.emailVerified,
    externalIssuer: options.identity.issuer ?? null,
    externalSubject: options.identity.externalSubject,
    externalUsername: options.identity.username ?? null,
  })
  if (!updated.success) return updated
  if (updated.data === null)
    return resultErrorCreate(
      "externalIdentityCallback",
      externalIdentityTransactionExpiryMessage,
      "external-identities.invalid",
    )
  const payload = v.safeParse(externalIdentityEventPayloadSchema, {
    action: "authentication_succeeded",
    externalSubject: options.identity.externalSubject,
    providerId: options.providerId,
    providerType: options.providerType,
    userId: options.transaction.userId ?? undefined,
  })
  if (!payload.success)
    return resultErrorCreate(
      "externalIdentityCallback",
      "The external identity event payload is invalid.",
      "external-identities.event-invalid",
    )
  const event = storageEventAppend(
    options.database,
    {
      actorId: options.transaction.userId,
      aggregateId: options.transaction.id,
      aggregateType: "external_identity_oauth",
      aggregateVersion: updated.data.version,
      commandIndex: 0,
      correlationId: options.correlationId,
      eventType: externalIdentityEventTypes.authenticationSucceeded,
      realmId: options.transaction.realmId,
      metadata: { auditSafe: true, source: "external_identities" },
      occurredAt: options.now,
      payload: payload.output,
    },
    options.runtime,
  )
  if (!event.success) return event
  return resultCreate(undefined)
}

type ExternalIdentitySignInCommitOptions = {
  readonly correlationId: string
  readonly database: StorageTransaction
  readonly deviceMetadata?: SessionDeviceMetadata
  readonly identity: ExternalIdentityProviderIdentity
  readonly policyDatabase: StorageDatabase
  readonly realmId: string
  readonly now: number
  readonly providerId: string
  readonly runtime: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
  readonly trace: ExternalIdentityCallbackTrace
  readonly transaction: ExternalIdentityOAuthTransactionRow
}

function externalIdentitySignInCommit(
  options: ExternalIdentitySignInCommitOptions,
): Result<Extract<ExternalIdentityCallbackResponse, { readonly kind: "authenticated" }>> {
  const op = "externalIdentityCallback"
  const repository = externalIdentityRepositoryCreate(options.database)
  const loginContext = organizationLoginContextValidate({
    context: {
      ...(options.transaction.organizationId === null ? {} : { organizationId: options.transaction.organizationId }),
      realmId: options.transaction.realmId,
    },
    executor: options.database,
    expectedRealmId: options.realmId,
  })
  if (!loginContext.success) {
    options.trace.failure = { reason: "login_context_invalid", step: "sign_in" }
    return resultErrorCreate(op, externalIdentityTransactionExpiryMessage, "external-identities.invalid")
  }
  const organizationId = loginContext.data.organizationId
  // The token exchange was asynchronous: the provider, the login policy and the OIDC request may have changed
  // since they were checked, so they are read again in the transaction that grants access.
  const currentProvider = externalIdentityCallbackProviderRead(options.database, options.transaction)
  if (!currentProvider.success) return currentProvider
  if ("refusal" in currentProvider.data) {
    options.trace.failure = { reason: currentProvider.data.refusal, step: "provider" }
    return resultErrorCreate(op, externalIdentityTransactionExpiryMessage, "external-identities.invalid")
  }
  const provider = currentProvider.data.provider
  const loginPolicy = organizationLoginPolicyEnforce({
    database: options.policyDatabase,
    executor: options.database,
    method: "external_identity",
    organizationId,
    providerId: options.providerId,
    realmId: options.realmId,
  })
  if (!loginPolicy.success) {
    options.trace.failure = { reason: "policy_rejected", step: "policy" }
    return resultErrorCreate(op, externalIdentityTransactionExpiryMessage, "external-identities.invalid")
  }
  if (options.transaction.interactionHandle !== null) {
    // Reads through the same SQLite connection, so it sees the state of this transaction.
    const interaction = oidcInteractionOrganizationContextValidate({
      database: options.policyDatabase,
      handle: options.transaction.interactionHandle,
      ...(organizationId === undefined ? {} : { organizationId }),
      realmId: options.realmId,
    })
    if (!interaction.success) {
      options.trace.failure = { reason: "interaction_invalid", step: "transaction" }
      return resultErrorCreate(op, externalIdentityTransactionExpiryMessage, "external-identities.invalid")
    }
  }
  const existing = repository.externalIdentityGetByProviderSubject(
    options.realmId,
    provider.id,
    options.identity.externalSubject,
  )
  if (!existing.success) return existing
  let userId: string | undefined
  let identityRow = existing.data
  let autoLinked = false
  let lockoutExpired = false
  let normalizedEmail: string | undefined
  if (identityRow !== null) {
    if (identityRow.realmId !== options.realmId) {
      options.trace.failure = { reason: "provider_changed", step: "sign_in" }
      return resultErrorCreate(op, externalIdentityTransactionExpiryMessage, "external-identities.invalid")
    }
    const user = options.database
      .select({ id: userTable.id, state: userTable.state, deletedAt: userTable.deletedAt })
      .from(userTable)
      .where(and(eq(userTable.realmId, options.realmId), eq(userTable.id, identityRow.userId)))
      .get()
    if (user !== undefined && user.state === "locked" && user.deletedAt === null) {
      const expired = passwordLockoutExpired(options.database, {
        now: options.now,
        realmId: options.realmId,
        userId: user.id,
      })
      if (!expired.success) return expired
      lockoutExpired = expired.data
    }
    if (user === undefined || (user.state !== "active" && !lockoutExpired) || user.deletedAt !== null) {
      options.trace.failure = { reason: "user_inactive", step: "sign_in" }
      return resultErrorCreate(
        op,
        "The external identity could not authenticate this account.",
        "external-identities.unauthorized",
      )
    }
    userId = user.id
  } else {
    const email =
      options.identity.email === undefined
        ? resultErrorCreate(
            "externalIdentityCallback",
            "The external identity did not provide a verified email address.",
            "external-identities.invalid",
          )
        : userEmailNormalize(options.identity.email)
    if (!email.success || !options.identity.emailVerified) {
      // A failed secondary request that left the email unverified is the real cause.
      options.trace.failure = options.identity.emailFailure ?? { reason: "email_not_verified", step: "claims" }
      return resultErrorCreate(
        op,
        "The external identity did not provide a verified email address.",
        "external-identities.invalid",
      )
    }
    normalizedEmail = email.data
    const existingEmail = options.database
      .select({ id: userTable.id })
      .from(userTable)
      .where(and(eq(userTable.realmId, options.realmId), eq(userTable.email, email.data)))
      .get()
    if (existingEmail !== undefined) {
      const emailUser = options.database
        .select({ id: userTable.id, state: userTable.state })
        .from(userTable)
        .where(
          and(eq(userTable.realmId, options.realmId), eq(userTable.email, email.data), isNull(userTable.deletedAt)),
        )
        .get()
      if (emailUser?.state === "locked") {
        const expired = passwordLockoutExpired(options.database, {
          now: options.now,
          realmId: options.realmId,
          userId: emailUser.id,
        })
        if (!expired.success) return expired
        lockoutExpired = expired.data
      }
      const eligibleEmail = emailUser?.state === "active" || lockoutExpired ? emailUser : undefined
      const providerSupportsAutoLinking =
        provider.type === "google" ||
        provider.type === "github" ||
        provider.type === "microsoft" ||
        provider.type === "apple" ||
        provider.type === "oidc"
      if (eligibleEmail !== undefined && providerSupportsAutoLinking) {
        const policy = organizationLoginPolicyResolve({
          database: options.policyDatabase,
          executor: options.database,
          organizationId,
          realmId: options.realmId,
        })
        if (!policy.success) {
          options.trace.failure = { reason: "policy_rejected", step: "policy" }
          return resultErrorCreate(op, "The external identity policy is unavailable.", "external-identities.invalid")
        }
        if (policy.data.allowExternalIdentityAutoLinking && options.identity.emailVerified) {
          userId = eligibleEmail.id
          autoLinked = true
        }
      }
      if (!autoLinked) {
        options.trace.failure = {
          reason: eligibleEmail === undefined ? "user_inactive" : "email_taken",
          step: "sign_in",
        }
        return resultErrorCreate(
          op,
          "An account already exists for this email. Sign in and link this provider.",
          "external-identities.already-exists",
        )
      }
    } else {
      if (!provider.allowAccountCreation) {
        options.trace.failure = { reason: "account_creation_disabled", step: "sign_in" }
        return resultErrorCreate(
          op,
          "External account creation is disabled for this provider.",
          "external-identities.conflict",
        )
      }
      userId = uuidv7Create(options.runtime)
      const userName = externalIdentityUserNameCreate(options.database, options.realmId, options.identity, email.data)
      if (!userName.success) return userName
      const user = userRepositoryCreate(options.database).userCreate(
        {
          createdAt: options.now,
          deletedAt: null,
          email: email.data,
          emailVerifiedAt: options.now,
          id: userId,
          phoneNumber: null,
          phoneNumberVerifiedAt: null,
          realmId: options.realmId,
          registrationVerifiedAt: options.now,
          registrationVerificationMethod: "email",
          state: "active",
          updatedAt: options.now,
          userName: userName.data,
          version: 1,
        },
        {
          displayName: options.identity.displayName ?? null,
          firstName: options.identity.givenName ?? null,
          gender: null,
          realmId: options.realmId,
          lastName: options.identity.familyName ?? null,
          nickName: null,
          preferredLanguage: null,
          updatedAt: options.now,
          userId,
        },
      )
      if (!user.success) {
        options.trace.failure = { reason: "account_write_failed", step: "sign_in" }
        return resultErrorCreate(op, "The external account could not be created.", "external-identities.write-failed")
      }
      const userPayload = v.safeParse(userCreatedEventPayloadSchema, {
        emailVerified: true,
        phoneNumberVerified: false,
        registrationVerified: true,
        registrationVerificationMethod: "email",
        state: "active",
      })
      if (!userPayload.success)
        return resultErrorCreate(op, "The user event payload is invalid.", "external-identities.event-invalid")
      const userEvent = storageEventAppend(
        options.database,
        {
          actorId: null,
          aggregateId: userId,
          aggregateType: "user",
          aggregateVersion: 1,
          commandIndex: 0,
          correlationId: options.correlationId,
          eventType: userEventTypes.created,
          realmId: options.realmId,
          metadata: { auditSafe: true, source: "external_identities" },
          occurredAt: options.now,
          payload: userPayload.output,
        },
        options.runtime,
      )
      if (!userEvent.success) return userEvent
      // A new account joins the organization of this flow (stored at start) only while that
      // organization allows registration. Existing and linked accounts never gain a membership here.
      if (organizationId !== undefined) {
        const policy = organizationLoginPolicyResolve({
          database: options.policyDatabase,
          executor: options.database,
          organizationId,
          realmId: options.realmId,
        })
        if (!policy.success) {
          options.trace.failure = { reason: "policy_rejected", step: "policy" }
          return resultErrorCreate(op, "The external identity policy is unavailable.", "external-identities.invalid")
        }
        if (policy.data.allowRegistration) {
          const granted = organizationMembershipBaseGrant({
            commandIndex: 3,
            correlationId: options.correlationId,
            database: options.database,
            occurredAt: options.now,
            organizationId,
            realmId: options.realmId,
            runtime: options.runtime,
            userId,
          })
          if (!granted.success) {
            options.trace.failure = { reason: "account_write_failed", step: "sign_in" }
            return resultErrorCreate(
              op,
              "The external account could not be created.",
              "external-identities.write-failed",
            )
          }
        }
      }
    }
  }
  if (userId === undefined)
    return resultErrorCreate(op, "The external account could not be resolved.", "external-identities.invalid")
  const consumed = repository.externalIdentityOAuthTransactionConsume(options.transaction.id, options.now)
  if (!consumed.success) return consumed
  if (consumed.data === null) {
    options.trace.failure = { reason: "transaction_consumed", step: "transaction" }
    return resultErrorCreate(op, externalIdentityTransactionExpiryMessage, "external-identities.invalid")
  }
  if (lockoutExpired) {
    const unlocked = passwordLockoutExpiredUnlock(options.database, {
      correlationId: options.correlationId,
      now: options.now,
      realmId: options.realmId,
      runtime: options.runtime,
      source: "external_identities",
      userId,
    })
    if (!unlocked.success) return unlocked
  }
  if (identityRow === null) {
    const created = repository.externalIdentityCreate({
      createdAt: options.now,
      displayName: options.identity.displayName ?? null,
      email: autoLinked ? (normalizedEmail ?? null) : (options.identity.email ?? null),
      emailVerified: options.identity.emailVerified,
      externalSubject: options.identity.externalSubject,
      id: uuidv7Create(options.runtime),
      realmId: options.realmId,
      providerId: provider.id,
      updatedAt: options.now,
      userId,
      username: options.identity.username ?? null,
      version: 1,
    })
    if (!created.success) {
      options.trace.failure = { reason: "account_write_failed", step: "sign_in" }
      return resultErrorCreate(op, "The external identity could not be linked.", "external-identities.write-failed")
    }
    identityRow = created.data
    const identityPayload = v.safeParse(externalIdentityEventPayloadSchema, {
      action: autoLinked ? "linked" : "account_created",
      externalSubject: options.identity.externalSubject,
      identityId: identityRow.id,
      providerId: provider.id,
      providerType: provider.type,
      userId,
    })
    if (!identityPayload.success)
      return resultErrorCreate(
        op,
        "The external identity event payload is invalid.",
        "external-identities.event-invalid",
      )
    const identityEvent = autoLinked
      ? eventSecurityEventAppend(
          options.database,
          {
            actorId: null,
            aggregateId: identityRow.id,
            aggregateType: "external_identity",
            aggregateVersion: 1,
            commandIndex: 0,
            correlationId: options.correlationId,
            eventType: externalIdentityEventTypes.linked,
            realmId: options.realmId,
            metadata: { auditSafe: true, source: "external_identities" },
            occurredAt: options.now,
            payload: identityPayload.output,
            userSubjectId: userId,
          },
          options.runtime,
        )
      : storageEventAppend(
          options.database,
          {
            actorId: null,
            aggregateId: identityRow.id,
            aggregateType: "external_identity",
            aggregateVersion: 1,
            commandIndex: 0,
            correlationId: options.correlationId,
            eventType: externalIdentityEventTypes.accountCreated,
            realmId: options.realmId,
            metadata: { auditSafe: true, source: "external_identities" },
            occurredAt: options.now,
            payload: identityPayload.output,
          },
          options.runtime,
        )
    if (!identityEvent.success) return identityEvent
  }
  const authPayload = v.safeParse(externalIdentityEventPayloadSchema, {
    action: "authentication_succeeded",
    externalSubject: options.identity.externalSubject,
    identityId: identityRow.id,
    providerId: provider.id,
    providerType: provider.type,
    userId,
  })
  if (!authPayload.success)
    return resultErrorCreate(op, "The external identity event payload is invalid.", "external-identities.event-invalid")
  const authEvent = storageEventAppend(
    options.database,
    {
      actorId: null,
      aggregateId: options.transaction.id,
      aggregateType: "external_identity_oauth",
      aggregateVersion: consumed.data.version,
      commandIndex: 1,
      correlationId: options.correlationId,
      eventType: externalIdentityEventTypes.authenticationSucceeded,
      realmId: options.realmId,
      metadata: { auditSafe: true, source: "external_identities" },
      occurredAt: options.now,
      payload: authPayload.output,
    },
    options.runtime,
  )
  if (!authEvent.success) return authEvent
  const authenticationResult = mfaPrimaryAuthenticationComplete({
    actorId: null,
    deviceMetadata: options.deviceMetadata,
    executor: options.database,
    organizationId,
    policyDatabase: options.policyDatabase,
    realmId: options.realmId,
    primaryAuthenticationMethod: "external_identity",
    runtime: options.runtime,
    sessionCreate: () =>
      sessionIssue({
        actorId: null,
        assurance: "authenticated",
        authenticationMethod: "external_identity",
        commandIndex: 2,
        correlationId: options.correlationId,
        database: options.policyDatabase,
        deviceMetadata: options.deviceMetadata,
        executor: options.database,
        organizationId,
        realmId: options.realmId,
        runtime: options.runtime,
        userId,
      }),
    userId,
  })
  if (!authenticationResult.success) {
    options.trace.failure = { reason: "session_failed", step: "sign_in" }
    return authenticationResult
  }
  return resultCreate({
    authentication: { authenticatedAt: options.now, realmId: options.realmId, userId },
    identity: externalIdentityViewCreate(identityRow, provider.type),
    kind: "authenticated",
    ...authenticationResult.data,
  })
}

/** The provider of a flow as it is now, or why it can no longer complete that flow. */
function externalIdentityCallbackProviderRead(
  executor: Parameters<typeof externalIdentityRepositoryCreate>[0],
  transaction: ExternalIdentityOAuthTransactionRow,
): Result<
  | { readonly provider: ExternalIdentityProviderRow }
  | { readonly refusal: "provider_changed" | "provider_disabled" | "provider_missing" }
> {
  const provider = externalIdentityRepositoryCreate(executor).externalIdentityProviderGet(
    transaction.realmId,
    transaction.providerId,
  )
  if (!provider.success) return provider
  if (provider.data === null) return resultCreate({ refusal: "provider_missing" })
  if (!provider.data.enabled) return resultCreate({ refusal: "provider_disabled" })
  if (
    provider.data.redirectUri !== transaction.redirectUri ||
    (provider.data.organizationId !== null && provider.data.organizationId !== transaction.organizationId)
  )
    return resultCreate({ refusal: "provider_changed" })
  return resultCreate({ provider: provider.data })
}

function externalIdentityClaimsValidate(
  identity: ExternalIdentityProviderIdentity,
  providerType: string,
  nonceHash: string | null,
): boolean {
  if (identity.providerType !== providerType || identity.externalSubject.length === 0) return false
  if (nonceHash === null) return identity.nonce === undefined
  return identity.nonce !== undefined && externalIdentitySecretHashCreate(identity.nonce) === nonceHash
}

function externalIdentityUserNameCreate(
  database: Parameters<typeof externalIdentityRepositoryCreate>[0],
  realmId: string,
  identity: ExternalIdentityProviderIdentity,
  email: string,
): Result<string> {
  const base = userNameNormalize(identity.username ?? email.split("@", 1)[0] ?? "external-user")
  if (!base.success) return base
  let candidate = base.data.slice(0, 128)
  for (let suffix = 1; suffix <= 1000; suffix += 1) {
    const existing = database
      .select({ id: userTable.id })
      .from(userTable)
      .where(and(eq(userTable.realmId, realmId), eq(userTable.userName, candidate)))
      .get()
    if (existing === undefined) return resultCreate(candidate)
    const ending = `-${suffix}`
    candidate = `${base.data.slice(0, 128 - ending.length)}${ending}`
  }
  return resultErrorCreate(
    "externalIdentityCallback",
    "The external account name could not be allocated.",
    "external-identities.write-failed",
  )
}
