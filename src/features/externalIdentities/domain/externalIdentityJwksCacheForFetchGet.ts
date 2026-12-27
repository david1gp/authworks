import { type ExternalIdentityJwksCache, externalIdentityJwksCacheCreate } from "./externalIdentityJwksCacheCreate.js"

const caches = new WeakMap<typeof fetch, ExternalIdentityJwksCache>()

/**
 * One cache per fetch implementation: sign-in callbacks and Apple notifications share keys in a server
 * process, while separately injected fetches never see each other's keys.
 */
export function externalIdentityJwksCacheForFetchGet(fetcher: typeof fetch): ExternalIdentityJwksCache {
  const cache = caches.get(fetcher) ?? externalIdentityJwksCacheCreate({ fetch: fetcher })
  caches.set(fetcher, cache)
  return cache
}
