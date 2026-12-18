export type ProductionApiFetch = (input: string | URL | Request, init?: RequestInit) => Promise<Response>

/** GETs never shared or reused: OAuth flows. Matched per path segment. */
const reuseBypassSegments = ["oauth2"]
/** GETs never shared or reused: CSRF and sign-out. */
const reuseBypassPathSuffixes = ["/sessions/csrf", "/sessions/logout"]
/**
 * Session-state and event GETs (`/sessions/current`, `/me`, `/me/**`, `/events`) may share an identical request that is
 * still in flight, so concurrent duplicates collapse, but a settled response is never kept for a later read.
 */
const inFlightOnlySegments = ["sessions", "me", "events"]

/** Upper bound on retained settled responses; the oldest insertion is evicted first. */
const maxSettledEntries = 100

/**
 * Creates a browser fetch that shares identical GET requests within one page load.
 *
 * - Identical GETs (same URL, credentials, cache mode and headers) share one in-flight request.
 * - A successful response may be reused for `ttlForPath(pathname)` after it settles (default `windowMs`), so
 *   immediate sequential duplicates from the bootstrap and page states collapse into one request, and slow-changing
 *   lookups can stay reusable across client navigation.
 * - Session-state and event GETs share only while in flight and are never kept after settling.
 * - Every consumer receives its own clone, because a Response body can be read only once.
 * - Any non-GET request clears the whole map, before and after it runs, so a mutation is never masked by a
 *   stale read.
 * - Failures are never kept. `cache: "no-store"` requests and OAuth, CSRF and sign-out paths always bypass.
 * - Expired settled responses are pruned on every GET, and the settled map holds at most `maxSettledEntries`.
 *
 * This lives in the production UI only. The published client libraries keep their plain `fetch` behavior.
 */
export function productionApiFetchReuseCreate(options: {
  readonly baseFetch: ProductionApiFetch
  readonly now: () => number
  /** Origin of the page; defaults to `globalThis.location.origin`, read per request. */
  readonly pageOrigin?: () => string | undefined
  readonly ttlForPath?: (pathname: string) => number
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
    const inFlightOnly = isInFlightOnlyPath(url.pathname)

    const key = requestKeyCreate(url, init, options.pageOrigin?.() ?? globalThis.location?.origin)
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
    if (response.ok && !inFlightOnly && startedGeneration === generation) settledStore(key, response, url.pathname)
    return response.clone()
  }

  function settledPrune(now: number): void {
    for (const [key, entry] of settled) if (entry.expiresAt <= now) settled.delete(key)
  }

  function settledStore(key: string, response: Response, pathname: string): void {
    const ttl = options.ttlForPath === undefined ? options.windowMs : options.ttlForPath(pathname)
    settled.delete(key)
    settled.set(key, { expiresAt: options.now() + ttl, response })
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

function isInFlightOnlyPath(pathname: string): boolean {
  return pathname.split("/").some((segment) => inFlightOnlySegments.includes(segment))
}

/**
 * Identical requests share one key. Header names are already lowercased by `Headers`, and their order is normalized.
 * The per-call `x-request-id` is left out of the key.
 * For a same-origin URL, `include` and `same-origin` send the same cookies, so they share a key. Cross-origin
 * requests and `omit` keep their own credential mode.
 */
function requestKeyCreate(url: URL, init: RequestInit | undefined, pageOrigin: string | undefined): string {
  // Each logical call sends its own `x-request-id`; it must not split otherwise identical reads.
  const headers = [...new Headers(init?.headers).entries()]
    .filter(([name]) => name !== "x-request-id")
    .sort(([left], [right]) => left.localeCompare(right))
  return JSON.stringify([
    url.toString(),
    credentialsKeyGet(init?.credentials ?? "same-origin", url, pageOrigin),
    init?.cache ?? "default",
    headers,
  ])
}

function credentialsKeyGet(credentials: RequestCredentials, url: URL, pageOrigin: string | undefined): string {
  if (credentials === "include" && pageOrigin !== undefined && url.origin === pageOrigin) return "same-origin"
  return credentials
}
