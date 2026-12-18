import type { NotFoundHandler } from "hono"
import type { ContentfulStatusCode } from "hono/utils/http-status"
import { httpErrorResponseCreate } from "./httpErrorResponseCreate.js"
import { httpServerRequestIdGet } from "./httpServerRequestIdGet.js"

const notFoundMessage = "The requested resource was not found."

/**
 * Unmatched requests. API callers (non-read methods or `Accept: application/json`) get the catalog JSON error body;
 * browser document requests keep the plain 404 so the SPA fallback behaviour is unchanged.
 */
export function httpServerNotFoundCreate(): NotFoundHandler {
  return (context) => {
    const requestId = httpServerRequestIdGet(context)
    context.header("x-request-id", requestId)
    if (!httpServerJsonRequestIs(context.req.method, context.req.header("accept"))) {
      return context.text("404 Not Found", 404)
    }
    context.set("httpErrorCode", "platform.not-found")
    const body = httpErrorResponseCreate({
      code: "platform.not-found",
      message: notFoundMessage,
      requestId,
      retryable: false,
      status: 404,
    })
    return context.json(body, 404 as ContentfulStatusCode)
  }
}

function httpServerJsonRequestIs(method: string, accept: string | undefined): boolean {
  const upperMethod = method.toUpperCase()
  if (upperMethod !== "GET" && upperMethod !== "HEAD") return true
  return accept?.toLowerCase().includes("application/json") === true
}
