import type { HttpApiErrorReportEntry } from "./HttpApiErrorReportEntry.js"

export const httpApiErrorSink: { current: ((report: HttpApiErrorReportEntry) => void) | undefined } = {
  current: undefined,
}
