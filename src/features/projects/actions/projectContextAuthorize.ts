import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import type { AuthorizationPermission } from "../../authorization/public/authorizationPermissionSchema.js"
import type { RealmSystemContext } from "../../realms/domain/realmSystemContext.js"
import type { RealmTenantContext } from "../../realms/domain/realmTenantContext.js"
import type { ProjectRow } from "../persistence/projectTable.js"
import { projectAccessDecide } from "./projectAccessDecide.js"
import { projectAccessLoadersCreate } from "./projectAccessLoadersCreate.js"

type ProjectContextAuthorizeOptions = {
  readonly context: RealmSystemContext | RealmTenantContext
  readonly database: StorageDatabase
  readonly realmId: string
  readonly permission: AuthorizationPermission
  readonly project: ProjectRow
}

export function projectContextAuthorize(
  options: ProjectContextAuthorizeOptions,
): Result<{ grantedOrganizationId?: string; roleKeys: string[] }> {
  if (options.context.kind === "system") return resultCreate({ roleKeys: [] })
  return projectAccessDecide({
    context: options.context,
    loaders: projectAccessLoadersCreate({
      actorId: options.context.actorId,
      database: options.database,
      realmId: options.realmId,
      scope: "project",
    }),
    permission: options.permission,
    project: options.project,
    realmId: options.realmId,
  })
}
