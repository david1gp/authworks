import type { Context } from "hono"

export function httpServerRequestIdGet(context: Context): string {
  const requestId = context.get("httpRequestId")
  return typeof requestId === "string" && requestId.length > 0 ? requestId : crypto.randomUUID()
}
