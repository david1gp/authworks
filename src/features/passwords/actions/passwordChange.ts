import * as v from "valibot"
import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate as resultErrorCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { uuidv7Create } from "../../../platform/ids/uuidv7Create.js"
import { runtimeCreate } from "../../../platform/runtime/runtimeCreate.js"
import type { Secret } from "../../../platform/secrets/Secret.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { storageTransactionRun } from "../../../platform/storage/storageTransactionRun.js"
import { eventSecurityEventAppend } from "../../events/server/eventSecurityEventAppend.js"
import { organizationLoginPolicyEnforce } from "../../organizations/actions/organizationLoginPolicyEnforce.js"
import { realmGet } from "../../realms/actions/realmGet.js"
import type { RealmSystemContext } from "../../realms/domain/realmSystemContext.js"
import type { RealmTenantContext } from "../../realms/domain/realmTenantContext.js"
import { passwordDummyHash } from "../domain/passwordDummyHash.js"
import { passwordHashCreate } from "../domain/passwordHashCreate.js"
import { passwordHashVerify } from "../domain/passwordHashVerify.js"
import { passwordPolicyCheck } from "../domain/passwordPolicyCheck.js"
import { passwordPolicyResolve } from "../domain/passwordPolicyResolve.js"
import { passwordCredentialChangedEventPayloadSchema } from "../events/passwordCredentialChangedEventPayloadSchema.js"
import { passwordEventTypes } from "../events/passwordEventTypes.js"
import { passwordRepositoryCreate } from "../persistence/passwordRepositoryCreate.js"
import type { PasswordChangeResponse } from "../public/passwordChangeResponseSchema.js"
import { passwordLoginFailureRecord } from "./passwordLoginFailureRecord.js"
import { passwordLoginRateLimitConsume } from "./passwordLoginRateLimitConsume.js"

const passwordChangeInputSchema = v.strictObject({
  currentPassword: v.optional(v.pipe(v.string(), v.minLength(1), v.maxLength(1024))),
  newPassword: v.pipe(v.string(), v.minLength(1), v.maxLength(1024)),
})

type PasswordChangeOptions = {
  readonly context: RealmSystemContext | RealmTenantContext
  readonly database: StorageDatabase
  readonly input: { readonly currentPassword?: string; readonly newPassword: string } & Record<string, unknown>
  readonly realmId: string
  readonly organizationId?: string
  readonly userId: string
  readonly runtime?: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
  readonly correlationId?: string
  readonly allowInitialSet?: boolean
  /**
   * Guess protection for callers that are not authenticated by a session (the login UI's forced password change).
   * When set, `currentPassword` verification behaves like password login: the shared login IP bucket is consumed
   * before verification (skipped without a rate limit secret, as in login), wrong guesses count as failed attempts and
   * can lock the user, and every refusal is the same indistinguishable `passwords.unauthorized` error.
   * The session-authenticated `/me/password` path leaves this unset: the caller already proved possession of a
   * session, so no IP limiter applies, and it keeps its existing semantics.
   */
  readonly guessProtection?: {
    readonly clientIp: string
    readonly rateLimitSecret?: Secret | string
  }
}

