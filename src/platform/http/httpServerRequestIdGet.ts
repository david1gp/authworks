import type { Context } from "hono"

/** Request id assigned by the diagnostics middleware; falls back to a fresh id when that middleware is absent. */
export function httpServerRequestIdGet(context: Context): string {
  const requestId = context.get("httpRequestId")
  return typeof requestId === "string" && requestId.length > 0 ? requestId : crypto.randomUUID()
}
