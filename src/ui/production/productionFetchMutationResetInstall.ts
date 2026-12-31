import { productionApiFetchReset } from "./productionApiFetchReset.js"
import { productionPageMemory } from "./productionPageMemory.js"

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
