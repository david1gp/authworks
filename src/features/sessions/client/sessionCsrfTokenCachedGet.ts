import type { Result } from "#result"
import { sessionCsrfTokenCacheKeyGet } from "./sessionCsrfTokenCacheKeyGet.js"
import { sessionCsrfTokenCacheStore } from "./sessionCsrfTokenCacheStore.js"
import { sessionCsrfTokenGet } from "./sessionCsrfTokenGet.js"

type SessionCsrfTokenOptions = Parameters<typeof sessionCsrfTokenGet>[0]

/**
 * Returns the realm's browser CSRF token, fetching it at most once while it stays valid. Concurrent callers share one
 * in-flight request; a failed fetch is evicted so the next caller retries.
 */
export function sessionCsrfTokenCachedGet(options: SessionCsrfTokenOptions): Promise<Result<string>> {
  const key = sessionCsrfTokenCacheKeyGet(options)
  const cached = sessionCsrfTokenCacheStore.get(key)
  if (cached !== undefined) return cached
  const pending: Promise<Result<string>> = sessionCsrfTokenGet(options).then((result) => {
    if (!result.success && sessionCsrfTokenCacheStore.get(key) === pending) sessionCsrfTokenCacheStore.delete(key)
    return result
  })
  sessionCsrfTokenCacheStore.set(key, pending)
  return pending
}
