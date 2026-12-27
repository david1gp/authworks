import { expect, test } from "bun:test"
import { generateKeyPairSync, type KeyObject } from "node:crypto"
import { externalIdentityJwksCacheCreate } from "./externalIdentityJwksCacheCreate.js"
import { externalIdentityProviderFailureRead } from "./externalIdentityProviderFailureRead.js"

const url = "https://keys.test/certs"
const second = 1_000
const hour = 60 * 60 * second

function publicJwkCreate(type: "ec" | "rsa" = "rsa"): Record<string, unknown> {
  const pair =
    type === "rsa"
      ? generateKeyPairSync("rsa", { modulusLength: 2048 })
      : generateKeyPairSync("ec", { namedCurve: "prime256v1" })
  return { ...pair.publicKey.export({ format: "jwk" }) }
}

const publicJwks = { first: publicJwkCreate(), replacement: publicJwkCreate(), second: publicJwkCreate() }
const ecJwk = publicJwkCreate("ec")

function jwk(kid: string, material: keyof typeof publicJwks = "first") {
  return { ...publicJwks[material], alg: "RS256", kid, use: "sig" }
}

/** RSA parameters that must never be accepted, although the crypto library imports most of them. */
const unusableRsaParameters = [
  ["an empty exponent", { e: "" }],
  ["a missing exponent", { e: undefined }],
  ["the exponent 1", { e: "AQ" }],
  ["the even exponent 2", { e: "Ag" }],
  ["an even exponent", { e: "AQAA" }],
  ["an oversized exponent", { e: "AQAAAAAAAAAB" }],
  ["an exponent that is not base64url", { e: "AQAB=" }],
  ["a modulus that is not base64url", { n: `${publicJwks.replacement.n}==` }],
  ["an empty modulus", { n: "" }],
] as const

function documentResponse(keys: readonly unknown[]): Response {
  return new Response(JSON.stringify({ keys }))
}

/** A cache over a scripted keys endpoint and a manual clock; change `reply` to change the provider. */
function scenarioCreate(cacheControl?: string) {
  const state = {
    fetches: 0,
    now: 1_000_000,
    reply: (): Response | Promise<Response> => keysResponse(["first"], cacheControl),
  }
  const cache = externalIdentityJwksCacheCreate({
    fetch: Object.assign(
      async () => {
        state.fetches += 1
        return state.reply()
      },
      { preconnect: fetch.preconnect },
    ),
    now: () => state.now,
  })
  const keyGet = async (keyId: string) => {
    const result = await cache.keyGet({ keyId, timeoutMs: 1_000, url })
    return result.success ? "key" : externalIdentityProviderFailureRead(result)
  }
  /** Which generated key pair the cache hands out; `rejected` is a key whose signature check failed. */
  const materialGet = async (keyId: string, rejected?: KeyObject) => {
    const result = await cache.keyGet({
      keyId,
      ...(rejected === undefined ? {} : { rejectedKeys: [rejected] }),
      timeoutMs: 1_000,
      url,
    })
    if (!result.success) return { key: undefined, material: externalIdentityProviderFailureRead(result) }
    const [key] = result.data
    const { n } = key?.export({ format: "jwk" }) ?? {}
    const material = Object.entries(publicJwks).find(([, candidate]) => candidate.n === n)?.[0]
    return { key, material }
  }
  return { keyGet, materialGet, state }
}

function keysResponse(keyIds: readonly string[], cacheControl?: string): Response {
  return new Response(JSON.stringify({ keys: keyIds.map((kid) => jwk(kid)) }), {
    headers: cacheControl === undefined ? {} : { "cache-control": cacheControl },
  })
}

const forbidden = () => new Response("{}", { status: 403 })
const unavailable = { providerStatus: 403, reason: "jwks_unavailable", step: "id_token" } as const
const unknownKey = { reason: "id_token_invalid", step: "id_token" } as const

