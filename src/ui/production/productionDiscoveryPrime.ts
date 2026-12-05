import type { OrganizationDiscoveryResponse } from "../../features/organizations/public/organizationDiscoveryResponseSchema.js"
import { organizationDiscoveryMemoPrime } from "../../features/organizations/client/organizationDiscoveryMemoPrime.js"

/** Records the discovery the bootstrap already resolved for this origin and host. */
export function productionDiscoveryPrime(options: {
  readonly baseUrl: string
  readonly discovery: OrganizationDiscoveryResponse
  readonly domain: string
}): void {
  // IPv6 literals are bracketed in the query but unbracketed in the request host, so the two lookups disagree.
  if (options.domain.startsWith("[")) return
  organizationDiscoveryMemoPrime(options)
}
