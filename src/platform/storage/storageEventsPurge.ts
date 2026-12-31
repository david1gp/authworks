import { sql } from "drizzle-orm"
import { type Result } from "#result"
import { eventUserSubjectTable } from "../../features/events/persistence/eventUserSubjectTable.js"
import { resultCreate } from "../errors/resultCreate.js"
import { resultErrorCodedCreate as resultErrorCreate } from "../errors/resultErrorCodedCreate.js"
import { storageEventPurgeTable } from "./storageEventPurgeTable.js"
import { storageEventTable } from "./storageEventTable.js"
import type { StorageTransaction } from "./storageSchema.js"

export function storageEventsPurge(
  transaction: StorageTransaction,
  aggregateIds: readonly string[],
  userIds: readonly string[] = [],
): Result<{ deleted: number }> {
  const op = "storageEventsPurge"
  const aggregates = [...new Set(aggregateIds.filter((id) => id.length > 0))]
  const users = [...new Set(userIds.filter((id) => id.length > 0))]
  if (aggregates.length === 0 && users.length === 0) return resultCreate({ deleted: 0 })
  try {
    transaction.run(sql`CREATE TABLE IF NOT EXISTS event_purges (aggregate_id TEXT PRIMARY KEY NOT NULL)`)
    for (const aggregateId of aggregates) {
      transaction.insert(storageEventPurgeTable).values({ aggregateId }).onConflictDoNothing().run()
    }
    let deleted = 0
    for (const aggregateId of aggregates) {
      const removed = transaction
        .delete(storageEventTable)
        .where(sql`aggregate_id = ${aggregateId}`)
        .returning({ position: storageEventTable.position })
        .all()
      deleted += removed.length
    }
    for (const userId of users) {
      transaction.insert(storageEventPurgeTable).values({ aggregateId: userId }).onConflictDoNothing().run()
      const foreignAggregates = transaction
        .selectDistinct({ aggregateId: storageEventTable.aggregateId })
        .from(storageEventTable)
        .innerJoin(eventUserSubjectTable, sql`${eventUserSubjectTable.eventPosition} = ${storageEventTable.position}`)
        .where(sql`${eventUserSubjectTable.userId} = ${userId}`)
        .all()
      for (const row of foreignAggregates) {
        if (typeof row.aggregateId === "string" && row.aggregateId.length > 0) {
          transaction
            .insert(storageEventPurgeTable)
            .values({ aggregateId: row.aggregateId })
            .onConflictDoNothing()
            .run()
        }
      }
      transaction.run(sql`DELETE FROM event_user_subjects WHERE user_id = ${userId}`)
      for (const row of foreignAggregates) {
        if (typeof row.aggregateId !== "string" || row.aggregateId.length === 0) continue
        const removed = transaction
          .delete(storageEventTable)
          .where(sql`aggregate_id = ${row.aggregateId}`)
          .returning({ position: storageEventTable.position })
          .all()
        deleted += removed.length
      }
      const removed = transaction
        .delete(storageEventTable)
        .where(sql`aggregate_id = ${userId}`)
        .returning({ position: storageEventTable.position })
        .all()
      deleted += removed.length
    }
    transaction.run(sql`DELETE FROM event_purges`)
    return resultCreate({ deleted })
  } catch (_error) {
    return resultErrorCreate(op, "The events could not be purged.", "platform.unavailable")
  }
}
