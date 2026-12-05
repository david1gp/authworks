import type * as v from "valibot"
import type { Result, ResultErr } from "#result"
import { httpApiClientRequest } from "../../../platform/http/httpApiClientRequest.js"
import { sessionBrowserModeHeaderName } from "../public/sessionBrowserModeHeaderName.js"
import { sessionCsrfTokenCachedGet } from "./sessionCsrfTokenCachedGet.js"
import { sessionCsrfTokenCacheDeleteIf } from "./sessionCsrfTokenCacheDeleteIf.js"
import { sessionCsrfTokenCacheInvalidate } from "./sessionCsrfTokenCacheInvalidate.js"

type SessionBrowserFetch = (input: string | URL | Request, init?: RequestInit) => Promise<Response>

type SessionBrowserRequestOptions<T> = {
  readonly baseUrl: string
  readonly fetch?: SessionBrowserFetch
  readonly init: RequestInit
  readonly op: string
  readonly path: string
  readonly realmId: string
  readonly schema: v.GenericSchema<T>
}

// Message the server's session middleware returns for a missing or mismatched CSRF token (403 `forbidden`).
const csrfMismatchMessage = "The CSRF token is invalid."

/**
 * Sends a browser-session request. The server checks CSRF only for unsafe methods (mirrors
 * sessionProtectedMiddlewareCreate), so safe reads skip the token. Unsafe requests use the cached token and retry
 * once with a fresh token when the server reports a CSRF mismatch. Sign-out drops the cached token.
 */
export async function sessionBrowserRequest<T>(options: SessionBrowserRequestOptions<T>): Promise<Result<T>> {
  const result = await sessionBrowserRequestWithCsrf(options)
  if (options.path.endsWith("/sessions/logout")) sessionCsrfTokenCacheInvalidate(options)
  return result
}

async function sessionBrowserRequestWithCsrf<T>(options: SessionBrowserRequestOptions<T>): Promise<Result<T>> {
  if (!sessionBrowserMethodIsUnsafe(options.init.method)) return sessionBrowserSend(options, undefined)
  const first = await sessionBrowserSendWithCsrf(options)
  if (first.result.success || !sessionBrowserCsrfMismatchIs(first.result)) return first.result
  sessionCsrfTokenCacheDeleteIf(options, first.tokenPromise)
  const retried = await sessionBrowserSendWithCsrf(options)
  return retried.result
}

async function sessionBrowserSendWithCsrf<T>(
  options: SessionBrowserRequestOptions<T>,
): Promise<{ readonly result: Result<T>; readonly tokenPromise: Promise<Result<string>> }> {
  const tokenPromise = sessionCsrfTokenCachedGet({
    baseUrl: options.baseUrl,
    fetch: options.fetch,
    realmId: options.realmId,
  })
  const csrf = await tokenPromise
  if (!csrf.success) return { result: csrf, tokenPromise }
  return { result: await sessionBrowserSend(options, csrf.data), tokenPromise }
}

function sessionBrowserSend<T>(options: SessionBrowserRequestOptions<T>, csrfToken: string | undefined) {
  const headers = new Headers(options.init.headers)
  if (csrfToken !== undefined) headers.set("x-csrf-token", csrfToken)
  headers.set(sessionBrowserModeHeaderName, "true")
  return httpApiClientRequest({
    baseUrl: options.baseUrl,
    fetch: options.fetch,
    init: { ...options.init, credentials: "include", headers },
    op: options.op,
    path: options.path,
    schema: options.schema,
  })
}

function sessionBrowserMethodIsUnsafe(method: string | undefined): boolean {
  return !["GET", "HEAD", "OPTIONS"].includes((method ?? "GET").toUpperCase())
}

function sessionBrowserCsrfMismatchIs(result: ResultErr): boolean {
  return result.statusCode === 403 && result.errorMessage === csrfMismatchMessage
}
