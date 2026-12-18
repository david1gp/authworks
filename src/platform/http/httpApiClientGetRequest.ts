import * as v from "valibot"
import type { ResultErr } from "#result"
import { resultErrorCodedCreate } from "../errors/resultErrorCodedCreate.js"
import { Secret } from "../secrets/Secret.js"
import type { HttpGetOptions } from "./HttpGetOptions.js"
import type { HttpGetResult } from "./HttpGetResult.js"
import { httpApiClientErrorResultCreate } from "./httpApiClientErrorResultCreate.js"
import { httpApiErrorReport } from "./httpApiErrorReport.js"
import { httpApiInvalidResponseDiagnosticLog } from "./httpApiInvalidResponseDiagnosticLog.js"
import { httpDateFormat } from "./httpDateFormat.js"
import { httpDateParse } from "./httpDateParse.js"
import { httpRequestIdGet } from "./httpRequestIdGet.js"
import { httpRequestIdHeaderSet } from "./httpRequestIdHeaderSet.js"
import { httpUrlResolve } from "./httpUrlResolve.js"

type HttpApiClientGetRequestOptions<T> = HttpGetOptions & {
  readonly baseUrl: string
  readonly fetch?: (input: string | URL | Request, init?: RequestInit) => Promise<Response>
  readonly init?: RequestInit
  readonly invalidResponseErrorGet?: (body: unknown) => ResultErr | undefined
  readonly invalidResponseMessage?: string
  readonly diagnosticLog?: (diagnostic: Record<string, unknown>) => void
  readonly op: string
  readonly path: string
  readonly responseErrorMessageGet?: (body: unknown, status: number) => string | undefined
  readonly schema: v.GenericSchema<T>
  readonly token?: Secret | string
}

export async function httpApiClientGetRequest<T>(
  options: HttpApiClientGetRequestOptions<T>,
): Promise<HttpGetResult<T>> {
  const init = { ...options.init, method: options.init?.method ?? "GET" }
  const headers = new Headers(init.headers)
  headers.set("accept", "application/json")
  if (init.body !== undefined && !headers.has("content-type"))
    headers.set(
      "content-type",
      init.body instanceof URLSearchParams ? "application/x-www-form-urlencoded" : "application/json",
    )
  if (options.token !== undefined)
    headers.set("authorization", `Bearer ${options.token instanceof Secret ? options.token.valueGet() : options.token}`)
  if (init.cache === "no-store") headers.delete("if-modified-since")
  const sentRequestId = httpRequestIdHeaderSet(headers)
  const method = init.method ?? "GET"
  const failed = (result: ResultErr): ResultErr => {
    httpApiErrorReport(result, { method, path: options.path })
    return result
  }
  if (init.cache !== "no-store") {
    if (options.ifModifiedSince instanceof Date)
      headers.set("if-modified-since", httpDateFormat(options.ifModifiedSince))
    if (typeof options.ifModifiedSince === "string" && options.ifModifiedSince.length > 0)
      headers.set("if-modified-since", options.ifModifiedSince)
  }

  let response: Response
  let body: unknown
  let bodyParseFailed = false
  let requestUrl: URL
  try {
    requestUrl = httpUrlResolve(options.baseUrl, options.path)
    response = await (options.fetch ?? fetch)(requestUrl, {
      ...init,
      headers,
    })
    if (response.status !== 101 && response.status !== 204 && response.status !== 205 && response.status !== 304) {
      try {
        body = await response.json()
      } catch (_error) {
        bodyParseFailed = true
      }
    } else if (response.status !== 304) bodyParseFailed = true
  } catch (_error) {
    return failed(
      resultErrorCodedCreate(options.op, "The server could not be reached.", "platform.unreachable", {
        requestId: sentRequestId,
      }),
    )
  }

  const lastModified = httpDateParse(response.headers.get("last-modified") ?? undefined)
  const responseHeaderRequestId = response.headers.get("x-request-id")
  const requestId =
    responseHeaderRequestId === null ? undefined : httpRequestIdGet(responseHeaderRequestId, () => crypto.randomUUID())
  const responseMetadata = {
    ...(lastModified === undefined ? {} : { lastModified }),
    ...(requestId === undefined ? {} : { requestId }),
  }

  if (response.status === 304) return { ...responseMetadata, status: "unchanged", success: true }
  if (!response.ok) {
    const diagnostic = {
      bodyParseFailed,
      reason: undefined,
      requestId,
      url: requestUrl,
    }
    return failed(
      httpApiClientErrorResultCreate({
        body,
        diagnostic: { ...diagnostic, log: options.diagnosticLog },
        op: options.op,
        requestId: sentRequestId,
        response,
        responseErrorMessageGet: options.responseErrorMessageGet,
      }),
    )
  }

  const parsed = v.safeParse(options.schema, body)
  if (!parsed.success) {
    httpApiInvalidResponseDiagnosticLog({
      issues: bodyParseFailed ? undefined : parsed.issues,
      log: options.diagnosticLog,
      op: options.op,
      reason: bodyParseFailed ? "invalid-json" : "invalid-schema",
      requestId,
      status: response.status,
      url: requestUrl,
    })
    const customError = options.invalidResponseErrorGet?.(body)
    if (customError !== undefined) return failed(customError)
    return failed(
      resultErrorCodedCreate(
        options.op,
        options.invalidResponseMessage ?? "The server returned an invalid response.",
        "platform.invalid-response",
        { requestId: httpRequestIdGet(responseHeaderRequestId ?? undefined, () => sentRequestId) },
      ),
    )
  }
  return { ...responseMetadata, data: parsed.output, status: "current", success: true }
}
