import type { ZitadelConfig } from "@adaptive-ds/zitadel-cli/config"
import { userGrantServiceListUserGrants } from "@adaptive-ds/zitadel-cli/legacy_v1"
import {
  organizationServiceListOrganizations,
  projectServiceListProjects,
  userServiceListUsers,
} from "@adaptive-ds/zitadel-cli/v2"
import type { Transport } from "@connectrpc/connect"
import type { Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import type {
  ZitadelProjectRolesGrant,
  ZitadelProjectRolesSourceProject,
  ZitadelProjectRolesSourceUser,
} from "../domain/zitadelProjectRolesPlanCreate.js"

type ZitadelProjectRolesSourceClientCreateOptions = {
  readonly baseUrl: string
  readonly token: string
  readonly fetch?: (input: string | URL | Request, init?: RequestInit) => Promise<Response>
  readonly pageSize?: number
  readonly transport?: Transport
}

export type ZitadelProjectRolesSourceClient = ReturnType<typeof zitadelProjectRolesSourceClientCreate>

const projectBatchSize = 20
const projectBatchLimit = 500

/** Read-only ZITADEL access for the project role transfer. Every listing is complete or fails. */
export function zitadelProjectRolesSourceClientCreate(options: ZitadelProjectRolesSourceClientCreateOptions) {
  const baseUrl = options.baseUrl.replace(/\/+$/, "")
  const pageSize = options.pageSize ?? 100
  // ZITADEL sorts grants unstably, so offset paging repeats and skips rows. The largest page avoids paging; above it
  // a repeated row fails the run. Organizations are read the same way.
  const largePageSize = options.pageSize ?? 1000
  const config: ZitadelConfig = { baseUrl, token: options.token }

  return {
    /** Fails unless the pages hold exactly as many different organizations as ZITADEL reports. */
    async organizationIdsList(): Promise<Result<string[]>> {
      const ids = new Set<string>()
      let offset = 0
      let expectedTotal: bigint | undefined
      for (;;) {
        const response = await organizationServiceListOrganizations({
          config,
          ...(options.transport === undefined ? {} : { transport: options.transport }),
          request: { query: { asc: true, limit: largePageSize, offset: BigInt(offset) } },
        })
        if (!response.success) return requestFailed(response.errorMessage)
        const page = response.data.result
        const total = response.data.details?.totalResult
        if (page.length === 0 && offset === 0 && (total === undefined || total === 0n)) break
        if (total === undefined || (expectedTotal !== undefined && total !== expectedTotal))
          return incomplete("organization total changed or is missing")
        expectedTotal = total
        if (page.length === 0) return incomplete("organization page is empty before the total was reached")
        for (const organization of page) {
          if (!organization.id) return incomplete("organization without ID")
          if (ids.has(organization.id)) return incomplete("organization repeated across pages")
          ids.add(organization.id)
        }
        offset += page.length
        if (BigInt(offset) > total) return incomplete("organization total is inconsistent")
        if (BigInt(offset) === total) break
      }
      return resultCreate([...ids])
    },

    /**
     * Reads only the named projects. The full v2 project listing repeats a project once per project grant and can
     * report a total above the rows it returns, so neither the total nor repeated IDs can be checked. Completeness is
     * checked per requested ID instead: the run fails when a granted or mapped project is not among the rows.
     */
    async projectsList(projectIds: readonly string[]): Promise<Result<ZitadelProjectRolesSourceProject[]>> {
      const projects = new Map<string, ZitadelProjectRolesSourceProject>()
      for (let start = 0; start < projectIds.length; start += projectBatchSize) {
        const batch = projectIds.slice(start, start + projectBatchSize)
        const response = await projectServiceListProjects({
          config,
          ...(options.transport === undefined ? {} : { transport: options.transport }),
          request: {
            pagination: { asc: true, limit: projectBatchLimit, offset: 0n },
            filters: [{ filter: { case: "inProjectIdsFilter", value: { ids: batch } } }],
          },
        })
        if (!response.success) return requestFailed(response.errorMessage)
        const rows = response.data.projects
        if (rows.length >= projectBatchLimit) return incomplete("project listing may be truncated")
        for (const row of rows) {
          // The owner's row has no granted organization; it wins over the rows for project grants.
          if (projects.has(row.projectId) && row.grantedOrganizationId) continue
          projects.set(row.projectId, { id: row.projectId, name: row.name, active: row.state === 1 })
        }
      }
      return resultCreate([...projects.values()])
    },

    /** The management API returns only the grants owned by the organization in context, so each is read. */
    async userGrantsList(organizationIds: readonly string[]): Promise<Result<ZitadelProjectRolesGrant[]>> {
      const grants = new Map<string, ZitadelProjectRolesGrant>()
      for (const organizationId of organizationIds) {
        let offset = 0
        let expectedTotal: bigint | undefined
        for (;;) {
          const response = await userGrantServiceListUserGrants({
            config: { ...config, organizationId },
            ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
            request: { queries: [], query: { asc: true, limit: largePageSize, offset } },
          })
          if (!response.success) return requestFailed(response.errorMessage)
          const page = response.data.result
          const total = response.data.totalResult
          if (page.length === 0 && offset === 0 && (total === undefined || total === 0n)) break
          if (total === undefined || (expectedTotal !== undefined && total !== expectedTotal))
            return incomplete("user grant total changed or is missing")
          expectedTotal = total
          if (page.length === 0) return incomplete("user grant page is empty before the total was reached")
          for (const grant of page) {
            if (grants.has(grant.id)) return incomplete("user grant repeated across pages")
            grants.set(grant.id, {
              id: grant.id,
              userId: grant.userId,
              projectId: grant.projectId,
              roleKeys: grant.roleKeys,
              active: grant.state === 1,
            })
          }
          offset += page.length
          if (BigInt(offset) > total) return incomplete("user grant total is inconsistent")
          if (BigInt(offset) === total) break
        }
      }
      return resultCreate([...grants.values()])
    },

    async usersList(userIds: readonly string[]): Promise<Result<ZitadelProjectRolesSourceUser[]>> {
      const users: ZitadelProjectRolesSourceUser[] = []
      for (let start = 0; start < userIds.length; start += pageSize) {
        const batch = userIds.slice(start, start + pageSize)
        const response = await userServiceListUsers({
          config,
          ...(options.transport === undefined ? {} : { transport: options.transport }),
          request: {
            query: { asc: true, limit: batch.length, offset: 0n },
            queries: [{ query: { case: "inUserIdsQuery", value: { userIds: batch } } }],
          },
        })
        if (!response.success) return requestFailed(response.errorMessage)
        const found = new Map(response.data.result.map((user) => [user.userId, user]))
        const total = response.data.details?.totalResult
        if (found.size !== response.data.result.length) return incomplete("user listed twice")
        if (total !== undefined && total !== BigInt(found.size)) return incomplete("user total is inconsistent")
        for (const userId of batch) {
          const user = found.get(userId)
          if (user === undefined) return incomplete("a granted user is not listed")
          const type = user.type
          if (type.case === "machine") {
            users.push({ id: userId, name: type.value.name || user.username, machine: true })
            continue
          }
          if (type.case !== "human") return incomplete("a granted user has no type")
          const profile = type.value.profile
          const name = profile?.displayName || `${profile?.givenName ?? ""} ${profile?.familyName ?? ""}`.trim()
          users.push({
            id: userId,
            name: name || user.username,
            ...(type.value.email?.email ? { email: type.value.email.email } : {}),
            machine: false,
          })
        }
      }
      return resultCreate(users)
    },
  }
}

function incomplete(reason: string): Result<never> {
  return resultErrorCodedCreate(
    "zitadelProjectRolesSourceClient",
    `The ZITADEL source export is incomplete (${reason}).`,
    "zitadel-migration.source-incomplete",
  )
}

function requestFailed(message: string): Result<never> {
  return resultErrorCodedCreate("zitadelProjectRolesSourceClient", message, "zitadel-migration.source-request-failed")
}
