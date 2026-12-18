import { httpDiagnosticPathCreate } from "../../platform/http/httpDiagnosticPathCreate.js"
import { productionErrorLogEntryCreate } from "./productionErrorLogEntryCreate.js"

/** Logs an error caught by an `Errored` boundary with the redacted route path. */
export function productionErrorBoundaryLog(error: unknown, boundary: string): void {
  console.error({
    boundary,
    event: "ui.error",
    kind: "boundary",
    path: httpDiagnosticPathCreate(globalThis.location?.pathname ?? "/"),
    ...productionErrorLogEntryCreate(error),
  })
}
