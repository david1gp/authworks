import { productionShellAccessResolve } from "../../../ui/production/productionShellAccessResolve.js"
import type { OrganizationRoleId } from "../../organizations/public/organizationRoleIdSchema.js"
import type { loginApiCreate } from "../ui/loginApiCreate.js"
import { loginDefaultDestinationResolve } from "./loginDefaultDestinationResolve.js"

type LoginPostAuthApi = Pick<ReturnType<typeof loginApiCreate>, "meCurrentGet" | "meOrganizationsList">

/**
 * Resolves the post-sign-in landing destination for a freshly authenticated session. Realm
 * administrators land on the realm overview; owners/admins of the active organization land
 * on that organization's users page; everyone else keeps `/account`. Resolution failures
 * fall back to `undefined` so callers keep `/account`.
 */
export async function loginPostAuthDestinationResolve(options: {
  readonly api: LoginPostAuthApi
  readonly organizationId: string | undefined
  readonly realmId: string
}): Promise<"/account" | "/realm" | `/orgs/${string}/users` | undefined> {
  // Current user and memberships are independent reads; fetch them together and keep the same fallbacks.
  const [current, memberships] = await Promise.all([
    options.api.meCurrentGet(options.realmId),
    options.api.meOrganizationsList(options.realmId),
  ])
  if (!current.success) return undefined
  if (current.status !== "current") return undefined
  if (!memberships.success) return undefined
  if (memberships.status !== "current") return undefined
  const activeId = options.organizationId
  const active =
    activeId === undefined ? undefined : memberships.data.items.find((item) => item.organization.id === activeId)
  const organizationRoles = active?.membership.roles ?? ([] as readonly OrganizationRoleId[])
  return loginDefaultDestinationResolve(
    productionShellAccessResolve({
      capabilities: current.data.capabilities,
      organizationRoles,
      subjectType: "user",
    }),
    active?.organization.slug,
  )
}
