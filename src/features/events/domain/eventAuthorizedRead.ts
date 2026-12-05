import { type Result } from "#result"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import type { RealmSystemContext } from "../../realms/domain/realmSystemContext.js"
import type { RealmTenantContext } from "../../realms/domain/realmTenantContext.js"
import { type EventListFilters, eventRepositoryCreate } from "../persistence/eventRepositoryCreate.js"
import type { Event } from "../public/eventSchema.js"
import { eventPublicViewCreate } from "./eventPublicViewCreate.js"
import { eventReadAccessCheck } from "./eventReadAccessCheck.js"

type EventAuthorizedReadOptions = {
  readonly context: RealmSystemContext | RealmTenantContext
  readonly database: StorageDatabase
  readonly realmId: string
  readonly filters?: EventListFilters
}

export function eventAuthorizedRead(options: EventAuthorizedReadOptions): Result<Event[]> {
  const authorized = eventReadAccessCheck({
    context: options.context,
    database: options.database,
    realmId: options.realmId,
  })
  if (!authorized.success) return authorized
  const events = eventRepositoryCreate(options.database.db).eventList(options.realmId, options.filters)
  if (!events.success) return events
  return {
    data: events.data.map(eventPublicViewCreate),
    success: true as const,
  }
}
