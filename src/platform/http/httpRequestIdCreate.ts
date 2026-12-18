/** Browser-generated request id. A UUID matches the server's `x-request-id` pattern; the hex fallback covers non-secure origins. */
export function httpRequestIdCreate(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("")
}
