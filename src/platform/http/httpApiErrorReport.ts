import type { ResultErr } from "#result"
import { resultErrorDetailsParse } from "../errors/resultErrorDetailsParse.js"
import { httpApiErrorSink } from "./httpApiErrorSink.js"
import { httpDiagnosticPathCreate } from "./httpDiagnosticPathCreate.js"

/** Reports a failed API Result to the installed sink, at most once per call site. */
export function httpApiErrorReport(
  result: ResultErr,
  request: { readonly method: string; readonly path: string },
): void {
  const sink = httpApiErrorSink.current
  if (sink === undefined) return
  const requestId = resultErrorDetailsParse(result)?.requestId
  sink({
    code: result.code,
    method: request.method.toUpperCase(),
    op: result.op,
    path: httpDiagnosticPathCreate(request.path),
    requestId: typeof requestId === "string" ? requestId : undefined,
    status: result.statusCode,
  })
}
