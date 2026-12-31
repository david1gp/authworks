import type { Result } from "#result"
import type { OrganizationDiscoveryResponse } from "../public/organizationDiscoveryResponseSchema.js"

export const organizationDiscoveryMemoStore = new Map<string, Promise<Result<OrganizationDiscoveryResponse>>>()
