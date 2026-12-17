import type { MiddlewareHandler } from "hono"
import { httpErrorResponseCreate } from "../../../platform/http/httpErrorResponseCreate.js"
import { httpErrorStatusGet } from "../../../platform/http/httpErrorStatusGet.js"
import { sessionRequestOriginValidate } from "../domain/sessionRequestOriginValidate.js"
import { sessionBrowserModeRequested } from "./sessionBrowserModeRequested.js"

type SessionBrowserModeOriginMiddlewareOptions = {
  readonly browserMode?: boolean
  readonly publicOrigin: string
}

/**
 * Defense in depth for cookie-mode (browser) requests that are not covered by the authenticated session middleware
 * (password login, registration, MFA challenge, passkey login, email OTP, ...): an unsafe request in browser mode that
 * carries an `Origin` header must match the configured public origin, exactly as the CSRF origin check of
 * `sessionProtectedMiddlewareCreate` requires. Requests without an `Origin` header (CLI, API, bearer clients) and
 * requests that did not opt into browser mode are unaffected.
 */
export function sessionBrowserModeOriginMiddlewareCreate(
  options: SessionBrowserModeOriginMiddlewareOptions,
): MiddlewareHandler {
  return async (context, next) => {
    if (
      !["GET", "HEAD", "OPTIONS"].includes(context.req.method.toUpperCase()) &&
      sessionBrowserModeRequested(context, options.browserMode) &&
      context.req.header("origin") !== undefined
    ) {
      const origin = sessionRequestOriginValidate(context.req.raw, options.publicOrigin)
      if (!origin.success || !origin.data)
        return context.json(
          httpErrorResponseCreate("forbidden", "The request origin is invalid."),
          httpErrorStatusGet("forbidden") as 403,
        )
    }
    return next()
  }
}
