import { expect, test } from "bun:test"
import { externalIdentityJwksCacheCreate } from "./externalIdentityJwksCacheCreate.js"
import { externalIdentityProviderFailureRead } from "./externalIdentityProviderFailureRead.js"

const url = "https://keys.test/certs"
const second = 1_000
const hour = 60 * 60 * second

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
  return { keyGet, state }
}

function keysResponse(keyIds: readonly string[], cacheControl?: string): Response {
  return new Response(JSON.stringify({ keys: keyIds.map((kid) => ({ kid, kty: "RSA" })) }), {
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
  ["keys without a key ID", () => new Response(JSON.stringify({ keys: [{ kty: "RSA" }] }))],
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
