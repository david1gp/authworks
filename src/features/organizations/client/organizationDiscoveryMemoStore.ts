import type { Result } from "#result"
import type { OrganizationDiscoveryResponse } from "../public/organizationDiscoveryResponseSchema.js"

/**
 * Organization discovery per origin and domain for this page load, keyed by `organizationDiscoveryKeyCreate`.
 * Holds in-flight and settled lookups; failed lookups are evicted by `organizationDiscoveryMemoGet`.
 */
export const organizationDiscoveryMemoStore = new Map<string, Promise<Result<OrganizationDiscoveryResponse>>>()
