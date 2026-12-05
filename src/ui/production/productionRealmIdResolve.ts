import { organizationDiscoveryMemoGet } from "../../features/organizations/client/organizationDiscoveryMemoGet.js"

/**
 * Resolves the realm for the current host through the shared, per-page-load discovery memo. The bootstrap
 * primes the realm it already resolved, so mounted admin, impersonation and account states do not repeat the
 * request. A host with no organization (or a failed lookup) falls back to the caller's realm.
 */
export async function productionRealmIdResolve(options: {
  readonly baseUrl: string
  readonly domain: string
  readonly fallbackRealmId: string
}): Promise<string> {
  const discovered = await organizationDiscoveryMemoGet(options).catch(() => undefined)
  if (discovered === undefined || !discovered.success || !discovered.data.found) return options.fallbackRealmId
  return discovered.data.organization.realmId
}
