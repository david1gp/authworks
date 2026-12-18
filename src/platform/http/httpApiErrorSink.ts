import type { HttpApiErrorReportEntry } from "./HttpApiErrorReportEntry.js"

/** Receives failed API Results. Only the browser UI installs a sink, so server and CLI use stay silent. */
export const httpApiErrorSink: { current: ((report: HttpApiErrorReportEntry) => void) | undefined } = {
  current: undefined,
}
