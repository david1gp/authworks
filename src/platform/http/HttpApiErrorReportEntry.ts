/** One failed API Result, without bodies, tokens, or query strings. */
export type HttpApiErrorReportEntry = {
  readonly code?: string
  readonly method: string
  readonly op: string
  readonly path: string
  readonly requestId?: string
  readonly status?: number
}
