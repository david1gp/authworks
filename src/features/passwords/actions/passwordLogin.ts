import { and, eq } from "drizzle-orm"
import * as v from "valibot"
import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate as resultErrorCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { uuidv7Create } from "../../../platform/ids/uuidv7Create.js"
import { otpLockoutRepositoryCreate } from "../../../platform/lockout/otpLockoutRepositoryCreate.js"
import { runtimeCreate } from "../../../platform/runtime/runtimeCreate.js"
import type { Secret } from "../../../platform/secrets/Secret.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { storageEventAppend } from "../../../platform/storage/storageEventAppend.js"
import { storageTransactionRun } from "../../../platform/storage/storageTransactionRun.js"
import { eventSecurityEventAppend } from "../../events/server/eventSecurityEventAppend.js"
import { mfaPrimaryAuthenticationComplete } from "../../mfa/actions/mfaPrimaryAuthenticationComplete.js"
import { organizationLoginPolicyEnforce } from "../../organizations/actions/organizationLoginPolicyEnforce.js"
import { organizationLoginContextResolve } from "../../organizations/server/organizationLoginContextResolve.js"
import { realmGet } from "../../realms/actions/realmGet.js"
import type { RealmSystemContext } from "../../realms/domain/realmSystemContext.js"
import type { RealmTenantContext } from "../../realms/domain/realmTenantContext.js"
import type { SessionDeviceMetadata } from "../../sessions/public/sessionDeviceMetadataSchema.js"
import { userEventTypes } from "../../users/events/userEventTypes.js"
import { userStateChangedEventPayloadSchema } from "../../users/events/userStateChangedEventPayloadSchema.js"
import { userTable } from "../../users/persistence/userTable.js"
import { passwordDummyHash } from "../domain/passwordDummyHash.js"
import { passwordHashVerify } from "../domain/passwordHashVerify.js"
import { passwordIdentifierNormalize } from "../domain/passwordIdentifierNormalize.js"
import { passwordLoginRegistrationVerified } from "../domain/passwordLoginRegistrationVerified.js"
import { passwordMaxAgeExpired } from "../domain/passwordMaxAgeExpired.js"
import { passwordPolicyResolve } from "../domain/passwordPolicyResolve.js"
import type { PasswordSessionCreate } from "../domain/passwordSessionCreate.js"
import { passwordEventTypes } from "../events/passwordEventTypes.js"
import { passwordLoginSucceededEventPayloadSchema } from "../events/passwordLoginSucceededEventPayloadSchema.js"
import { passwordUnlockedEventPayloadSchema } from "../events/passwordUnlockedEventPayloadSchema.js"
import { passwordRepositoryCreate } from "../persistence/passwordRepositoryCreate.js"
import { type PasswordLoginRequest, passwordLoginRequestSchema } from "../public/passwordLoginRequestSchema.js"
import type { PasswordLoginResponse } from "../public/passwordLoginResponseSchema.js"
import { passwordLockoutExpired } from "../server/passwordLockoutExpired.js"
import { passwordLoginGateResolve } from "../server/passwordLoginGateResolve.js"
import { passwordLoginFailureRecord } from "./passwordLoginFailureRecord.js"
import { passwordLoginRateLimitConsume } from "./passwordLoginRateLimitConsume.js"
import { passwordLoginRegistrationRejectionRecord } from "./passwordLoginRegistrationRejectionRecord.js"

type PasswordLoginOptions = {
  readonly context: RealmSystemContext | RealmTenantContext
  readonly clientIp?: string
  readonly database: StorageDatabase
  readonly input: PasswordLoginRequest
  readonly rateLimitSecret?: Secret | string
  readonly realmId: string
  readonly organizationId?: string
  readonly runtime?: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
  readonly correlationId?: string
  readonly deviceMetadata?: SessionDeviceMetadata
  readonly sessionCreate?: PasswordSessionCreate
}

