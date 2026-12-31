import { type ExternalIdentityJwksCache, externalIdentityJwksCacheCreate } from "./externalIdentityJwksCacheCreate.js"

const caches = new WeakMap<typeof fetch, ExternalIdentityJwksCache>()

export function externalIdentityJwksCacheForFetchGet(fetcher: typeof fetch): ExternalIdentityJwksCache {
  const cache = caches.get(fetcher) ?? externalIdentityJwksCacheCreate({ fetch: fetcher })
  caches.set(fetcher, cache)
  return cache
}
