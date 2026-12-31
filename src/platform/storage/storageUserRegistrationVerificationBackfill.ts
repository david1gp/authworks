import { and, eq, isNotNull, isNull, sql } from "drizzle-orm"
import { userTable } from "../../features/users/persistence/userTable.js"
import { storageDataMigrationTable } from "./storageDataMigrationTable.js"
import type { StorageExecutor } from "./storageSchema.js"

const migrationName = "users_registration_verification_backfill_v1"

export function storageUserRegistrationVerificationBackfill(database: StorageExecutor): void {
  database.transaction(
    (transaction) => {
      const marker = transaction
        .select({ name: storageDataMigrationTable.name })
        .from(storageDataMigrationTable)
        .where(eq(storageDataMigrationTable.name, migrationName))
        .get()
      if (marker !== undefined) return
      transaction
        .update(userTable)
        .set({ registrationVerificationMethod: "email", registrationVerifiedAt: sql`${userTable.emailVerifiedAt}` })
        .where(
          and(
            isNotNull(userTable.emailVerifiedAt),
            isNull(userTable.registrationVerifiedAt),
            isNull(userTable.registrationVerificationMethod),
          ),
        )
        .run()
      transaction.insert(storageDataMigrationTable).values({ appliedAt: Date.now(), name: migrationName }).run()
    },
    { behavior: "immediate" },
  )
}
