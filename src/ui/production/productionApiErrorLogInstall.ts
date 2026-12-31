import { httpApiErrorSink } from "../../platform/http/httpApiErrorSink.js"

export function productionApiErrorLogInstall(): void {
  httpApiErrorSink.current = (report) => console.error({ event: "authworks.api.error", ...report })
}
