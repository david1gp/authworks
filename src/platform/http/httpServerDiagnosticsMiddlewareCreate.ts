import type { MiddlewareHandler } from "hono"
import { httpDiagnosticPathCreate } from "./httpDiagnosticPathCreate.js"
import { httpDiagnosticSkipVariable } from "./httpDiagnosticSkipVariable.js"
import { httpIncomingRequestIdGet } from "./httpIncomingRequestIdGet.js"

type HttpServerDiagnostic = {
  readonly event: "authworks.http.error" | "authworks.http.request"
  readonly code?: string
  readonly durationMs: number
  readonly method: string
  readonly op?: string
  readonly path: string
  readonly requestId: string
  readonly status: number
}

export function httpServerDiagnosticsMiddlewareCreate(
  options: { readonly enabled?: boolean; readonly log?: (diagnostic: HttpServerDiagnostic) => void } = {},
): MiddlewareHandler {
  const log = options.log ?? httpServerDiagnosticConsoleLog
  return async (context, next) => {
    // The request id is always assigned and echoed, even when diagnostics logging is disabled.
    const requestId = httpIncomingRequestIdGet(context.req.header("x-request-id")) ?? crypto.randomUUID()
    context.set("httpRequestId", requestId)
    context.header("x-request-id", requestId)
    const startedAt = performance.now()
    if (options.enabled === false) {
      await next()
      return
    }

    try {
      await next()
    } catch (error) {
      log(
        httpServerDiagnosticCreate({
          context,
          durationMs: performance.now() - startedAt,
          event: "authworks.http.error",
          requestId,
          status: 500,
        }),
      )
      throw error
    }

    const status = context.res.status
    if (status < 400 && context.get(httpDiagnosticSkipVariable) === true) return
    log(
      httpServerDiagnosticCreate({
        context,
        durationMs: performance.now() - startedAt,
        event: status >= 400 ? "authworks.http.error" : "authworks.http.request",
        requestId,
        status,
      }),
    )
  }
}

function httpServerDiagnosticConsoleLog(diagnostic: HttpServerDiagnostic): void {
  if (diagnostic.event === "authworks.http.error") console.error(diagnostic)
  else console.info(diagnostic)
}

function httpServerDiagnosticCreate(input: {
  readonly context: Parameters<MiddlewareHandler>[0]
  readonly durationMs: number
  readonly event: HttpServerDiagnostic["event"]
  readonly requestId: string
  readonly status: number
}): HttpServerDiagnostic {
  const operation = httpServerDiagnosticOperationGet(input.context)
  const code = input.status >= 400 ? httpServerDiagnosticErrorCodeGet(input.context) : undefined
  return {
    durationMs: Math.max(0, Math.round(input.durationMs)),
    event: input.event,
    method: input.context.req.method,
    path: httpDiagnosticPathCreate(input.context.req.raw.url),
    requestId: input.requestId,
    status: input.status,
    ...(code === undefined ? {} : { code }),
    ...(operation === undefined ? {} : { op: operation }),
  }
}

function httpServerDiagnosticErrorCodeGet(context: Parameters<MiddlewareHandler>[0]): string | undefined {
  const code = context.get("httpErrorCode")
  return typeof code === "string" && /^[a-z][a-z0-9_.-]{0,127}$/i.test(code) ? code : undefined
}

function httpServerDiagnosticOperationGet(context: Parameters<MiddlewareHandler>[0]): string | undefined {
  const errorOperation = context.get("httpOperation")
  if (typeof errorOperation === "string" && /^[a-z][a-z0-9_.-]{0,127}$/i.test(errorOperation)) return errorOperation
  const routePath = context.req.routePath
  return !routePath.includes("*") && routePath.length > 0 && routePath.length <= 256 ? routePath : undefined
}
