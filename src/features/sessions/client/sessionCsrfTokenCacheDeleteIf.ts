import type { Result } from "#result"
import { sessionCsrfTokenCacheKeyGet } from "./sessionCsrfTokenCacheKeyGet.js"
import { sessionCsrfTokenCacheStore } from "./sessionCsrfTokenCacheStore.js"

export function sessionCsrfTokenCacheDeleteIf(
  options: { readonly baseUrl: string; readonly realmId: string },
  token: Promise<Result<string>>,
): void {
  const key = sessionCsrfTokenCacheKeyGet(options)
  if (sessionCsrfTokenCacheStore.get(key) === token) sessionCsrfTokenCacheStore.delete(key)
}
