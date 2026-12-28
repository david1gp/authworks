import type { Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { listPageSizeMax } from "../../../platform/http/listPageSizeMax.js"
import { projectApiClientCreate } from "../../projects/client/projectApiClientCreate.js"
import { userApiClientCreate } from "../../users/client/userApiClientCreate.js"

type ZitadelProjectRolesTargetClientCreateOptions = {
  readonly baseUrl: string
  readonly realmId: string
  readonly token: string
  readonly fetch?: (input: string | URL | Request, init?: RequestInit) => Promise<Response>
}

export type ZitadelProjectRolesTargetClient = ReturnType<typeof zitadelProjectRolesTargetClientCreate>

/** The realm's administrator routes with an administrator session token. No `/system` route is used. */
export function zitadelProjectRolesTargetClientCreate(options: ZitadelProjectRolesTargetClientCreateOptions) {
  const { realmId } = options
  const fetcher = options.fetch ?? fetch
  const users = userApiClientCreate({ baseUrl: options.baseUrl, fetch: fetcher, token: options.token })
  // The tenant methods of the project client are written for browser cookies, so the session token is added here.
  const projects = projectApiClientCreate({
    baseUrl: options.baseUrl,
    fetch: (input, init) => {
      const headers = new Headers(init?.headers)
      headers.set("authorization", `Bearer ${options.token}`)
      return fetcher(input, { ...init, headers })
    },
  })

  return {
    usersList: () => pagesRead((pageToken) => users.userTenantList(realmId, { pageSize: listPageSizeMax, pageToken })),
    projectsList: () =>
      pagesRead((pageToken) =>
        projects.projectTenantList(realmId, { pageSize: listPageSizeMax, pageToken, status: "all" }),
      ),
    projectRolesList: (projectId: string) =>
      pagesRead((pageToken) =>
        projects.projectTenantRoleList(realmId, projectId, { pageSize: listPageSizeMax, pageToken }),
      ),
    assignmentsList: (projectId: string) =>
      pagesRead((pageToken) =>
        projects.projectTenantUserAssignmentList(realmId, projectId, { pageSize: listPageSizeMax, pageToken }),
      ),
    assignmentCreate: (projectId: string, userId: string, roleKeys: readonly string[]) =>
      projects.projectTenantUserAssignmentCreate(realmId, projectId, { roleKeys: [...roleKeys], userId }),
    // A server without `expectedRoleKeys` rejects the unknown field, so it can never update without the comparison.
    assignmentUpdate: (
      projectId: string,
      assignmentId: string,
      roleKeys: readonly string[],
      expectedRoleKeys: readonly string[],
    ) =>
      projects.projectTenantUserAssignmentUpdate(realmId, projectId, assignmentId, {
        roleKeys: [...roleKeys],
        expectedRoleKeys: [...expectedRoleKeys],
      }),
  }
}

/** Authworks pages by cursor and reports no total: the listing ends where the server returns no next page token. */
async function pagesRead<T extends { readonly id: string }>(
  pageRead: (pageToken: string | undefined) => Promise<Result<{ items: T[]; nextPageToken?: string }>>,
): Promise<Result<T[]>> {
  const items: T[] = []
  const seen = new Set<string>()
  const ids = new Set<string>()
  let pageToken: string | undefined
  do {
    const page = await pageRead(pageToken)
    if (!page.success) return page
    for (const item of page.data.items) {
      if (ids.has(item.id)) return incomplete("an entry is repeated across pages")
      ids.add(item.id)
      items.push(item)
    }
    pageToken = page.data.nextPageToken
    if (pageToken !== undefined && seen.has(pageToken)) return incomplete("page token repeated")
    if (pageToken !== undefined) seen.add(pageToken)
  } while (pageToken !== undefined)
  return resultCreate(items)
}

function incomplete(reason: string): Result<never> {
  return resultErrorCodedCreate(
    "zitadelProjectRolesTargetClient",
    `The Authworks listing is incomplete (${reason}).`,
    "zitadel-migration.read-failed",
  )
}
