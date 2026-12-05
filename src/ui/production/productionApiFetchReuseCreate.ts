export type ProductionApiFetch = (input: string | URL | Request, init?: RequestInit) => Promise<Response>

/** Paths whose GET responses must never be shared: CSRF tokens, OAuth flows and sign-out. */
const reuseBypassSegments = ["oauth2"]
const reuseBypassPathSuffixes = ["/sessions/csrf", "/sessions/logout"]

/** Upper bound on retained settled responses; the oldest insertion is evicted first. */
const maxSettledEntries = 50

/**
 * Creates a browser fetch that shares identical GET requests within one page load.
 *
 * - Identical GETs (same URL, credentials, cache mode and headers) share one in-flight request.
 * - A successful response may be reused for `windowMs` after it settles, so immediate sequential duplicates
 *   from the bootstrap and page states collapse into one request.
 * - Every consumer receives its own clone, because a Response body can be read only once.
 * - Any non-GET request clears the whole map, before and after it runs, so a mutation is never masked by a
 *   stale read.
 * - Failures are never kept, `cache: "no-store"` requests and CSRF, OAuth and sign-out paths always bypass.
 * - Expired settled responses are pruned on every GET, and the settled map holds at most `maxSettledEntries`.
 *
 * This lives in the production UI only. The published client libraries keep their plain `fetch` behavior.
 */
export function productionApiFetchReuseCreate(options: {
  readonly baseFetch: ProductionApiFetch
  readonly now: () => number
  readonly windowMs: number
}): {
  readonly clear: () => void
  readonly fetch: ProductionApiFetch
  readonly settledSize: () => number
} {
  const inFlight = new Map<string, Promise<Response>>()
  const settled = new Map<string, { readonly expiresAt: number; readonly response: Response }>()
  let generation = 0

  const clear = () => {
    generation += 1
    inFlight.clear()
    settled.clear()
  }

  const fetchReuse: ProductionApiFetch = async (input, init) => {
    const method = (init?.method ?? "GET").toUpperCase()
    if (method !== "GET") {
      clear()
      try {
        return await options.baseFetch(input, init)
      } finally {
        clear()
      }
    }
    if (!isReusableInput(input) || init?.cache === "no-store") return options.baseFetch(input, init)

    const url = new URL(String(input))
    if (isBypassPath(url.pathname)) return options.baseFetch(input, init)

    const key = requestKeyCreate(url, init)
    const now = options.now()
    settledPrune(now)
    const reusable = settled.get(key)
    if (reusable !== undefined && reusable.expiresAt > now) return reusable.response.clone()
    settled.delete(key)

    const shared = inFlight.get(key)
    if (shared !== undefined) return (await shared).clone()

    const startedGeneration = generation
    const pending = options.baseFetch(input, init)
    inFlight.set(key, pending)
    let response: Response
    try {
      response = await pending
    } catch (error) {
      if (inFlight.get(key) === pending) inFlight.delete(key)
      throw error
    }
    if (inFlight.get(key) === pending) inFlight.delete(key)
    if (response.ok && startedGeneration === generation) settledStore(key, response)
    return response.clone()
  }

  function settledPrune(now: number): void {
    for (const [key, entry] of settled) if (entry.expiresAt <= now) settled.delete(key)
  }

  function settledStore(key: string, response: Response): void {
    settled.delete(key)
    settled.set(key, { expiresAt: options.now() + options.windowMs, response })
    const oldest = settled.keys().next()
    if (settled.size > maxSettledEntries && oldest.done !== true) settled.delete(oldest.value)
  }

  return { clear, fetch: fetchReuse, settledSize: () => settled.size }
}

function isReusableInput(input: string | URL | Request): input is string | URL {
  return typeof input === "string" || input instanceof URL
}

function isBypassPath(pathname: string): boolean {
  return (
    pathname.split("/").some((segment) => reuseBypassSegments.includes(segment)) ||
    reuseBypassPathSuffixes.some((suffix) => pathname.endsWith(suffix))
  )
}

function requestKeyCreate(url: URL, init: RequestInit | undefined): string {
  const headers = [...new Headers(init?.headers).entries()].sort(([left], [right]) => left.localeCompare(right))
  return JSON.stringify([url.toString(), init?.credentials ?? "same-origin", init?.cache ?? "default", headers])
}
