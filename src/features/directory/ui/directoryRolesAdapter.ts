import type { Result } from "#result"
import type { OrganizationRole } from "../../organizations/public/organizationRoleSchema.js"
import type { ProjectListItem } from "../../projects/public/projectListItemSchema.js"
import type { ProjectRoleCreateRequest } from "../../projects/public/projectRoleCreateRequestSchema.js"
import type { ProjectRole } from "../../projects/public/projectRoleSchema.js"
import type { ProjectRoleUpdateRequest } from "../../projects/public/projectRoleUpdateRequestSchema.js"
import type { DirectoryOrganizationUserSummary } from "../public/directoryOrganizationUserSummarySchema.js"

export type DirectoryRolesProjectEntry = {
  readonly owned: boolean
  readonly project: ProjectListItem
  readonly roles: readonly ProjectRole[]
}

export type DirectoryRolesAdapter = {
  readonly organizationRoleList: () => Promise<Result<readonly OrganizationRole[]>>
  readonly projectList: () => Promise<Result<readonly ProjectListItem[]>>
  readonly projectRoleCreate: (projectId: string, input: ProjectRoleCreateRequest) => Promise<Result<ProjectRole>>
  readonly projectRoleDelete: (projectId: string, roleId: string) => Promise<Result<{ readonly deleted: true }>>
  readonly projectRoleUpdate: (
    projectId: string,
    roleId: string,
    input: ProjectRoleUpdateRequest,
  ) => Promise<Result<ProjectRole>>
  readonly userSummary: () => Promise<Result<DirectoryOrganizationUserSummary>>
}
