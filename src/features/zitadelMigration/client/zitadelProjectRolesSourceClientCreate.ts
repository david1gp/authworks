import type { ZitadelConfig } from "@adaptive-ds/zitadel-cli/config"
import { userGrantServiceListUserGrants } from "@adaptive-ds/zitadel-cli/legacy_v1"
import { userServiceListUsers } from "@adaptive-ds/zitadel-cli/v2"
import type { Transport } from "@connectrpc/connect"
import type { Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import type {
  ZitadelProjectRolesGrant,
  ZitadelProjectRolesSourceProject,
  ZitadelProjectRolesSourceUser,
} from "../domain/zitadelProjectRolesPlanCreate.js"
import { zitadelApiClientCreate } from "./zitadelApiClientCreate.js"

type ZitadelProjectRolesSourceClientCreateOptions = {
  readonly baseUrl: string
  readonly token: string
  readonly fetch?: (input: string | URL | Request, init?: RequestInit) => Promise<Response>
  readonly pageSize?: number
  readonly transport?: Transport
}

export type ZitadelProjectRolesSourceClient = ReturnType<typeof zitadelProjectRolesSourceClientCreate>

/** Read-only ZITADEL access for the project role transfer. Every listing is complete or fails. */
export function zitadelProjectRolesSourceClientCreate(options: ZitadelProjectRolesSourceClientCreateOptions) {
  const baseUrl = options.baseUrl.replace(/\/+$/, "")
  const pageSize = options.pageSize ?? 100
  const config: ZitadelConfig = { baseUrl, token: options.token }
  const api = zitadelApiClientCreate({
    baseUrl,
    pageSize,
    token: options.token,
    ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
    ...(options.transport === undefined ? {} : { transport: options.transport }),
  })

  return {
    async organizationIdsList(): Promise<Result<string[]>> {
      const result = await api.organizationsList()
      if (!result.success) return result
      const ids: string[] = []
      for (const record of result.data) {
        if (typeof record.id !== "string" || record.id === "") return incomplete("organization without ID")
        ids.push(record.id)
      }
      return resultCreate(ids)
    },

    async projectsList(): Promise<Result<ZitadelProjectRolesSourceProject[]>> {
      const result = await api.projectsList([])
      if (!result.success) return result
      const projects: ZitadelProjectRolesSourceProject[] = []
      for (const record of result.data) {
        if (typeof record.projectId !== "string" || typeof record.name !== "string")
          return incomplete("project without ID or name")
        projects.push({ id: record.projectId, name: record.name, active: record.state === 1 })
      }
      return resultCreate(projects)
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
            request: { queries: [], query: { asc: true, limit: pageSize, offset } },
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
