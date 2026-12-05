import type { OrganizationRole } from "../../organizations/public/organizationRoleSchema.js"
import type { ProjectListItem } from "../../projects/public/projectListItemSchema.js"
import type { ProjectRole } from "../../projects/public/projectRoleSchema.js"
import type { DirectoryOrganizationUserSummary } from "../public/directoryOrganizationUserSummarySchema.js"

/** Last successful roles response, kept in the in-memory page store so revisits render at once. Never persisted. */
export type DirectoryRolesCache = {
  readonly entries: readonly {
    readonly owned: boolean
    readonly project: ProjectListItem
    readonly roles: readonly ProjectRole[]
  }[]
  readonly organizationRoles: readonly OrganizationRole[]
  readonly summary: DirectoryOrganizationUserSummary
}
