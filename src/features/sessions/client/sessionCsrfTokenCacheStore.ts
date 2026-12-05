import type { Result } from "#result"

/** Module-level CSRF token cache, keyed by base URL and realm. Holds the in-flight or settled token promise. */
export const sessionCsrfTokenCacheStore = new Map<string, Promise<Result<string>>>()