test("keys are reused until max-age has passed and then fetched again", async () => {
  const { keyGet, state } = scenarioCreate("public, max-age=21018, must-revalidate")
  expect(await keyGet("first")).toBe("key")
  state.now += 21_017 * second
  expect(await keyGet("first")).toBe("key")
  expect(state.fetches).toBe(1)
  state.now += second
  expect(await keyGet("first")).toBe("key")
  expect(state.fetches).toBe(2)
})

for (const [name, cacheControl, lifetimeSeconds] of [
  ["a missing max-age uses one hour", undefined, 3_600],
  ["a tiny max-age is raised to five minutes", "max-age=1", 300],
  ["no-store is raised to five minutes", "no-store", 300],
  ["a huge max-age is cut to one day", "max-age=999999", 86_400],
] as const)
  test(`key lifetime: ${name}`, async () => {
    const { keyGet, state } = scenarioCreate(cacheControl)
    await keyGet("first")
    state.now += (lifetimeSeconds - 1) * second
    await keyGet("first")
    expect(state.fetches).toBe(1)
    state.now += second
    await keyGet("first")
    expect(state.fetches).toBe(2)
  })

test("simultaneous requests share one fetch", async () => {
  const { keyGet, state } = scenarioCreate()
  const gate = Promise.withResolvers<Response>()
  state.reply = () => gate.promise
  const requests = Promise.all([keyGet("first"), keyGet("first"), keyGet("forged")])
  gate.resolve(keysResponse(["first"]))
  expect(await requests).toEqual(["key", "key", unknownKey])
  expect(state.fetches).toBe(1)
})

test("a rotated key is picked up by one refresh and the removed key stops working", async () => {
  const { keyGet, state } = scenarioCreate()
  await keyGet("first")
  state.reply = () => keysResponse(["second"])
  state.now += 30 * second
  expect(await keyGet("second")).toBe("key")
  expect(await keyGet("first")).toEqual(unknownKey)
  expect(state.fetches).toBe(2)
})

test("forged key IDs in a row cause at most one refresh per 30 seconds", async () => {
  const { keyGet, state } = scenarioCreate()
  await keyGet("first")
  for (let index = 0; index < 20; index += 1) expect(await keyGet(`forged-${index}`)).toEqual(unknownKey)
  expect(state.fetches).toBe(1)
  state.now += 30 * second
  for (let index = 0; index < 20; index += 1) expect(await keyGet(`forged-${index}`)).toEqual(unknownKey)
  expect(state.fetches).toBe(2)
})

test("a 403 without earlier keys rejects, is retried after five seconds, and is not kept as success", async () => {
  const { keyGet, state } = scenarioCreate()
  state.reply = forbidden
  expect(await keyGet("first")).toEqual(unavailable)
  expect(await keyGet("first")).toEqual(unavailable)
  expect(state.fetches).toBe(1)
  state.reply = () => keysResponse(["first"])
  state.now += 5 * second
  expect(await keyGet("first")).toBe("key")
  expect(state.fetches).toBe(2)
})

test("a 403 with earlier keys keeps them usable for six hours past expiry and no longer", async () => {
  const { keyGet, state } = scenarioCreate()
  await keyGet("first")
  state.reply = forbidden
  state.now += hour
  expect(await keyGet("first")).toBe("key")
  expect(await keyGet("first")).toBe("key")
  expect(await keyGet("forged")).toEqual(unavailable)
  expect(state.fetches).toBe(2)
  state.now += 6 * hour - second
  expect(await keyGet("first")).toBe("key")
  state.now += second
  expect(await keyGet("first")).toEqual(unavailable)
})

