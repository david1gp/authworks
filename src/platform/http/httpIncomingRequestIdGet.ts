const incomingRequestIdPattern = /^[A-Za-z0-9._-]{8,128}$/

/** Returns the caller's `x-request-id` only when it is safe to echo and log; otherwise undefined. */
export function httpIncomingRequestIdGet(headerValue: string | undefined): string | undefined {
  if (headerValue === undefined || !incomingRequestIdPattern.test(headerValue)) return undefined
  return headerValue
}
