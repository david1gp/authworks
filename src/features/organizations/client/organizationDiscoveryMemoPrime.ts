import { resultCreate } from "../../../platform/errors/resultCreate.js"
import type { OrganizationDiscoveryResponse } from "../public/organizationDiscoveryResponseSchema.js"
import { organizationDiscoveryKeyCreate } from "./organizationDiscoveryKeyCreate.js"
import { organizationDiscoveryMemoStore } from "./organizationDiscoveryMemoStore.js"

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
