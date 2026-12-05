import { sessionCsrfTokenCacheKeyGet } from "./sessionCsrfTokenCacheKeyGet.js"
import { sessionCsrfTokenCacheStore } from "./sessionCsrfTokenCacheStore.js"

/** Drops the cached token so the next CSRF-protected request fetches a fresh one. */
export function sessionCsrfTokenCacheInvalidate(options: { readonly baseUrl: string; readonly realmId: string }): void {
  sessionCsrfTokenCacheStore.delete(sessionCsrfTokenCacheKeyGet(options))
}
