import { organizationDiscoveryMemoGet } from "../../features/organizations/client/organizationDiscoveryMemoGet.js"

export async function productionRealmIdResolve(options: {
  readonly baseUrl: string
  readonly domain: string
  readonly fallbackRealmId: string
}): Promise<string> {
  const discovered = await organizationDiscoveryMemoGet(options).catch(() => undefined)
  if (discovered === undefined || !discovered.success || !discovered.data.found) return options.fallbackRealmId
  return discovered.data.organization.realmId
}
