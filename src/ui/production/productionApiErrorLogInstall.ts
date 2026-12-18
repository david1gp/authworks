import { httpApiErrorSink } from "../../platform/http/httpApiErrorSink.js"

/** Installs the browser console sink for failed API Results. Called once from the UI entry point only. */
export function productionApiErrorLogInstall(): void {
  httpApiErrorSink.current = (report) => console.error({ event: "authworks.api.error", ...report })
}
