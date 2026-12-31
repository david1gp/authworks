import { organizationDiscoveryMemoPrime } from "../../features/organizations/client/organizationDiscoveryMemoPrime.js"
import type { OrganizationDiscoveryResponse } from "../../features/organizations/public/organizationDiscoveryResponseSchema.js"

export function productionDiscoveryPrime(options: {
  readonly baseUrl: string
  readonly discovery: OrganizationDiscoveryResponse
  readonly domain: string
}): void {
  if (options.domain.startsWith("[")) return
  organizationDiscoveryMemoPrime(options)
}
