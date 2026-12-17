import type { BrowserContext, ConsoleMessage, Page, Route, WebError } from "@playwright/test"
import { e2eApiProxyPrefixes } from "./e2eApiProxyPrefixes.js"

/** An explicitly allowed unmocked API request. `pattern` is tested against `"<METHOD> <pathname>"`. */
export type E2eApiPassthroughAllowance = {
  readonly pattern: RegExp
  readonly reason: string
}

/** An explicitly allowed client "invalid response" diagnostic. `pattern` is tested against `"<path> <op>"`. */
export type E2eInvalidResponseAllowance = {
  readonly pattern: RegExp
  readonly reason: string
}

export type E2eLocalApiGuardOptions = {
  /** Origin of the vite UI (the Playwright `baseURL`). Requests to other origins are never API passthroughs. */
  readonly baseOrigin: string | undefined
  readonly invalidResponseAllowed: readonly E2eInvalidResponseAllowance[]
  readonly passthroughAllowed: readonly E2eApiPassthroughAllowance[]
}

export type E2eLocalApiGuard = {
  /** Stops listening and returns one human-readable line per violation (empty when clean). */
  readonly finish: () => Promise<readonly string[]>
}

const e2eApiPrefixPattern = new RegExp(
  `^(?:${e2eApiProxyPrefixes.map((prefix) => prefix.replaceAll(".", "\\.")).join("|")})(?:/|$)`,
)

const e2eApiUrlPattern = new RegExp(
  `^https?://[^/]+(?:${e2eApiProxyPrefixes.map((prefix) => prefix.replaceAll(".", "\\.")).join("|")})(?:/|$|\\?)`,
)

const e2eInvalidResponseEvent = "authworks.api.invalid-response"

/**
 * Makes a local (mocked) suite fail when the page reaches the Authworks API without a mock, or when the UI
 * API client reports an invalid (schema-mismatching) response.
 *
 * - Catch-all context route for API prefixes at lowest priority: only requests that no `page.route` /
 *   `context.route` mock handled (or that handlers `fallback()`) reach it. They are answered with 502 instead of
 *   silently reaching the vite proxy, and recorded.
 * - `route.continue()` inside a page/context route handler also bypasses all other handlers and goes to the
 *   vite proxy, so handlers are wrapped and a `continue()` of an API-prefixed request is recorded too.
 * - Console `authworks.api.invalid-response` diagnostics (UI client schema parsing) and page errors are recorded.
 */
export async function e2eLocalApiGuardInstall(
  context: BrowserContext,
  options: E2eLocalApiGuardOptions,
): Promise<E2eLocalApiGuard> {
  const passthroughs = new Map<string, number>()
  const invalidResponses: string[] = []
  const pending: Promise<void>[] = []

  const apiRequestKeyGet = (method: string, rawUrl: string): string | undefined => {
    let url: URL
    try {
      url = new URL(rawUrl)
    } catch {
      return undefined
    }
    if (options.baseOrigin !== undefined && url.origin !== options.baseOrigin) return undefined
    if (!e2eApiPrefixPattern.test(url.pathname)) return undefined
    return `${method} ${url.pathname}`
  }

  const passthroughRecord = (method: string, rawUrl: string): boolean => {
    const key = apiRequestKeyGet(method, rawUrl)
    if (key === undefined) return false
    if (options.passthroughAllowed.some((allowance) => allowance.pattern.test(key))) return true
    passthroughs.set(key, (passthroughs.get(key) ?? 0) + 1)
    return false
  }

  const routeWrap = (route: Route): Route =>
    new Proxy(route, {
      get(target, property) {
        const value = Reflect.get(target, property, target)
        if (typeof value !== "function") return value
        if (property === "continue")
          return (...args: unknown[]) => {
            passthroughRecord(target.request().method(), target.request().url())
            return (value as (...a: unknown[]) => unknown).apply(target, args)
          }
        return value.bind(target)
      },
    })

  const routeOwnerPatch = (owner: Page | BrowserContext): void => {
    const original = owner.route.bind(owner) as (url: unknown, handler: unknown, routeOptions?: unknown) => unknown
    ;(owner as { route: unknown }).route = (url: unknown, handler: unknown, routeOptions?: unknown) =>
      original(
        url,
        typeof handler === "function"
          ? (route: Route, request: unknown) => (handler as (...a: unknown[]) => unknown)(routeWrap(route), request)
          : handler,
        routeOptions,
      )
  }

  routeOwnerPatch(context)
  for (const page of context.pages()) routeOwnerPatch(page)
  context.on("page", routeOwnerPatch)

  // Registered first and on the context: page routes and later context routes take precedence over it. A URL
  // regex (not a predicate function) keeps request interception cheap: predicate matchers made navigations slow.
  await context.route(e2eApiUrlPattern, async (route) => {
    const request = route.request()
    if (passthroughRecord(request.method(), request.url())) {
      await route.continue()
      return
    }
    await route.fulfill({
      body: JSON.stringify({ error: "e2e-guard-unmocked-api-request" }),
      contentType: "application/json",
      status: 502,
    })
  })

  const consoleHandler = (message: ConsoleMessage): void => {
    if (message.type() !== "error") return
    pending.push(invalidResponseCheck(message))
  }

  async function invalidResponseCheck(message: ConsoleMessage): Promise<void> {
    let diagnostic: { readonly event?: unknown; readonly op?: unknown; readonly path?: unknown } | undefined
    if (message.text().includes(e2eInvalidResponseEvent)) diagnostic = { event: e2eInvalidResponseEvent }
    try {
      const first = message.args()[0]
      if (first !== undefined) {
        const value: unknown = await first.jsonValue()
        if (
          typeof value === "object" &&
          value !== null &&
          (value as { event?: unknown }).event === e2eInvalidResponseEvent
        )
          diagnostic = value
      }
    } catch {
      // Non-serializable argument: the text check above is the fallback.
    }
    if (diagnostic === undefined) return
    // Without a readable argument (page already navigated away) fall back to the logged text.
    const path = diagnostic.path ?? /path: ([^,}]+)/.exec(message.text())?.[1] ?? message.text()
    const description = `${String(path)} ${String(diagnostic.op ?? "")}`.trim()
    if (options.invalidResponseAllowed.some((allowance) => allowance.pattern.test(description))) return
    invalidResponses.push(description)
  }

  const webErrorHandler = (error: WebError): void => {
    const message = error.error().message
    if (/invalid[- ](?:response|schema)/i.test(message)) invalidResponses.push(`pageerror: ${message}`)
  }

  context.on("console", consoleHandler)
  context.on("weberror", webErrorHandler)

  return {
    finish: async () => {
      await Promise.all(pending)
      context.off("console", consoleHandler)
      context.off("weberror", webErrorHandler)
      return [
        ...[...passthroughs.entries()].map(
          ([key, count]) => `unmocked API request (${count}x): ${key} — add a page.route mock or an allowance`,
        ),
        ...invalidResponses.map((line) => `UI client invalid response: ${line}`),
      ]
    },
  }
}
