export type ProductionApiFetch = (input: string | URL | Request, init?: RequestInit) => Promise<Response>

const reuseBypassSegments = ["oauth2"]
const reuseBypassPathSuffixes = ["/sessions/csrf", "/sessions/logout"]
const inFlightOnlySegments = ["sessions", "me", "events"]

const maxSettledEntries = 100

export function productionApiFetchReuseCreate(options: {
  readonly baseFetch: ProductionApiFetch
  readonly now: () => number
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

function requestKeyCreate(url: URL, init: RequestInit | undefined, pageOrigin: string | undefined): string {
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
