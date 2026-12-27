import type { Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import type { ExternalIdentityCallbackFailure } from "./externalIdentityCallbackFailureSchema.js"
import { externalIdentityProviderFailureCreate } from "./externalIdentityProviderFailureCreate.js"

/** Lifetime of fetched keys when the provider sends no `max-age`. */
const lifetimeDefaultMs = 60 * 60 * 1_000
const lifetimeMinimumMs = 5 * 60 * 1_000
const lifetimeMaximumMs = 24 * 60 * 60 * 1_000
/** How long expired keys stay usable while they cannot be refreshed. */
const staleMaximumMs = 6 * 60 * 60 * 1_000
/** Least time between refreshes while usable keys exist, so unknown key IDs cannot flood the provider. */
const refreshIntervalMs = 30 * 1_000
/** Least time before retrying a failed fetch while there are no usable keys. */
const retryIntervalMs = 5 * 1_000

type ExternalIdentityJwk = Readonly<Record<string, unknown>>

export type ExternalIdentityJwksCache = {
  readonly keyGet: (input: {
    readonly keyId: string
    readonly timeoutMs: number
    readonly url: string
  }) => Promise<Result<ExternalIdentityJwk>>
}

type Entry = {
  attemptedAt?: number
  expiresAt: number
  /** Cause of the latest refresh; cleared by a successful one. */
  failure?: ExternalIdentityCallbackFailure
  keys?: ReadonlyMap<string, ExternalIdentityJwk>
  pending?: Promise<void> | undefined
}

/** In-memory signing keys per JWKS URL. */
export function externalIdentityJwksCacheCreate(options: {
  readonly fetch: typeof fetch
  readonly now?: () => number
}): ExternalIdentityJwksCache {
  const now = options.now ?? Date.now
  const entries = new Map<string, Entry>()

  const refresh = async (entry: Entry, url: string, timeoutMs: number): Promise<void> => {
    entry.attemptedAt = now()
    let failure: ExternalIdentityCallbackFailure = { reason: "jwks_unavailable", step: "id_token" }
    try {
      const response = await options.fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
      failure = { providerStatus: response.status, reason: "jwks_unavailable", step: "id_token" }
      const keys = response.ok ? keysParse((await response.json()) as unknown) : null
      if (keys === null) {
        entry.failure = failure
        return
      }
      entry.keys = keys
      entry.expiresAt = now() + lifetimeGet(response.headers)
      delete entry.failure
    } catch (_error) {
      entry.failure = failure
    }
  }

  return {
    async keyGet({ keyId, timeoutMs, url }) {
      const entry = entries.get(url) ?? { expiresAt: 0 }
      entries.set(url, entry)
      const cached = entry.keys?.get(keyId)
      if (cached !== undefined && now() < entry.expiresAt) return resultCreate(cached)

      const usable = entry.keys !== undefined && now() < entry.expiresAt + staleMaximumMs
      const interval = usable ? refreshIntervalMs : entry.failure === undefined ? 0 : retryIntervalMs
      if (entry.pending === undefined && (entry.attemptedAt === undefined || now() - entry.attemptedAt >= interval))
        entry.pending = refresh(entry, url, timeoutMs).finally(() => {
          entry.pending = undefined
        })
      await entry.pending

      const key = entry.keys?.get(keyId)
      if (key !== undefined && now() < entry.expiresAt + staleMaximumMs) return resultCreate(key)
      return externalIdentityProviderFailureCreate(
        "The external provider identity response is invalid.",
        "external-identities.invalid",
        entry.failure ?? { reason: "id_token_invalid", step: "id_token" },
      )
    },
  }
}

/** Returns null unless the document holds at least one key with a key ID. */
function keysParse(document: unknown): ReadonlyMap<string, ExternalIdentityJwk> | null {
  if (typeof document !== "object" || document === null) return null
  const candidates = (document as Record<string, unknown>).keys
  if (!Array.isArray(candidates)) return null
  const keys = new Map<string, ExternalIdentityJwk>()
  for (const candidate of candidates) {
    if (typeof candidate !== "object" || candidate === null || Array.isArray(candidate)) continue
    const keyId = (candidate as Record<string, unknown>).kid
    if (typeof keyId === "string" && keyId.length > 0 && !keys.has(keyId))
      keys.set(keyId, candidate as ExternalIdentityJwk)
  }
  return keys.size === 0 ? null : keys
}

function lifetimeGet(headers: Headers): number {
  const cacheControl = headers.get("cache-control") ?? ""
  if (/(?:^|,)\s*no-(?:cache|store)\b/i.test(cacheControl)) return lifetimeMinimumMs
  const maxAge = /(?:^|,)\s*max-age\s*=\s*"?(\d+)/i.exec(cacheControl)?.[1]
  if (maxAge === undefined) return lifetimeDefaultMs
  const age = Number(headers.get("age") ?? 0)
  const remainingMs = (Number(maxAge) - (Number.isFinite(age) && age > 0 ? age : 0)) * 1_000
  return Math.min(Math.max(remainingMs, lifetimeMinimumMs), lifetimeMaximumMs)
}
