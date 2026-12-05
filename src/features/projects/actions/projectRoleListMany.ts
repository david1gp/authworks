import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import type { ListQuery } from "../../../platform/http/listQuerySchema.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import type { RealmSystemContext } from "../../realms/domain/realmSystemContext.js"
import type { RealmTenantContext } from "../../realms/domain/realmTenantContext.js"
import type { ProjectRoleListManyResponse } from "../public/projectRoleListManyResponseSchema.js"
import { projectRoleList } from "./projectRoleList.js"

type ProjectRoleListManyOptions = {
  readonly context: RealmSystemContext | RealmTenantContext
  readonly database: StorageDatabase
  readonly realmId: string
  readonly projectIds: readonly string[]
  readonly query?: ListQuery
}

/**
 * Bulk form of `projectRoleList`: runs the same per-project read (including its
 * authorization) for each id and fails with the first project error, so a bulk
 * request grants exactly what the equivalent single requests would.
 */
export function projectRoleListMany(options: ProjectRoleListManyOptions): Result<ProjectRoleListManyResponse> {
  const items: ProjectRoleListManyResponse["items"][number][] = []
  for (const projectId of new Set(options.projectIds)) {
    const page = projectRoleList({
      context: options.context,
      database: options.database,
      ...(options.query === undefined ? {} : { query: options.query }),
      realmId: options.realmId,
      projectId,
    })
    if (!page.success) return page
    items.push({
      items: page.data.items,
      ...(page.data.nextPageToken === undefined ? {} : { nextPageToken: page.data.nextPageToken }),
      projectId,
    })
  }
  return resultCreate({ items })
}