export function passwordLogin(options: PasswordLoginOptions): Result<PasswordLoginResponse> {
  const op = "passwordLogin"
  if (options.context === undefined || options.context === null)
    return resultErrorCreate(op, "A tenant context is required.", "passwords.tenant-required")
  if (options.context.kind === "tenant" && options.context.realmId !== options.realmId)
    return resultErrorCreate(op, "The login is not available in this tenant context.", "passwords.tenant-mismatch")
  const parsed = v.safeParse(passwordLoginRequestSchema, options.input)
  if (!parsed.success) return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
  const identifier = passwordIdentifierNormalize(parsed.output.identifier)
  if (!identifier.success) {
    passwordHashVerify(parsed.output.password, passwordDummyHash)
    return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
  }
  if (options.rateLimitSecret !== undefined) {
    const rateLimitRuntime = options.runtime ?? options.database.runtime
    const rateLimitNow = rateLimitRuntime.now()
    if (!Number.isSafeInteger(rateLimitNow) || rateLimitNow < 0)
      return resultErrorCreate(op, "The login timestamp is invalid.", "passwords.invalid-timestamp")
    const limited = storageTransactionRun(options.database, (transaction) =>
      passwordLoginRateLimitConsume(transaction, {
        clientIp: options.clientIp ?? "unknown",
        identifier: identifier.data,
        now: rateLimitNow,
        operation: "login",
        rateLimitSecret: options.rateLimitSecret,
        realmId: options.realmId,
      }),
    )
    if (!limited.success) return limited
    if (!limited.data.allowed) {
      passwordHashVerify(parsed.output.password, passwordDummyHash)
      return resultErrorCreate(op, "Too many login requests.", "passwords.rate-limited", {
        retryAfterSeconds: Math.max(1, Math.ceil((limited.data.retryAt - rateLimitNow) / 1_000)),
      })
    }
  }
  const realm = realmGet({ context: options.context, database: options.database, realmId: options.realmId })
  if (!realm.success) return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
  if (realm.data.realm.status !== "active") {
    passwordHashVerify(parsed.output.password, passwordDummyHash)
    return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
  }
  if (
    options.organizationId !== undefined &&
    parsed.output.organizationId !== undefined &&
    options.organizationId !== parsed.output.organizationId
  ) {
    passwordHashVerify(parsed.output.password, passwordDummyHash)
    return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
  }
  const loginContext = organizationLoginContextResolve({
    executor: options.database.db,
    organizationId: options.organizationId ?? parsed.output.organizationId,
    realmId: options.realmId,
  })
  if (!loginContext.success) {
    passwordHashVerify(parsed.output.password, passwordDummyHash)
    return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
  }
  const organizationId = loginContext.data.organizationId
  const policy = organizationLoginPolicyEnforce({
    database: options.database,
    realmId: options.realmId,
    method: "password",
    organizationId,
  })
  if (!policy.success) {
    passwordHashVerify(parsed.output.password, passwordDummyHash)
    return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
  }
  const repository = passwordRepositoryCreate(options.database.db)
  const user = repository.passwordUserFindByVerifiedIdentifier(options.realmId, identifier.data)
  if (!user.success) return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
  if (user.data === null) {
    passwordHashVerify(parsed.output.password, passwordDummyHash)
    return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
  }
  const userRow = user.data
  const credential = repository.passwordCredentialGet(options.realmId, userRow.id)
  if (!credential.success) {
    passwordHashVerify(parsed.output.password, passwordDummyHash)
    return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
  }
  const verified = passwordHashVerify(parsed.output.password, credential.data?.hash ?? passwordDummyHash)
  const runtime = options.runtime ?? options.database.runtime
  const now = runtime.now()
  if (!Number.isSafeInteger(now) || now < 0)
    return resultErrorCreate(op, "The login timestamp is invalid.", "passwords.invalid-timestamp")
  const resolved = passwordPolicyResolve({
    executor: options.database.db,
    ...(organizationId === undefined ? {} : { organizationId }),
    realmId: options.realmId,
  })
  if (!resolved.success) return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
  const passwordPolicy = resolved.data
  const correlationId = options.correlationId ?? uuidv7Create(runtime)
  // Rejections that do not depend on the password are answered before it is looked at again.
  const gate = passwordLoginGateResolve(options.database.db, { now, realmId: options.realmId, user: userRow })
  if (!gate.success) return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
  if (gate.data === "not_verified")
    // The response ignores the outcome of the record.
    passwordLoginRegistrationRejectionRecord({
      actorId: options.context.actorId,
      correlationId,
      database: options.database,
      now,
      policy: passwordPolicy,
      realmId: options.realmId,
      runtime,
      userId: userRow.id,
    })
  if (gate.data !== "open") return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
  if (!verified.success || !verified.data)
    return passwordLoginFailureRecord(options, userRow.id, "invalid_credentials", organizationId)

  const authenticated = storageTransactionRun<PasswordLoginResponse>(options.database, (transaction) => {
    const currentRepository = passwordRepositoryCreate(transaction)
    const current = currentRepository.passwordUserGet(options.realmId, userRow.id)
    if (!current.success || current.data === null)
      return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
    const currentUser = current.data
    const currentCredential = currentRepository.passwordCredentialGet(options.realmId, current.data.id)
    if (!currentCredential.success || currentCredential.data === null)
      return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
    const currentVerified = passwordHashVerify(parsed.output.password, currentCredential.data.hash)
    if (!currentVerified.success || !currentVerified.data)
      return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
    const currentLockout = currentRepository.passwordLockoutGet(options.realmId, current.data.id)
    if (!currentLockout.success) return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
    if (current.data.state === "locked") {
      const expired = passwordLockoutExpired(transaction, { now, realmId: options.realmId, userId: current.data.id })
      if (!expired.success || !expired.data)
        return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
    }
    const currentOtpLockout = otpLockoutRepositoryCreate(transaction).otpLockoutGet(options.realmId, current.data.id)
    if (!currentOtpLockout.success)
      return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
    const otpLockedUntil = currentOtpLockout.data?.lockedUntil
    if (otpLockedUntil !== null && otpLockedUntil !== undefined && otpLockedUntil > now)
      return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
    let userVersion = current.data.version
    let userUnlocked = false
    if (current.data.state === "locked") {
      const unlocked = transaction
        .update(userTable)
        .set({ state: "active", updatedAt: now, version: current.data.version + 1 })
        .where(and(eq(userTable.id, current.data.id), eq(userTable.realmId, options.realmId)))
        .returning()
        .get()
      if (unlocked === undefined) return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
      userVersion = unlocked.version
      const unlockedPayload = v.safeParse(userStateChangedEventPayloadSchema, { from: "locked", to: "active" })
      if (!unlockedPayload.success)
        return resultErrorCreate(op, "The unlock event payload is invalid.", "passwords.event-invalid")
      const unlockedEvent = storageEventAppend(
        transaction,
        {
          actorId: options.context.actorId,
          aggregateId: current.data.id,
          aggregateType: "user",
          aggregateVersion: userVersion,
          commandIndex: 0,
          correlationId,
          eventType: userEventTypes.stateChanged,
          realmId: options.realmId,
          metadata: { auditSafe: true, source: "passwords" },
          occurredAt: now,
          payload: unlockedPayload.output,
        },
        runtime,
      )
      if (!unlockedEvent.success) return unlockedEvent
      userUnlocked = true
    }
    if (current.data.state !== "active" && current.data.state !== "locked")
      return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
    if (!passwordLoginRegistrationVerified(current.data))
      return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
    const lockoutVersion = (currentLockout.data?.version ?? 0) + 1
    const lockout = currentRepository.passwordLockoutSet({
      failedAttempts: 0,
      realmId: options.realmId,
      lockedUntil: null,
      updatedAt: now,
      userId: currentUser.id,
      version: lockoutVersion,
    })
    if (!lockout.success) return lockout
    if (currentOtpLockout.data !== null) {
      const otpReset = otpLockoutRepositoryCreate(transaction).otpLockoutSet({
        failedAttempts: 0,
        lockedUntil: null,
        realmId: options.realmId,
        updatedAt: now,
        userId: currentUser.id,
        version: currentOtpLockout.data.version + 1,
      })
      if (!otpReset.success) return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
    }
    const eventVersion = currentRepository.passwordEventVersionGet(options.realmId, current.data.id)
    if (!eventVersion.success) return resultErrorCreate(op, "The credentials are invalid.", "passwords.unauthorized")
    if (userUnlocked) {
      const unlockedPayload = v.safeParse(passwordUnlockedEventPayloadSchema, { unlockedAt: now })
      if (!unlockedPayload.success)
        return resultErrorCreate(op, "The unlock event payload is invalid.", "passwords.event-invalid")
      const unlockedEvent = eventSecurityEventAppend(
        transaction,
        {
          actorId: options.context.actorId,
          aggregateId: current.data.id,
          aggregateType: "password",
          aggregateVersion: eventVersion.data + 1,
          commandIndex: 0,
          correlationId,
          eventType: passwordEventTypes.unlocked,
          realmId: options.realmId,
          metadata: { auditSafe: true, source: "passwords" },
          occurredAt: now,
          payload: unlockedPayload.output,
          userSubjectId: current.data.id,
        },
        runtime,
      )
      if (!unlockedEvent.success) return unlockedEvent
    }
    const payload = v.safeParse(passwordLoginSucceededEventPayloadSchema, { authenticated: true })
    if (!payload.success) return resultErrorCreate(op, "The login event payload is invalid.", "passwords.event-invalid")
    const event = eventSecurityEventAppend(
      transaction,
      {
        actorId: options.context.actorId,
        aggregateId: current.data.id,
        aggregateType: "password",
        aggregateVersion: eventVersion.data + (userUnlocked ? 2 : 1),
        commandIndex: userUnlocked ? 1 : 0,
        correlationId,
        eventType: passwordEventTypes.loginSucceeded,
        realmId: options.realmId,
        metadata: { auditSafe: true, source: "passwords" },
        occurredAt: now,
        payload: payload.output,
        userSubjectId: current.data.id,
      },
      runtime,
    )
    if (!event.success) return event
    const authentication = {
      authenticatedAt: now,
      realmId: options.realmId,
      userId: currentUser.id,
    }
    if (
      currentCredential.data.passwordChangeRequired === 1 ||
      passwordMaxAgeExpired(currentCredential.data.changedAt, passwordPolicy.maxAgeDays, now)
    )
      return resultCreate({ authentication, passwordChangeRequired: true as const })
    const authenticationResult = mfaPrimaryAuthenticationComplete({
      actorId: options.context.actorId,
      deviceMetadata: options.deviceMetadata,
      executor: transaction,
      organizationId,
      policyDatabase: options.database,
      realmId: options.realmId,
      primaryAuthenticationMethod: "password",
      runtime,
      sessionCreate:
        options.sessionCreate === undefined
          ? undefined
          : () =>
              options.sessionCreate!(
                {
                  authenticatedAt: now,
                  realmId: options.realmId,
                  userId: currentUser.id,
                },
                {
                  actorId: options.context.actorId,
                  commandIndex: userVersion === currentUser.version ? 1 : 2,
                  correlationId,
                  database: options.database,
                  deviceMetadata: options.deviceMetadata,
                  executor: transaction,
                  organizationId,
                  runtime,
                },
              ),
      userId: currentUser.id,
    })
    if (!authenticationResult.success) return authenticationResult
    return resultCreate({ authentication, ...authenticationResult.data })
  })
  return authenticated
}
