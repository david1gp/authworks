import type { ResultErr } from "#result"
import { resultErrorDetailsParse } from "../../platform/errors/resultErrorDetailsParse.js"
import type { ProductionErrorDetailValue } from "./productionErrorDetailValueSchema.js"

/** Builds the message, code, request id and status shown for a failed API Result. */
export function productionErrorDetailGet(result: ResultErr): ProductionErrorDetailValue {
  const requestId = resultErrorDetailsParse(result)?.requestId
  return {
    ...(result.code === undefined ? {} : { code: result.code }),
    message: result.errorMessage,
    ...(typeof requestId === "string" ? { requestId } : {}),
    ...(result.statusCode === undefined ? {} : { status: result.statusCode }),
  }
}
