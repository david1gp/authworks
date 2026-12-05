import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate as resultErrorCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { listPageFromRows } from "../../../platform/http/listPageFromRows.js"
import { listPageSizeResolve } from "../../../platform/http/listPageSizeResolve.js"
import { listSortByResolve } from "../../../platform/http/listSortByResolve.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import type { RealmSystemContext } from "../../realms/domain/realmSystemContext.js"
import type { RealmTenantContext } from "../../realms/domain/realmTenantContext.js"
import { userDisplayNameList } from "../../users/server/userDisplayNameList.js"
import { eventReadAccessCheck } from "../domain/eventReadAccessCheck.js"
import { eventPublicViewCreate } from "../domain/eventPublicViewCreate.js"
import { eventRepositoryCreate } from "../persistence/eventRepositoryCreate.js"
import type { EventListQuery } from "../public/eventListQuerySchema.js"
import type { EventListResponse } from "../public/eventListResponseSchema.js"

type EventListOptions = {
  readonly context: RealmSystemContext | RealmTenantContext
  readonly database: StorageDatabase
  readonly realmId: string
  readonly query?: EventListQuery
}

export function eventList(options: EventListOptions): Result<EventListResponse> {
  const op = "eventList"
  if (options.context === undefined || options.context === null)
    return resultErrorCreate(op, "A tenant context is required.", "events.tenant-required")
  if (options.context.kind === "tenant" && options.context.realmId !== options.realmId)
    return resultErrorCreate(op, "The events are not available in this tenant context.", "events.tenant-mismatch")
  const authorized = eventReadAccessCheck({
    context: options.context,
    database: options.database,
    realmId: options.realmId,
  })
  if (!authorized.success) return authorized
  // Filters, ordering, and the cursor are applied in SQL; the page reads pageSize + 1 rows.
  const rows = eventRepositoryCreate(options.database.db).eventRealmPage(options.realmId, options.query)
  if (!rows.success) return rows
  const sortBy = listSortByResolve(options.query?.sortBy, ["occurredAt", "id"], "occurredAt")
  if (!sortBy.success) return sortBy
  const page = listPageFromRows({
    idGet: (event) => event.id,
    pageSize: listPageSizeResolve(options.query?.pageSize),
    rows: rows.data,
    sortValueGet: (event) => (sortBy.data === "id" ? event.id : event.occurredAt),
  })
  const events = page.items.map(eventPublicViewCreate)
  const names = userDisplayNameList({
    database: options.database,
    realmId: options.realmId,
    userIds: events.flatMap((event) => (event.actorId === undefined ? [] : [event.actorId])),
  })
  if (!names.success) return names
  const namesById = new Map(names.data.map((user) => [user.id, user.displayName]))
  return resultCreate({
    ...page,
    items: events.map((event) => ({
      ...event,
      actorDisplayName: event.actorId === undefined ? null : (namesById.get(event.actorId) ?? null),
    })),
  })
}
