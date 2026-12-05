import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { organizationDiscoveryKeyCreate } from "./organizationDiscoveryKeyCreate.js"
import { organizationDiscoveryMemoStore } from "./organizationDiscoveryMemoStore.js"
import type { OrganizationDiscoveryResponse } from "../public/organizationDiscoveryResponseSchema.js"

/**
 * Records a discovery the bootstrap already resolved for this origin and domain. Only call it when the
 * domain query returns the same answer as the request-host lookup, which holds for ordinary hostnames.
 */
export function organizationDiscoveryMemoPrime(options: {
  readonly baseUrl: string
  readonly discovery: OrganizationDiscoveryResponse
  readonly domain: string
}): void {
  organizationDiscoveryMemoStore.set(
    organizationDiscoveryKeyCreate(options.baseUrl, options.domain),
    Promise.resolve(resultCreate(options.discovery)),
  )
}