export function passwordChange(options: PasswordChangeOptions): Result<PasswordChangeResponse> {
  const op = "passwordChange"
  if (options.context === undefined || options.context === null)
    return resultErrorCreate(op, "A tenant context is required.", "passwords.tenant-required")
  if (options.context.kind === "tenant" && options.context.realmId !== options.realmId)
    return resultErrorCreate(op, "The password is not available in this tenant context.", "passwords.tenant-mismatch")
  const parsed = v.safeParse(passwordChangeInputSchema, options.input)
  if (!parsed.success) return resultErrorCreate(op, "The password change request is invalid.", "passwords.invalid")
  const guarded = options.guessProtection !== undefined
  const unauthorizedCreate = (): Result<never> => {
    if (guarded && parsed.output.currentPassword !== undefined)
      passwordHashVerify(parsed.output.currentPassword, passwordDummyHash)
    return resultErrorCreate(op, "The current password is invalid.", "passwords.unauthorized")
  }
  if (options.guessProtection?.rateLimitSecret !== undefined) {
    const rateLimitRuntime = options.runtime ?? options.database.runtime
    const rateLimitNow = rateLimitRuntime.now()
    if (!Number.isSafeInteger(rateLimitNow) || rateLimitNow < 0)
      return resultErrorCreate(op, "The password timestamp is invalid.", "passwords.invalid-timestamp")
    const limited = storageTransactionRun(options.database, (transaction) =>
      passwordLoginRateLimitConsume(transaction, {
        clientIp: options.guessProtection?.clientIp ?? "unknown",
        // Shares the login IP bucket (operation "login"); the identifier bucket is namespaced away from login names.
        identifier: `password-change:${options.userId}`,
        now: rateLimitNow,
        operation: "login",
        rateLimitSecret: options.guessProtection?.rateLimitSecret,
        realmId: options.realmId,
      }),
    )
    if (!limited.success) return limited
    if (!limited.data.allowed) {
      passwordHashVerify(parsed.output.currentPassword ?? "", passwordDummyHash)
      return resultErrorCreate(op, "Too many login requests.", "passwords.rate-limited", {
        retryAfterSeconds: Math.max(1, Math.ceil((limited.data.retryAt - rateLimitNow) / 1_000)),
      })
    }
  }
  const realm = realmGet({ context: options.context, database: options.database, realmId: options.realmId })
  if (!realm.success) return unauthorizedCreate()
  if (realm.data.realm.status !== "active") return unauthorizedCreate()
  const loginPolicy = organizationLoginPolicyEnforce({
    database: options.database,
    method: "password",
    organizationId: options.organizationId,
    realmId: options.realmId,
  })
  if (!loginPolicy.success) {
    if (guarded) return unauthorizedCreate()
    return resultErrorCreate(op, "Password changes are disabled for this organization.", "passwords.forbidden")
  }
  const repository = passwordRepositoryCreate(options.database.db)
  const credential = repository.passwordCredentialGet(options.realmId, options.userId)
  if (!credential.success)
    return resultErrorCreate(op, "The password change could not be completed.", "passwords.write-failed")
  if (credential.data === null) {
    if (options.allowInitialSet !== true) return unauthorizedCreate()
  } else {
    if (parsed.output.currentPassword === undefined) return unauthorizedCreate()
    const current = passwordHashVerify(parsed.output.currentPassword, credential.data.hash)
    if (!current.success || !current.data) {
      if (!guarded) return resultErrorCreate(op, "The current password is invalid.", "passwords.unauthorized")
      const recorded = passwordLoginFailureRecord(
        {
          context: options.context,
          correlationId: options.correlationId,
          database: options.database,
          realmId: options.realmId,
          runtime: options.runtime,
        },
        options.userId,
        "invalid_credentials",
        options.organizationId,
      )
      // Storage failures surface as-is; every credential refusal is the generic unauthorized error.
      if (!recorded.success && recorded.code !== "passwords.unauthorized") return recorded
      return resultErrorCreate(op, "The current password is invalid.", "passwords.unauthorized")
    }
  }
  const resolved = passwordPolicyResolve({ executor: options.database.db, realmId: options.realmId })
  if (!resolved.success)
    return resultErrorCreate(op, "The password change could not be completed.", "passwords.write-failed")
  const checked = passwordPolicyCheck(parsed.output.newPassword, resolved.data)
  if (!checked.success) return checked
  const hash = passwordHashCreate(parsed.output.newPassword, options.runtime ?? options.database.runtime)
  if (!hash.success) return hash
  const runtime = options.runtime ?? options.database.runtime
  const now = runtime.now()
  if (!Number.isSafeInteger(now) || now < 0)
    return resultErrorCreate(op, "The password timestamp is invalid.", "passwords.invalid-timestamp")
  const correlationId = options.correlationId ?? uuidv7Create(runtime)
  const currentPassword = parsed.output.currentPassword

  return storageTransactionRun(options.database, (transaction) => {
    const txRepository = passwordRepositoryCreate(transaction)
    const user = txRepository.passwordUserGet(options.realmId, options.userId)
    if (!user.success || user.data === null || user.data.state === "deleted" || user.data.state === "locked")
      return resultErrorCreate(op, "The current password is invalid.", "passwords.unauthorized")
    const lockoutCurrent = txRepository.passwordLockoutGet(options.realmId, options.userId)
    if (!lockoutCurrent.success)
      return resultErrorCreate(op, "The password change could not be completed.", "passwords.write-failed")
    if (lockoutCurrent.data?.lockedUntil !== null && (lockoutCurrent.data?.lockedUntil ?? 0) > now)
      return resultErrorCreate(op, "The current password is invalid.", "passwords.unauthorized")
    const existing = txRepository.passwordCredentialGet(options.realmId, options.userId)
    if (!existing.success)
      return resultErrorCreate(op, "The password change could not be completed.", "passwords.write-failed")
    if (existing.data === null) {
      if (options.allowInitialSet !== true)
        return resultErrorCreate(op, "The current password is invalid.", "passwords.unauthorized")
      const created = txRepository.passwordCredentialCreate({
        changedAt: now,
        createdAt: now,
        hash: hash.data,
        passwordChangeRequired: 0,
        realmId: options.realmId,
        userId: options.userId,
        version: 1,
      })
      if (!created.success || created.data === null)
        return resultErrorCreate(op, "The password change could not be completed.", "passwords.write-failed")
    } else {
      if (currentPassword === undefined)
        return resultErrorCreate(op, "The current password is invalid.", "passwords.unauthorized")
      const currentCheck = passwordHashVerify(currentPassword, existing.data.hash)
      if (!currentCheck.success || !currentCheck.data)
        return resultErrorCreate(op, "The current password is invalid.", "passwords.unauthorized")
      const updated = txRepository.passwordCredentialUpdate(options.realmId, options.userId, {
        changedAt: now,
        hash: hash.data,
        passwordChangeRequired: 0,
        version: existing.data.version + 1,
      })
      if (!updated.success || updated.data === null)
        return resultErrorCreate(op, "The password change could not be completed.", "passwords.write-failed")
    }
    const lockout = txRepository.passwordLockoutGet(options.realmId, options.userId)
    if (!lockout.success)
      return resultErrorCreate(op, "The password change could not be completed.", "passwords.write-failed")
    const reset = txRepository.passwordLockoutSet({
      failedAttempts: 0,
      realmId: options.realmId,
      lockedUntil: null,
      updatedAt: now,
      userId: options.userId,
      version: (lockout.data?.version ?? 0) + 1,
    })
    if (!reset.success) return reset
    const eventVersion = txRepository.passwordEventVersionGet(options.realmId, options.userId)
    if (!eventVersion.success)
      return resultErrorCreate(op, "The password change event version is invalid.", "passwords.invalid")
    const payload = v.safeParse(passwordCredentialChangedEventPayloadSchema, { reason: "change" })
    if (!payload.success)
      return resultErrorCreate(op, "The password event payload is invalid.", "passwords.event-invalid")
    const event = eventSecurityEventAppend(
      transaction,
      {
        actorId: options.context.actorId,
        aggregateId: options.userId,
        aggregateType: "password",
        aggregateVersion: eventVersion.data + 1,
        commandIndex: 0,
        correlationId,
        eventType: passwordEventTypes.credentialChanged,
        realmId: options.realmId,
        metadata: { auditSafe: true, source: "passwords" },
        occurredAt: now,
        payload: payload.output,
        userSubjectId: options.userId,
      },
      runtime,
    )
    if (!event.success) return event
    return resultCreate({ changed: true })
  })
}
