import { httpDiagnosticPathCreate } from "../../platform/http/httpDiagnosticPathCreate.js"
import { productionErrorLogEntryCreate } from "./productionErrorLogEntryCreate.js"

/** Logs uncaught errors and unhandled promise rejections as structured console entries. */
export function productionWindowErrorLogInstall(target: Window): void {
  target.addEventListener("error", (event) => {
    console.error({
      event: "ui.error",
      kind: "window.error",
      path: httpDiagnosticPathCreate(target.location.pathname),
      ...productionErrorLogEntryCreate(event.error ?? event.message),
    })
  })
  target.addEventListener("unhandledrejection", (event) => {
    console.error({
      event: "ui.error",
      kind: "window.unhandledrejection",
      path: httpDiagnosticPathCreate(target.location.pathname),
      ...productionErrorLogEntryCreate(event.reason),
    })
  })
}
