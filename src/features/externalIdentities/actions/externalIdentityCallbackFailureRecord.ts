import * as v from "valibot"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCreate } from "../../../platform/errors/resultErrorCreate.js"
import { uuidv7Create } from "../../../platform/ids/uuidv7Create.js"
import type { runtimeCreate } from "../../../platform/runtime/runtimeCreate.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { storageEventAppend } from "../../../platform/storage/storageEventAppend.js"
import { storageTransactionRun } from "../../../platform/storage/storageTransactionRun.js"
import { externalIdentityCallbackFailureLogAllow } from "../domain/externalIdentityCallbackFailureLogAllow.js"
import type { ExternalIdentityCallbackFailure } from "../domain/externalIdentityCallbackFailureSchema.js"
import { externalIdentitySecretHashCreate } from "../domain/externalIdentitySecretHashCreate.js"
import { externalIdentityEventPayloadSchema } from "../events/externalIdentityEventPayloadSchema.js"
import { externalIdentityEventTypes } from "../events/externalIdentityEventTypes.js"
import { externalIdentityRepositoryCreate } from "../persistence/externalIdentityRepositoryCreate.js"

type ExternalIdentityCallbackFailureRecordOptions = {
  readonly correlationId?: string
  readonly database: StorageDatabase
  readonly failure: ExternalIdentityCallbackFailure
  readonly providerId?: string
  readonly realmId?: string
  readonly runtime?: Pick<ReturnType<typeof runtimeCreate>, "now" | "randomBytes">
  readonly state?: string
}

/** These describe a request that does not fit a pending transaction, so they never become events. */
const logOnlyReasons: readonly ExternalIdentityCallbackFailure["reason"][] = [
  "tenant_mismatch",
  "transaction_consumed",
  "transaction_expired",
  "transaction_mismatch",
]

/**
 * Writes the cause of a failed callback to the server log and, for the first failure of a pending stored
 * OAuth transaction, to the event store. Request values are only recorded once they match stored rows, so
 * unauthenticated callers cannot inject text, and neither made-up states nor repeats can grow the event
 * table. Log lines without a new event are rate limited. Call outside any sign-in transaction.
 * Recording never fails the request.
 */
export function externalIdentityCallbackFailureRecord(options: ExternalIdentityCallbackFailureRecordOptions): void {
  try {
    const repository = externalIdentityRepositoryCreate(options.database.db)
    const stateHash = options.state ? externalIdentitySecretHashCreate(options.state) : undefined
    const found =
      stateHash === undefined || options.realmId === undefined
        ? undefined
        : repository.externalIdentityOAuthTransactionGetByState(options.realmId, stateHash)
    const transaction = found?.success ? found.data : null
    const providerId = transaction?.providerId ?? options.providerId
    const realmId = transaction?.realmId ?? options.realmId
    const provider =
      providerId === undefined || realmId === undefined
        ? undefined
        : repository.externalIdentityProviderGet(realmId, providerId)
    const providerRow = provider?.success ? provider.data : null
    const runtime = options.runtime ?? options.database.runtime
    const now = runtime.now()
    const correlationId = options.correlationId ?? uuidv7Create(runtime)
    const details = {
      ...(transaction === null && providerRow === null ? {} : { providerId, realmId }),
      ...(providerRow === null ? {} : { providerType: providerRow.type }),
      ...options.failure,
    }
    let recorded = false
    if (transaction !== null && !logOnlyReasons.includes(options.failure.reason)) {
      const { realmId: _realmId, ...payloadDetails } = details
      const appended = storageTransactionRun(options.database, (executor) => {
        const claimed = externalIdentityRepositoryCreate(executor).externalIdentityOAuthTransactionFailureClaim(
          transaction.id,
          options.providerId ?? transaction.providerId,
          now,
        )
        if (!claimed.success) return claimed
        if (claimed.data === null) return resultCreate(false)
        const payload = v.safeParse(externalIdentityEventPayloadSchema, {
          action: "authentication_failed",
          ...payloadDetails,
        })
        if (!payload.success)
          return resultErrorCreate("externalIdentityCallbackFailureRecord", "The event payload is invalid.")
        const event = storageEventAppend(
          executor,
          {
            actorId: null,
            aggregateId: transaction.id,
            aggregateType: "external_identity_oauth",
            aggregateVersion: claimed.data.version,
            commandIndex: 0,
            correlationId,
            eventType: externalIdentityEventTypes.authenticationFailed,
            metadata: { auditSafe: true, source: "external_identities" },
            occurredAt: now,
            payload: payload.output,
            realmId: transaction.realmId,
          },
          runtime,
        )
        if (!event.success) return event
        return resultCreate(true)
      })
      if (appended.success) recorded = appended.data
      else console.error("The external identity failure event could not be recorded.")
    }
    // A recorded event is bounded by the number of started sign-ins; everything else is caller controlled.
    const allowance = recorded
      ? { allowed: true, suppressedCount: 0 }
      : externalIdentityCallbackFailureLogAllow(options.database, {
          bucket: transaction === null ? "unmatched" : "matched",
          now,
        })
    if (!allowance.allowed) return
    console.warn({
      event: "authworks.external_identity.authentication_failed",
      correlationId,
      ...details,
      ...(allowance.suppressedCount === 0 ? {} : { suppressedCount: allowance.suppressedCount }),
    })
  } catch (_error) {
    console.error("The external identity failure could not be recorded.")
  }
}
