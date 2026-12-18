import type { ErrorHandler } from "hono"
import type { ContentfulStatusCode } from "hono/utils/http-status"
import { errorLogDetailsCreate } from "../errors/errorLogDetailsCreate.js"
import { httpDiagnosticPathCreate } from "./httpDiagnosticPathCreate.js"
import { httpErrorResponseCreate } from "./httpErrorResponseCreate.js"
import { httpServerRequestIdGet } from "./httpServerRequestIdGet.js"

const internalErrorMessage = "The server could not complete the request."

/** Unhandled route errors: structured server log with the request id, JSON body without stack or cause. */
export function httpServerOnErrorCreate(): ErrorHandler {
  return (error, context) => {
    const requestId = httpServerRequestIdGet(context)
    console.error({
      event: "authworks.http.error",
      method: context.req.method,
      path: httpDiagnosticPathCreate(context.req.raw.url),
      requestId,
      ...errorLogDetailsCreate(error),
    })
    context.set("httpErrorCode", "platform.internal")
    const body = httpErrorResponseCreate({
      code: "platform.internal",
      message: internalErrorMessage,
      requestId,
      retryable: false,
      status: 500,
    })
    const response = context.json(body, 500 as ContentfulStatusCode)
    response.headers.set("x-request-id", requestId)
    return response
  }
}
