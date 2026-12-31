import { sessionCsrfTokenCacheKeyGet } from "./sessionCsrfTokenCacheKeyGet.js"
import { sessionCsrfTokenCacheStore } from "./sessionCsrfTokenCacheStore.js"

export function sessionCsrfTokenCacheInvalidate(options: { readonly baseUrl: string; readonly realmId: string }): void {
  sessionCsrfTokenCacheStore.delete(sessionCsrfTokenCacheKeyGet(options))
}
