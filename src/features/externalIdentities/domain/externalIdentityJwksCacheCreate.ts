import type { Result } from "#result"
import { createPublicKey, type KeyObject } from "node:crypto"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import type { ExternalIdentityCallbackFailure } from "./externalIdentityCallbackFailureSchema.js"
import { externalIdentityProviderFailureCreate } from "./externalIdentityProviderFailureCreate.js"

const lifetimeDefaultMs = 60 * 60 * 1_000
const lifetimeMinimumMs = 5 * 60 * 1_000
const lifetimeMaximumMs = 24 * 60 * 60 * 1_000
const staleMaximumMs = 6 * 60 * 60 * 1_000
const refreshIntervalMs = 30 * 1_000
const retryIntervalMs = 5 * 1_000
const modulusMinimumBits = 1_024
const exponentMinimum = 3n
const exponentLimit = 2n ** 32n

export type ExternalIdentityJwksCache = {
  readonly keyGet: (input: {
    readonly keyId: string
    readonly rejectedKeys?: readonly KeyObject[]
    readonly timeoutMs: number
    readonly url: string
  }) => Promise<Result<readonly KeyObject[]>>
}

type CachedKey = { readonly expiresAt: number; readonly keys: readonly KeyObject[] }

type Entry = {
  attemptedAt?: number
  failure?: ExternalIdentityCallbackFailure
  keys: ReadonlyMap<string, CachedKey>
  pending?: Promise<void> | undefined
  unusableKeyIds: ReadonlySet<string>
}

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
    const { modulusLength = 0, publicExponent = 0n } = key.asymmetricKeyDetails ?? {}
    const exponentValid =
      publicExponent >= exponentMinimum && publicExponent < exponentLimit && publicExponent % 2n === 1n
    return modulusLength >= modulusMinimumBits && exponentValid ? key : null
  } catch (_error) {
    return null
  }
}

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
