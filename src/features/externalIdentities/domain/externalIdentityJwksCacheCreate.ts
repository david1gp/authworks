import type { Result } from "#result"
import { createPublicKey, type KeyObject } from "node:crypto"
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
/** Least time before retrying after a failed refresh, or for a key that arrived unusable. */
const retryIntervalMs = 5 * 1_000
/** Shortest RSA modulus accepted for RS256, the only supported signature algorithm. */
const modulusMinimumBits = 1_024
/** Accepted RSA public exponents are odd and in this range; 65537 is the usual one. */
const exponentMinimum = 3n
const exponentLimit = 2n ** 32n

export type ExternalIdentityJwksCache = {
  readonly keyGet: (input: {
    readonly keyId: string
    /** Keys from this cache that did not verify a signature; only different material is returned. */
    readonly rejectedKeys?: readonly KeyObject[]
    readonly timeoutMs: number
    readonly url: string
    /** Every key published under the ID; a signature by any of them is valid. */
  }) => Promise<Result<readonly KeyObject[]>>
}

type CachedKey = { readonly expiresAt: number; readonly keys: readonly KeyObject[] }

type Entry = {
  attemptedAt?: number
  /** Cause of the latest refresh; cleared by a successful one. */
  failure?: ExternalIdentityCallbackFailure
  keys: ReadonlyMap<string, CachedKey>
  pending?: Promise<void> | undefined
  /** Key IDs that the latest document listed without importable key material. */
  unusableKeyIds: ReadonlySet<string>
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
      const document = response.ok ? keysParse((await response.json()) as unknown) : null
      if (document === null) {
        entry.failure = failure
        return
      }
      const expiresAt = now() + lifetimeGet(response.headers)
      const keys = new Map<string, CachedKey>()
      for (const [keyId, published] of document.keys) keys.set(keyId, { expiresAt, keys: published })
      // A key that arrives damaged keeps its earlier copy, which still ages out at its own expiry.
      for (const keyId of document.unusableKeyIds) {
        const earlier = entry.keys.get(keyId)
        if (earlier !== undefined) keys.set(keyId, earlier)
      }
      entry.keys = keys
      entry.unusableKeyIds = document.unusableKeyIds
      delete entry.failure
    } catch (_error) {
      entry.failure = failure
    }
  }

  return {
    async keyGet({ keyId, rejectedKeys = [], timeoutMs, url }) {
      const entry: Entry = entries.get(url) ?? { keys: new Map(), unusableKeyIds: new Set() }
      entries.set(url, entry)
      const accepted = (cached: CachedKey | undefined, graceMs: number) =>
        cached !== undefined &&
        now() < cached.expiresAt + graceMs &&
        cached.keys.some((key) => !rejectedKeys.some((rejected) => key.equals(rejected)))
          ? cached.keys
          : undefined
      const fresh = accepted(entry.keys.get(keyId), 0)
      if (fresh !== undefined) return resultCreate(fresh)

      const usable = [...entry.keys.values()].some((cached) => now() < cached.expiresAt + staleMaximumMs)
      const retrying = entry.failure !== undefined || entry.unusableKeyIds.has(keyId)
      const interval = retrying ? retryIntervalMs : usable ? refreshIntervalMs : 0
      if (entry.pending === undefined && (entry.attemptedAt === undefined || now() - entry.attemptedAt >= interval))
        entry.pending = refresh(entry, url, timeoutMs).finally(() => {
          entry.pending = undefined
        })
      await entry.pending

      const key = accepted(entry.keys.get(keyId), staleMaximumMs)
      if (key !== undefined) return resultCreate(key)
      return externalIdentityProviderFailureCreate(
        "The external provider identity response is invalid.",
        "external-identities.invalid",
        entry.failure ??
          (entry.unusableKeyIds.has(keyId)
            ? { providerStatus: 200, reason: "jwks_unavailable", step: "id_token" }
            : { reason: "id_token_invalid", step: "id_token" }),
      )
    },
  }
}

type KeysDocument = {
  readonly keys: ReadonlyMap<string, readonly KeyObject[]>
  readonly unusableKeyIds: ReadonlySet<string>
}

/**
 * Returns null unless the document holds at least one importable RS256 signing key with a key ID.
 * Entries meant for another purpose, type, or algorithm are ignored.
 */
function keysParse(document: unknown): KeysDocument | null {
  if (typeof document !== "object" || document === null) return null
  const candidates = (document as Record<string, unknown>).keys
  if (!Array.isArray(candidates)) return null
  const keys = new Map<string, KeyObject[]>()
  const unusableKeyIds = new Set<string>()
  for (const candidate of candidates) {
    if (typeof candidate !== "object" || candidate === null || Array.isArray(candidate)) continue
    const { alg, key_ops: operations, kid, kty, use } = candidate as Record<string, unknown>
    if (typeof kid !== "string" || kid.length === 0) continue
    if (kty !== undefined && kty !== "RSA") continue
    if ((use !== undefined && use !== "sig") || (alg !== undefined && alg !== "RS256")) continue
    if (Array.isArray(operations) && !operations.includes("verify")) continue
    const key = signingKeyImport(candidate as Record<string, unknown>)
    if (key === null) unusableKeyIds.add(kid)
    else keys.set(kid, [...(keys.get(kid) ?? []), key])
  }
  for (const keyId of keys.keys()) unusableKeyIds.delete(keyId)
  return keys.size === 0 ? null : { keys, unusableKeyIds }
}

function signingKeyImport(jwk: Record<string, unknown>): KeyObject | null {
  if (jwk.kty !== "RSA" || !base64UrlValid(jwk.n) || !base64UrlValid(jwk.e)) return null
  try {
    const key = createPublicKey({ format: "jwk", key: jwk as never })
    // Checked on the imported key: the import also accepts an empty, even, or oversized exponent.
    const { modulusLength = 0, publicExponent = 0n } = key.asymmetricKeyDetails ?? {}
    const exponentValid =
      publicExponent >= exponentMinimum && publicExponent < exponentLimit && publicExponent % 2n === 1n
    return modulusLength >= modulusMinimumBits && exponentValid ? key : null
  } catch (_error) {
    return null
  }
}

/** Non-empty unpadded base64url, as JWK parameters are encoded. */
function base64UrlValid(value: unknown): boolean {
  return typeof value === "string" && /^[A-Za-z0-9_-]+$/.test(value) && value.length % 4 !== 1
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
