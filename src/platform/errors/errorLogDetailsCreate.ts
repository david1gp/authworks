export type ErrorLogDetails = {
  readonly errorName: string
  readonly errorMessage: string
  readonly stack?: string
  readonly cause?: ErrorLogDetails | string
}

const maxMessageLength = 500
const maxStackLength = 4000
const maxCauseDepth = 3

/** Structured, length-capped description of a thrown value for server logs. Never used in response bodies. */
export function errorLogDetailsCreate(error: unknown, depth = 0): ErrorLogDetails {
  if (!(error instanceof Error)) {
    return { errorName: typeof error, errorMessage: truncate(String(error), maxMessageLength) }
  }
  const cause = error.cause
  let causeDetails: ErrorLogDetails | string | undefined
  if (cause !== undefined) {
    causeDetails =
      depth < maxCauseDepth
        ? errorLogDetailsCreate(cause, depth + 1)
        : truncate(String(cause instanceof Error ? cause.name : typeof cause), maxMessageLength)
  }
  return {
    errorName: error.name,
    errorMessage: truncate(error.message, maxMessageLength),
    ...(error.stack === undefined ? {} : { stack: truncate(error.stack, maxStackLength) }),
    ...(causeDetails === undefined ? {} : { cause: causeDetails }),
  }
}

function truncate(value: string, maxLength: number): string {
  return value.length <= maxLength ? value : `${value.slice(0, maxLength)}...`
}
