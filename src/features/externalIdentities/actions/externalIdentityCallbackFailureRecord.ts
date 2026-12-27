import * as v from "valibot"
import { uuidv7Create } from "../../../platform/ids/uuidv7Create.js"
import type { runtimeCreate } from "../../../platform/runtime/runtimeCreate.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { storageEventAppend } from "../../../platform/storage/storageEventAppend.js"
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

/**
 * Writes the cause of a failed callback to the server log and, when the state belongs to a stored
 * OAuth transaction, to the event store. Request values are only recorded once they match stored
 * rows, so unauthenticated callers cannot inject text or grow the event table with made-up states.
 * Call outside any sign-in transaction. Recording never fails the request.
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
    const correlationId = options.correlationId ?? uuidv7Create(runtime)
    const details = {
      ...(transaction === null && providerRow === null ? {} : { providerId, realmId }),
      ...(providerRow === null ? {} : { providerType: providerRow.type }),
      ...options.failure,
    }
    console.warn({ event: "authworks.external_identity.authentication_failed", correlationId, ...details })
    if (transaction === null) return
    const { realmId: _realmId, ...payloadDetails } = details
    const payload = v.safeParse(externalIdentityEventPayloadSchema, {
      action: "authentication_failed",
      ...payloadDetails,
    })
    const appended = payload.success
      ? storageEventAppend(
          options.database.db,
          {
            actorId: null,
            aggregateId: transaction.id,
            aggregateType: "external_identity_oauth",
            aggregateVersion: transaction.version + 1,
            commandIndex: 0,
            correlationId,
            eventType: externalIdentityEventTypes.authenticationFailed,
            metadata: { auditSafe: true, source: "external_identities" },
            occurredAt: runtime.now(),
            payload: payload.output,
            realmId: transaction.realmId,
          },
          runtime,
        )
      : undefined
    if (!appended?.success) console.error("The external identity failure event could not be recorded.")
  } catch (_error) {
    console.error("The external identity failure could not be recorded.")
  }
}
