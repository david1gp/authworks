import { httpRequestIdCreate } from "./httpRequestIdCreate.js"

const sentRequestIdPattern = /^[A-Za-z0-9._-]{8,128}$/

/** Keeps a valid caller-supplied `x-request-id`, otherwise sets a new one. Returns the id that is sent. */
export function httpRequestIdHeaderSet(headers: Headers): string {
  const existing = headers.get("x-request-id")
  const requestId = existing !== null && sentRequestIdPattern.test(existing) ? existing : httpRequestIdCreate()
  headers.set("x-request-id", requestId)
  return requestId
}