for (const [name, reply] of [
  ["a body that is not JSON", () => new Response("<html>")],
  ["a body without a key list", () => new Response("{}")],
  ["an empty key list", () => keysResponse([])],
  ["keys without a key ID", () => documentResponse([publicJwks.first])],
  ["a key ID without key material", () => documentResponse([{ kid: "first", kty: "RSA" }])],
  ["a key ID with a damaged modulus", () => documentResponse([{ ...jwk("first"), n: "AQAB" }])],
  ["a key ID without a key type", () => documentResponse([{ kid: "first" }])],
  ["only an encryption key", () => documentResponse([{ ...jwk("first"), use: "enc" }])],
  ["only a key for another algorithm", () => documentResponse([{ ...jwk("first"), alg: "RSA-OAEP" }])],
  ["only a key that may not verify", () => documentResponse([{ ...jwk("first"), key_ops: ["encrypt"] }])],
  ["only an elliptic-curve key", () => documentResponse([{ ...ecJwk, kid: "first", use: "sig" }])],
  ...unusableRsaParameters.map(
    ([name, damage]) => [name, () => documentResponse([{ ...jwk("first", "replacement"), ...damage }])] as const,
  ),
] as const)
  test(`a refresh answered with ${name} does not replace good keys`, async () => {
    const { keyGet, state } = scenarioCreate()
    await keyGet("first")
    state.reply = reply
    state.now += hour
    expect(await keyGet("first")).toBe("key")
    expect(await keyGet("forged")).toEqual({ providerStatus: 200, reason: "jwks_unavailable", step: "id_token" })
  })

test("an unreachable keys endpoint without earlier keys is reported without a status", async () => {
  const { keyGet, state } = scenarioCreate()
  state.reply = () => Promise.reject(new TypeError("offline"))
  expect(await keyGet("first")).toEqual({ reason: "jwks_unavailable", step: "id_token" })
})

for (const [name, reply] of [
  ["a key ID without key material", () => documentResponse([{ kid: "first", kty: "RSA" }])],
  ["a 403", forbidden],
] as const)
  test(`a first fetch answered with ${name} is not cached and sign-in recovers after five seconds`, async () => {
    const { keyGet, state } = scenarioCreate()
    state.reply = reply
    expect(await keyGet("first")).toMatchObject({ reason: "jwks_unavailable" })
    state.reply = () => keysResponse(["first"])
    state.now += 5 * second
    expect(await keyGet("first")).toBe("key")
  })

test("an unusable refresh while good keys are expired is retried after five seconds, not after the lifetime", async () => {
  const { keyGet, materialGet, state } = scenarioCreate()
  await keyGet("first")
  state.reply = () => documentResponse([{ kid: "first", kty: "RSA" }])
  state.now += hour
  expect((await materialGet("first")).material).toBe("first")
  state.reply = () => documentResponse([jwk("first", "replacement")])
  state.now += 5 * second
  expect((await materialGet("first")).material).toBe("replacement")
  expect(state.fetches).toBe(3)
})

test("an unknown key ID after a failed refresh is looked up again after five seconds", async () => {
  const { keyGet, state } = scenarioCreate()
  await keyGet("first")
  state.reply = forbidden
  state.now += 30 * second
  expect(await keyGet("second")).toEqual(unavailable)
  state.reply = () => keysResponse(["first", "second"])
  state.now += 5 * second
  expect(await keyGet("second")).toBe("key")
  expect(state.fetches).toBe(3)
})

test("unsuitable entries are ignored without discarding the usable keys", async () => {
  const { keyGet, materialGet, state } = scenarioCreate()
  state.reply = () =>
    documentResponse([
      null,
      "text",
      { ...ecJwk, kid: "elliptic", use: "sig" },
      { kid: "symmetric", k: "c2VjcmV0", kty: "oct" },
      { ...jwk("shared", "replacement"), use: "enc" },
      jwk("shared", "second"),
      { e: publicJwks.first.e, kid: "without-alg-and-use", kty: "RSA", n: publicJwks.first.n },
    ])
  expect((await materialGet("shared")).material).toBe("second")
  expect((await materialGet("without-alg-and-use")).material).toBe("first")
  expect(await keyGet("elliptic")).toEqual(unknownKey)
  expect(await keyGet("symmetric")).toEqual(unknownKey)
  expect(state.fetches).toBe(1)
})

