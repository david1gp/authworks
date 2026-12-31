import type { Result } from "#result"

export const sessionCsrfTokenCacheStore = new Map<string, Promise<Result<string>>>()
