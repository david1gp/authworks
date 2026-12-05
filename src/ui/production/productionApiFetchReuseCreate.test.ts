import { describe, expect, test } from "bun:test"
import { productionApiFetchLookupTtlGet } from "./productionApiFetchLookupTtlGet.js"
import { productionApiFetchReuseCreate } from "./productionApiFetchReuseCreate.js"

const windowMs = 2000
const url = "https://login.example/realms/r1/users/u1"
const lookupUrl = "https://login.example/realms/r1/projects?pageSize=100"

function setup(
  responder?: (call: number) => Response | Promise<Response>,
  options: { readonly ttlForPath?: (pathname: string) => number } = {},
) {
  const calls: { readonly init: RequestInit | undefined; readonly input: string | URL | Request }[] = []
  let clock = 0
  const reuse = productionApiFetchReuseCreate({
    baseFetch: async (input, init) => {
      calls.push({ init, input })
      return responder ? responder(calls.length) : Response.json({ call: calls.length })
    },
    now: () => clock,
    ttlForPath: options.ttlForPath,
    windowMs,
  })
  return {
    calls,
    fetch: reuse.fetch,
    clear: reuse.clear,
    settledSize: reuse.settledSize,
    advance: (ms: number) => {
      clock += ms
    },
  }
}

describe("productionApiFetchReuseCreate", () => {
  test("concurrent identical GETs share one request and each consumer reads its own body", async () => {
    const { calls, fetch } = setup()
    const [first, second] = await Promise.all([
      fetch(url, { credentials: "include" }),
      fetch(url, { credentials: "include" }),
    ])
    expect(calls).toHaveLength(1)
    expect(await first.json()).toEqual({ call: 1 })
    expect(await second.json()).toEqual({ call: 1 })
  })

  test("a successful response is reused within the window, then refetched after it", async () => {
    const { calls, fetch, advance } = setup()
    await (await fetch(url, { credentials: "include" })).json()
    advance(windowMs - 1)
    expect(await (await fetch(url, { credentials: "include" })).json()).toEqual({ call: 1 })
    expect(calls).toHaveLength(1)
    advance(1)
    expect(await (await fetch(url, { credentials: "include" })).json()).toEqual({ call: 2 })
    expect(calls).toHaveLength(2)
  })

  test("each reused consumer gets an independent clone", async () => {
    const { fetch } = setup()
    const a = await fetch(url, { credentials: "include" })
    const b = await fetch(url, { credentials: "include" })
    const c = await fetch(url, { credentials: "include" })
    expect(await a.text()).toBe('{"call":1}')
    expect(await b.text()).toBe('{"call":1}')
    expect(await c.text()).toBe('{"call":1}')
  })

  test("any non-GET request clears reusable and in-flight GETs", async () => {
    const { calls, fetch } = setup()
    await (await fetch(url, { credentials: "include" })).json()
    await fetch(url, { body: "{}", credentials: "include", method: "POST" })
    await (await fetch(url, { credentials: "include" })).json()
    expect(calls.map((call) => call.init?.method ?? "GET")).toEqual(["GET", "POST", "GET"])
  })

  test("a GET still in flight when a mutation starts is not stored for later reads", async () => {
    let release: (response: Response) => void = () => undefined
    const { calls, fetch } = setup((call) =>
      call === 1 ? new Promise<Response>((resolve) => (release = resolve)) : Response.json({ call }),
    )
    const pendingRead = fetch(url, { credentials: "include" })
    await fetch(url, { body: "{}", credentials: "include", method: "PATCH" })
    release(Response.json({ stale: true }))
    await pendingRead
    expect(await (await fetch(url, { credentials: "include" })).json()).toEqual({ call: 3 })
    expect(calls).toHaveLength(3)
  })

  test("cache no-store always goes to the network", async () => {
    const { calls, fetch } = setup()
    await fetch(url, { cache: "no-store", credentials: "include" })
    await fetch(url, { cache: "no-store", credentials: "include" })
    expect(calls).toHaveLength(2)
  })

  test("CSRF, OAuth and sign-out paths are never shared or reused", async () => {
    const { calls, fetch } = setup()
    const paths = [
      "https://login.example/realms/r1/sessions/csrf",
      "https://login.example/oauth2/token",
      "https://login.example/realms/r1/sessions/logout",
    ]
    for (const path of paths) {
      await fetch(path, { credentials: "include" })
      await fetch(path, { credentials: "include" })
    }
    expect(calls).toHaveLength(paths.length * 2)
  })

  test("concurrent session-state GETs share one in-flight request", async () => {
    let release: (response: Response) => void = () => undefined
    const { calls, fetch } = setup(() => new Promise<Response>((resolve) => (release = resolve)))
    const sessionUrl = "https://login.example/realms/r1/sessions/current"
    const first = fetch(sessionUrl, { credentials: "include" })
    const second = fetch(sessionUrl, { credentials: "include" })
    release(Response.json({ session: 1 }))
    expect(await (await first).json()).toEqual({ session: 1 })
    expect(await (await second).json()).toEqual({ session: 1 })
    expect(calls).toHaveLength(1)
  })

  test("sequential session-state GETs are never reused after settling", async () => {
    const { calls, fetch } = setup()
    for (const path of [
      "https://login.example/realms/r1/sessions/current",
      "https://login.example/realms/r1/me",
      "https://login.example/realms/r1/me/organizations",
      "https://login.example/realms/r1/events",
    ]) {
      await (await fetch(path, { credentials: "include" })).json()
      await (await fetch(path, { credentials: "include" })).json()
    }
    expect(calls).toHaveLength(8)
  })

  test("failed responses are not kept for later reads", async () => {
    const { calls, fetch } = setup((call) =>
      call === 1 ? Response.json({ error: true }, { status: 500 }) : Response.json({ call }),
    )
    expect((await fetch(url, { credentials: "include" })).status).toBe(500)
    expect(await (await fetch(url, { credentials: "include" })).json()).toEqual({ call: 2 })
    expect(calls).toHaveLength(2)
  })

  test("rejected requests propagate and are not kept", async () => {
    let attempts = 0
    const reuse = productionApiFetchReuseCreate({
      baseFetch: async () => {
        attempts += 1
        if (attempts === 1) throw new TypeError("network down")
        return Response.json({ attempts })
      },
      now: () => 0,
      windowMs,
    })
    await expect(reuse.fetch(url, { credentials: "include" })).rejects.toThrow("network down")
    expect(await (await reuse.fetch(url, { credentials: "include" })).json()).toEqual({ attempts: 2 })
  })

  test("different credentials or headers are separate requests", async () => {
    const { calls, fetch } = setup()
    await fetch(url, { credentials: "include" })
    await fetch(url, { credentials: "same-origin" })
    await fetch(url, { credentials: "include", headers: { authorization: "Bearer a" } })
    await fetch(url, { credentials: "include", headers: { authorization: "Bearer b" } })
    expect(calls).toHaveLength(4)
  })

  test("expired settled responses are pruned, so the reuse map does not grow with distinct URLs", async () => {
    const { fetch, settledSize, advance } = setup()
    for (let page = 0; page < 10; page++) await (await fetch(`${url}?page=${page}`, { credentials: "include" })).json()
    expect(settledSize()).toBe(10)
    advance(windowMs)
    await (await fetch(`${url}?page=99`, { credentials: "include" })).json()
    expect(settledSize()).toBe(1)
  })

  test("settled responses are capped at 100, evicting the oldest first", async () => {
    const { fetch, settledSize } = setup()
    for (let page = 0; page < 110; page++) await (await fetch(`${url}?page=${page}`, { credentials: "include" })).json()
    expect(settledSize()).toBe(100)
  })

  test("explicit clear drops reusable responses", async () => {
    const { calls, fetch, clear } = setup()
    await (await fetch(url, { credentials: "include" })).json()
    clear()
    await (await fetch(url, { credentials: "include" })).json()
    expect(calls).toHaveLength(2)
  })

  test("a lookup path is reused after 30 s and refetched after 61 s", async () => {
    const { calls, fetch, advance } = setup(undefined, { ttlForPath: productionApiFetchLookupTtlGet })
    await (await fetch(lookupUrl, { credentials: "include" })).json()
    advance(30_000)
    expect(await (await fetch(lookupUrl, { credentials: "include" })).json()).toEqual({ call: 1 })
    advance(31_000)
    expect(await (await fetch(lookupUrl, { credentials: "include" })).json()).toEqual({ call: 2 })
    expect(calls).toHaveLength(2)
  })

  test("a non-lookup path is reused only within the 2 s window", async () => {
    const { calls, fetch, advance } = setup(undefined, { ttlForPath: productionApiFetchLookupTtlGet })
    await (await fetch(url, { credentials: "include" })).json()
    advance(1_999)
    await (await fetch(url, { credentials: "include" })).json()
    expect(calls).toHaveLength(1)
    advance(1)
    await (await fetch(url, { credentials: "include" })).json()
    expect(calls).toHaveLength(2)
  })

  test("a mutation clears lookup entries that would otherwise live for 60 s", async () => {
    const { calls, fetch, advance } = setup(undefined, { ttlForPath: productionApiFetchLookupTtlGet })
    await (await fetch(lookupUrl, { credentials: "include" })).json()
    advance(5_000)
    await fetch("https://login.example/realms/r1/projects", { body: "{}", credentials: "include", method: "POST" })
    expect(await (await fetch(lookupUrl, { credentials: "include" })).json()).toEqual({ call: 3 })
    expect(calls).toHaveLength(3)
  })
})
