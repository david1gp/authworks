import type { Result } from "#result"
import { sessionCsrfTokenCacheKeyGet } from "./sessionCsrfTokenCacheKeyGet.js"
import { sessionCsrfTokenCacheStore } from "./sessionCsrfTokenCacheStore.js"

/**
 * Compare-and-delete: drops the cached token only while it is still the promise that produced the rejected token.
 * A concurrent caller may already have replaced it with a fresh token, which must survive.
 */
export function sessionCsrfTokenCacheDeleteIf(
  options: { readonly baseUrl: string; readonly realmId: string },
  token: Promise<Result<string>>,
): void {
  const key = sessionCsrfTokenCacheKeyGet(options)
  if (sessionCsrfTokenCacheStore.get(key) === token) sessionCsrfTokenCacheStore.delete(key)
}
