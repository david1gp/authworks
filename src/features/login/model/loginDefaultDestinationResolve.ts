import type { ProductionShellAccess } from "../../../ui/production/productionShellAccessResolve.js"

export function loginDefaultDestinationResolve(
  access: ProductionShellAccess,
  organizationSlug?: string,
): "/account" | "/realm" | `/orgs/${string}/users` {
  if (access.realmAdministrator) return "/realm"
  if (access.organizationRoles.includes("owner") || access.organizationRoles.includes("admin")) {
    if (organizationSlug !== undefined && organizationSlug.length > 0) return `/orgs/${organizationSlug}/users`
  }
  return "/account"
}
