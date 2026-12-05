import { productionApiFetchReset } from "./productionApiFetchReset.js"

/**
 * Wraps the global fetch so every non-GET request, from any client, drops the shared GET reuse.
 * Clients that do not use `productionApiFetch` (login, account, profile) still mutate server state;
 * without this, a read reused within the short window could show data from before their write.
 */
export function productionFetchMutationResetInstall(target: { fetch: typeof fetch }): void {
  const baseFetch = target.fetch.bind(target)
  const wrapped = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase()
    if (method === "GET" || method === "HEAD") return baseFetch(input, init)
    productionApiFetchReset()
    try {
      return await baseFetch(input, init)
    } finally {
      productionApiFetchReset()
    }
  }
  target.fetch = Object.assign(wrapped, { preconnect: baseFetch.preconnect }) as typeof fetch
}
