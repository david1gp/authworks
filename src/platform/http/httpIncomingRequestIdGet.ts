const incomingRequestIdPattern = /^[A-Za-z0-9._-]{8,128}$/

export function httpIncomingRequestIdGet(headerValue: string | undefined): string | undefined {
  if (headerValue === undefined || !incomingRequestIdPattern.test(headerValue)) return undefined
  return headerValue
}
