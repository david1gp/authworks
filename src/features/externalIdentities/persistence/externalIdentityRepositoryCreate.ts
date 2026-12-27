import { and, asc, desc, eq, gt, isNull, sql } from "drizzle-orm"
import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate as resultErrorCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { storageEventTable } from "../../../platform/storage/storageEventTable.js"
import type { StorageExecutor } from "../../../platform/storage/storageSchema.js"
import {
  type ExternalIdentityOAuthTransactionRow,
  externalIdentityOAuthTransactionTable,
} from "./externalIdentityOAuthTransactionTable.js"
import { type ExternalIdentityProviderRow, externalIdentityProviderTable } from "./externalIdentityProviderTable.js"
import { type ExternalIdentityRow, externalIdentityTable } from "./externalIdentityTable.js"

export function externalIdentityRepositoryCreate(database: StorageExecutor) {
  return {
    externalIdentityCreate(input: typeof externalIdentityTable.$inferInsert): Result<ExternalIdentityRow> {
      try {
        const row = database.insert(externalIdentityTable).values(input).returning().get()
        if (row === undefined)
          return resultErrorCreate(
            "externalIdentityCreate",
            "The external identity could not be created.",
            "external-identities.write-failed",
          )
        return resultCreate(row)
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityCreate",
          "The external identity could not be created.",
          "external-identities.write-failed",
        )
      }
    },

    externalIdentityUpdate(
      realmId: string,
      identityId: string,
      input: Partial<typeof externalIdentityTable.$inferInsert>,
    ): Result<ExternalIdentityRow | null> {
      try {
        return resultCreate(
          database
            .update(externalIdentityTable)
            .set(input)
            .where(and(eq(externalIdentityTable.realmId, realmId), eq(externalIdentityTable.id, identityId)))
            .returning()
            .get() ?? null,
        )
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityUpdate",
          "The external identity could not be updated.",
          "external-identities.write-failed",
        )
      }
    },

    externalIdentityDelete(
      realmId: string,
      userId: string,
      providerId: string,
      externalSubject: string,
    ): Result<ExternalIdentityRow | null> {
      try {
        return resultCreate(
          database
            .delete(externalIdentityTable)
            .where(
              and(
                eq(externalIdentityTable.realmId, realmId),
                eq(externalIdentityTable.userId, userId),
                eq(externalIdentityTable.providerId, providerId),
                eq(externalIdentityTable.externalSubject, externalSubject),
              ),
            )
            .returning()
            .get() ?? null,
        )
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityDelete",
          "The external identity could not be removed.",
          "external-identities.write-failed",
        )
      }
    },

    externalIdentityDeleteByProvider(realmId: string, providerId: string): Result<ExternalIdentityRow[]> {
      try {
        return resultCreate(
          database
            .delete(externalIdentityTable)
            .where(and(eq(externalIdentityTable.realmId, realmId), eq(externalIdentityTable.providerId, providerId)))
            .returning()
            .all(),
        )
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityDeleteByProvider",
          "The external identities could not be removed.",
          "external-identities.write-failed",
        )
      }
    },

    externalIdentityGetById(realmId: string, id: string): Result<ExternalIdentityRow | null> {
      try {
        return resultCreate(
          database
            .select()
            .from(externalIdentityTable)
            .where(and(eq(externalIdentityTable.realmId, realmId), eq(externalIdentityTable.id, id)))
            .get() ?? null,
        )
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityGetById",
          "The external identity could not be read.",
          "external-identities.read-failed",
        )
      }
    },

    externalIdentityDeleteById(realmId: string, id: string): Result<ExternalIdentityRow | null> {
      try {
        return resultCreate(
          database
            .delete(externalIdentityTable)
            .where(and(eq(externalIdentityTable.realmId, realmId), eq(externalIdentityTable.id, id)))
            .returning()
            .get() ?? null,
        )
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityDeleteById",
          "The external identity could not be removed.",
          "external-identities.write-failed",
        )
      }
    },

    externalIdentityGetByProviderSubject(
      realmId: string,
      providerId: string,
      externalSubject: string,
    ): Result<ExternalIdentityRow | null> {
      try {
        return resultCreate(
          database
            .select()
            .from(externalIdentityTable)
            .where(
              and(
                eq(externalIdentityTable.providerId, providerId),
                eq(externalIdentityTable.realmId, realmId),
                eq(externalIdentityTable.externalSubject, externalSubject),
              ),
            )
            .get() ?? null,
        )
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityGetByProviderSubject",
          "The external identity could not be read.",
          "external-identities.read-failed",
        )
      }
    },

    externalIdentityList(realmId: string, userId: string): Result<ExternalIdentityRow[]> {
      try {
        return resultCreate(
          database
            .select()
            .from(externalIdentityTable)
            .where(and(eq(externalIdentityTable.realmId, realmId), eq(externalIdentityTable.userId, userId)))
            .orderBy(asc(externalIdentityTable.createdAt))
            .all(),
        )
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityList",
          "The external identities could not be read.",
          "external-identities.read-failed",
        )
      }
    },

    externalIdentityOAuthTransactionCreate(
      input: typeof externalIdentityOAuthTransactionTable.$inferInsert,
    ): Result<ExternalIdentityOAuthTransactionRow> {
      try {
        const row = database.insert(externalIdentityOAuthTransactionTable).values(input).returning().get()
        if (row === undefined)
          return resultErrorCreate(
            "externalIdentityOAuthTransactionCreate",
            "The external authentication transaction could not be created.",
            "external-identities.write-failed",
          )
        return resultCreate(row)
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityOAuthTransactionCreate",
          "The external authentication transaction could not be created.",
          "external-identities.write-failed",
        )
      }
    },

    externalIdentityOAuthTransactionGetByState(
      realmId: string,
      stateHash: string,
    ): Result<ExternalIdentityOAuthTransactionRow | null> {
      try {
        return resultCreate(
          database
            .select()
            .from(externalIdentityOAuthTransactionTable)
            .where(
              and(
                eq(externalIdentityOAuthTransactionTable.realmId, realmId),
                eq(externalIdentityOAuthTransactionTable.stateHash, stateHash),
              ),
            )
            .get() ?? null,
        )
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityOAuthTransactionGetByState",
          "The external authentication transaction could not be read.",
          "external-identities.read-failed",
        )
      }
    },

    externalIdentityOAuthTransactionGetByStateHash(
      stateHash: string,
    ): Result<ExternalIdentityOAuthTransactionRow | null> {
      try {
        return resultCreate(
          database
            .select()
            .from(externalIdentityOAuthTransactionTable)
            .where(eq(externalIdentityOAuthTransactionTable.stateHash, stateHash))
            .get() ?? null,
        )
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityOAuthTransactionGetByStateHash",
          "The external authentication transaction could not be read.",
          "external-identities.read-failed",
        )
      }
    },

    externalIdentityOAuthTransactionGetByConfirmationToken(
      realmId: string,
      confirmationTokenHash: string,
    ): Result<ExternalIdentityOAuthTransactionRow | null> {
      try {
        return resultCreate(
          database
            .select()
            .from(externalIdentityOAuthTransactionTable)
            .where(
              and(
                eq(externalIdentityOAuthTransactionTable.realmId, realmId),
                eq(externalIdentityOAuthTransactionTable.confirmationTokenHash, confirmationTokenHash),
              ),
            )
            .get() ?? null,
        )
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityOAuthTransactionGetByConfirmationToken",
          "The external identity link confirmation could not be read.",
          "external-identities.read-failed",
        )
      }
    },

    /**
     * Claims the single failure event of a pending transaction. The conditional update is the only check, so
     * concurrent callbacks cannot both win. Returns null when the event is already taken or the transaction
     * belongs to another provider or is expired, consumed or validated.
     */
    externalIdentityOAuthTransactionFailureClaim(
      id: string,
      providerId: string,
      now: number,
    ): Result<ExternalIdentityOAuthTransactionRow | null> {
      try {
        return resultCreate(
          database
            .update(externalIdentityOAuthTransactionTable)
            .set({ version: 2 })
            .where(
              and(
                eq(externalIdentityOAuthTransactionTable.id, id),
                eq(externalIdentityOAuthTransactionTable.providerId, providerId),
                eq(externalIdentityOAuthTransactionTable.version, 1),
                isNull(externalIdentityOAuthTransactionTable.consumedAt),
                isNull(externalIdentityOAuthTransactionTable.callbackValidatedAt),
                gt(externalIdentityOAuthTransactionTable.expiresAt, now),
              ),
            )
            .returning()
            .get() ?? null,
        )
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityOAuthTransactionFailureClaim",
          "The external authentication transaction could not be updated.",
          "external-identities.write-failed",
        )
      }
    },

    externalIdentityOAuthTransactionConsume(
      id: string,
      consumedAt: number,
    ): Result<ExternalIdentityOAuthTransactionRow | null> {
      try {
        return resultCreate(
          database
            .update(externalIdentityOAuthTransactionTable)
            .set({ consumedAt, version: sql`${externalIdentityOAuthTransactionTable.version} + 1` })
            .where(
              and(
                eq(externalIdentityOAuthTransactionTable.id, id),
                isNull(externalIdentityOAuthTransactionTable.consumedAt),
              ),
            )
            .returning()
            .get() ?? null,
        )
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityOAuthTransactionConsume",
          "The external authentication transaction could not be consumed.",
          "external-identities.write-failed",
        )
      }
    },

    externalIdentityOAuthTransactionValidateAndStore(
      id: string,
      input: Partial<typeof externalIdentityOAuthTransactionTable.$inferInsert>,
    ): Result<ExternalIdentityOAuthTransactionRow | null> {
      try {
        return resultCreate(
          database
            .update(externalIdentityOAuthTransactionTable)
            .set({
              ...input,
              callbackValidatedAt: input.callbackValidatedAt ?? null,
              version: sql`${externalIdentityOAuthTransactionTable.version} + 1`,
            })
            .where(
              and(
                eq(externalIdentityOAuthTransactionTable.id, id),
                isNull(externalIdentityOAuthTransactionTable.consumedAt),
                isNull(externalIdentityOAuthTransactionTable.callbackValidatedAt),
              ),
            )
            .returning()
            .get() ?? null,
        )
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityOAuthTransactionValidateAndStore",
          "The external authentication transaction could not be updated.",
          "external-identities.write-failed",
        )
      }
    },

    externalIdentityProviderCreate(
      input: typeof externalIdentityProviderTable.$inferInsert,
    ): Result<ExternalIdentityProviderRow> {
      try {
        const row = database.insert(externalIdentityProviderTable).values(input).returning().get()
        if (row === undefined)
          return resultErrorCreate(
            "externalIdentityProviderCreate",
            "The external identity provider could not be created.",
            "external-identities.write-failed",
          )
        return resultCreate(row)
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityProviderCreate",
          "The external identity provider could not be created.",
          "external-identities.write-failed",
        )
      }
    },

    externalIdentityProviderGetById(providerId: string): Result<ExternalIdentityProviderRow | null> {
      try {
        return resultCreate(
          database
            .select()
            .from(externalIdentityProviderTable)
            .where(eq(externalIdentityProviderTable.id, providerId))
            .get() ?? null,
        )
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityProviderGetById",
          "The external identity provider could not be read.",
          "external-identities.read-failed",
        )
      }
    },

    externalIdentityProviderGet(realmId: string, providerId: string): Result<ExternalIdentityProviderRow | null> {
      try {
        return resultCreate(
          database
            .select()
            .from(externalIdentityProviderTable)
            .where(
              and(eq(externalIdentityProviderTable.realmId, realmId), eq(externalIdentityProviderTable.id, providerId)),
            )
            .get() ?? null,
        )
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityProviderGet",
          "The external identity provider could not be read.",
          "external-identities.read-failed",
        )
      }
    },

    externalIdentityProviderList(realmId: string, organizationId?: string): Result<ExternalIdentityProviderRow[]> {
      try {
        return resultCreate(
          database
            .select()
            .from(externalIdentityProviderTable)
            .where(
              organizationId === undefined
                ? and(
                    eq(externalIdentityProviderTable.realmId, realmId),
                    isNull(externalIdentityProviderTable.organizationId),
                  )
                : and(
                    eq(externalIdentityProviderTable.realmId, realmId),
                    eq(externalIdentityProviderTable.organizationId, organizationId),
                  ),
            )
            .orderBy(asc(externalIdentityProviderTable.createdAt))
            .all(),
        )
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityProviderList",
          "The external identity providers could not be read.",
          "external-identities.read-failed",
        )
      }
    },

    externalIdentityProviderUpdate(
      realmId: string,
      providerId: string,
      input: Partial<typeof externalIdentityProviderTable.$inferInsert>,
    ): Result<ExternalIdentityProviderRow | null> {
      try {
        return resultCreate(
          database
            .update(externalIdentityProviderTable)
            .set(input)
            .where(
              and(eq(externalIdentityProviderTable.realmId, realmId), eq(externalIdentityProviderTable.id, providerId)),
            )
            .returning()
            .get() ?? null,
        )
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityProviderUpdate",
          "The external identity provider could not be updated.",
          "external-identities.write-failed",
        )
      }
    },

    externalIdentityProviderDisable(realmId: string, providerId: string): Result<ExternalIdentityProviderRow | null> {
      return this.externalIdentityProviderUpdate(realmId, providerId, { enabled: false })
    },

    externalIdentityProviderDelete(realmId: string, providerId: string): Result<ExternalIdentityProviderRow | null> {
      try {
        return resultCreate(
          database
            .delete(externalIdentityProviderTable)
            .where(
              and(eq(externalIdentityProviderTable.realmId, realmId), eq(externalIdentityProviderTable.id, providerId)),
            )
            .returning()
            .get() ?? null,
        )
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityProviderDelete",
          "The external identity provider could not be removed.",
          "external-identities.write-failed",
        )
      }
    },

    externalIdentityProviderEventVersionGet(providerId: string): Result<number> {
      try {
        const event = database
          .select({ aggregateVersion: storageEventTable.aggregateVersion })
          .from(storageEventTable)
          .where(
            and(
              eq(storageEventTable.aggregateType, "external_identity_provider"),
              eq(storageEventTable.aggregateId, providerId),
            ),
          )
          .orderBy(desc(storageEventTable.aggregateVersion))
          .get()
        return resultCreate(event?.aggregateVersion ?? 0)
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityProviderEventVersionGet",
          "The external identity provider event version could not be read.",
          "external-identities.read-failed",
        )
      }
    },

    externalIdentityEventVersionGet(identityId: string): Result<number> {
      try {
        const event = database
          .select({ aggregateVersion: storageEventTable.aggregateVersion })
          .from(storageEventTable)
          .where(
            and(
              eq(storageEventTable.aggregateType, "external_identity"),
              eq(storageEventTable.aggregateId, identityId),
            ),
          )
          .orderBy(desc(storageEventTable.aggregateVersion))
          .get()
        return resultCreate(event?.aggregateVersion ?? 0)
      } catch (_error) {
        return resultErrorCreate(
          "externalIdentityEventVersionGet",
          "The external identity event version could not be read.",
          "external-identities.read-failed",
        )
      }
    },
  }
}
