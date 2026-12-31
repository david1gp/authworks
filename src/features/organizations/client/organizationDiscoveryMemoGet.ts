import type { Result } from "#result"
import type { OrganizationDiscoveryResponse } from "../public/organizationDiscoveryResponseSchema.js"
import { organizationApiClientCreate } from "./organizationApiClientCreate.js"
import { organizationDiscoveryKeyCreate } from "./organizationDiscoveryKeyCreate.js"
import { organizationDiscoveryMemoStore } from "./organizationDiscoveryMemoStore.js"

export function organizationDiscoveryMemoGet(options: {
  readonly baseUrl: string
  readonly domain: string
}): Promise<Result<OrganizationDiscoveryResponse>> {
  const key = organizationDiscoveryKeyCreate(options.baseUrl, options.domain)
  const memoized = organizationDiscoveryMemoStore.get(key)
  if (memoized !== undefined) return memoized
  const pending = organizationApiClientCreate({ baseUrl: options.baseUrl })
    .organizationTenantDomainDiscover(options.domain)
    .then((result) => {
      if (!result.success && organizationDiscoveryMemoStore.get(key) === pending)
        organizationDiscoveryMemoStore.delete(key)
      return result
    })
  organizationDiscoveryMemoStore.set(key, pending)
  return pending
}
