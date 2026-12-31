import { httpDiagnosticPathCreate } from "../../platform/http/httpDiagnosticPathCreate.js"
import { productionErrorLogEntryCreate } from "./productionErrorLogEntryCreate.js"

export function productionErrorBoundaryLog(error: unknown, boundary: string): void {
  console.error({
    boundary,
    event: "ui.error",
    kind: "boundary",
    path: httpDiagnosticPathCreate(globalThis.location?.pathname ?? "/"),
    ...productionErrorLogEntryCreate(error),
  })
}
