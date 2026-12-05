import { productionApiFetchReset } from "./productionApiFetchReset.js"
import { productionPageMemory } from "./productionPageMemory.js"

/**
 * Wraps the global fetch so every non-GET request, from any client, drops the shared GET reuse and every page
 * snapshot. Clients that do not use `productionApiFetch` (login, account, profile) still mutate server state;
 * without this, a read reused within the short window or a snapshot shown on a revisit could predate their write.
 * Sign-out is a non-GET request too, so the snapshots of the signed-out user are dropped as well.
 */
export function productionFetchMutationResetInstall(target: { fetch: typeof fetch }): void {
  const baseFetch = target.fetch.bind(target)
  const wrapped = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase()
    if (method === "GET" || method === "HEAD") return baseFetch(input, init)
    productionPageMemory.clear()
    productionApiFetchReset()
    try {
      return await baseFetch(input, init)
    } finally {
      productionPageMemory.clear()
      productionApiFetchReset()
    }
  }
  target.fetch = Object.assign(wrapped, { preconnect: baseFetch.preconnect }) as typeof fetch
}
