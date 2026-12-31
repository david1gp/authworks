import type { ProductionRouteGuardContext } from "../../../ui/production/productionRouteGuardContext.js"
import { productionShellAccessPermits } from "../../../ui/production/productionShellAccessPermits.js"

export function accountWorkspaceAdministrationHrefGet(
  guard: ProductionRouteGuardContext,
  organizations: readonly { readonly id: string; readonly slug?: string | undefined }[],
): string | undefined {
  if (typeof guard.authentication !== "object" || typeof guard.realm !== "object") return undefined
  if (guard.access === "loading") return undefined
  const organization = guard.organization
  if (typeof organization === "object") {
    if (!productionShellAccessPermits("organization-admin", guard.access)) return undefined
    const slug = organizations.find((item) => item.id === organization.organizationId)?.slug
    return slug === undefined ? undefined : `/orgs/${slug}/users`
  }
  if (!guard.access.realmAdministrator) return undefined
  return "/realm"
}