test("a key that arrives damaged keeps its earlier copy while the other new keys are taken over", async () => {
  const { keyGet, materialGet, state } = scenarioCreate()
  await keyGet("first")
  state.reply = () => documentResponse([{ kid: "first", kty: "RSA" }, jwk("second", "second")])
  state.now += hour
  expect((await materialGet("first")).material).toBe("first")
  expect((await materialGet("second")).material).toBe("second")
  state.reply = () => documentResponse([jwk("first", "replacement"), jwk("second", "second")])
  state.now += 5 * second
  expect((await materialGet("first")).material).toBe("replacement")
  expect(state.fetches).toBe(3)
})

test("a key that stays damaged is used for no longer than six hours past its own expiry", async () => {
  const { keyGet, state } = scenarioCreate()
  await keyGet("first")
  state.reply = () => documentResponse([{ kid: "first", kty: "RSA" }, jwk("second", "second")])
  state.now += 7 * hour - second
  expect(await keyGet("first")).toBe("key")
  state.now += 5 * second
  expect(await keyGet("first")).toMatchObject({ reason: "jwks_unavailable" })
})

for (const [name, damage] of unusableRsaParameters)
  test(`a key with ${name} keeps its earlier copy while a healthy key beside it is taken over`, async () => {
    const { materialGet, state } = scenarioCreate()
    await materialGet("first")
    state.reply = () => documentResponse([{ ...jwk("first", "replacement"), ...damage }, jwk("second", "second")])
    state.now += hour
    expect((await materialGet("first")).material).toBe("first")
    expect((await materialGet("second")).material).toBe("second")
  })

test("a damaged new key is fetched again after five seconds while a forged key ID stays rejected", async () => {
  const { keyGet, state } = scenarioCreate()
  state.reply = () => documentResponse([jwk("first"), { kid: "second", kty: "RSA" }])
  expect(await keyGet("second")).toEqual({ providerStatus: 200, reason: "jwks_unavailable", step: "id_token" })
  expect(await keyGet("forged")).toEqual(unknownKey)
  state.reply = () => keysResponse(["first", "second"])
  state.now += 5 * second
  expect(await keyGet("second")).toBe("key")
  expect(state.fetches).toBe(2)
})

test("a rejected signature refreshes new material under the same key ID at most once per 30 seconds", async () => {
  const { materialGet, state } = scenarioCreate()
  const { key } = await materialGet("first")
  if (key === undefined) throw new Error("missing key")
  state.reply = () => documentResponse([jwk("first", "replacement")])
  expect((await materialGet("first", key)).material).toEqual(unknownKey)
  expect(state.fetches).toBe(1)
  state.now += 30 * second
  const replaced = await materialGet("first", key)
  expect(replaced.material).toBe("replacement")
  expect(state.fetches).toBe(2)
  // A request that still holds the old key gets the new one without another fetch.
  expect((await materialGet("first", key)).material).toBe("replacement")
  for (let index = 0; index < 20; index += 1)
    expect((await materialGet("first", replaced.key)).material).toEqual(unknownKey)
  expect(state.fetches).toBe(2)
  state.now += 30 * second
  for (let index = 0; index < 20; index += 1)
    expect((await materialGet("first", replaced.key)).material).toEqual(unknownKey)
  expect(state.fetches).toBe(3)
})

test("a rejected signature with a failing keys endpoint reports the keys as unavailable and keeps them", async () => {
  const { materialGet, state } = scenarioCreate()
  const { key } = await materialGet("first")
  state.reply = forbidden
  state.now += 30 * second
  expect((await materialGet("first", key)).material).toEqual(unavailable)
  expect((await materialGet("first")).material).toBe("first")
  state.reply = () => documentResponse([jwk("first", "replacement")])
  state.now += 5 * second
  expect((await materialGet("first", key)).material).toBe("replacement")
})
