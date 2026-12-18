import { afterEach, expect, test } from "bun:test"
import { productionApiFetch } from "./productionApiFetch.js"

const originalFetch = globalThis.fetch
const requestIdPattern = /^[A-Za-z0-9._-]{8,128}$/

afterEach(() => {
  globalThis.fetch = originalFetch
})

test("browser API fetch sends a fresh valid x-request-id on each request", async () => {
  const sent: (string | null)[] = []
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    sent.push(new Headers(init?.headers).get("x-request-id"))
    return Response.json({ ok: true })
  }) as unknown as typeof fetch

  await productionApiFetch("https://identity.example.test/realms/realm-one/me")
  await productionApiFetch("https://identity.example.test/realms/realm-one/me", { method: "POST" })

  expect(sent[0]).toMatch(requestIdPattern)
  expect(sent[1]).toMatch(requestIdPattern)
  expect(sent[0]).not.toBe(sent[1])
})

test("identical GETs still share one request although each carries its own request id", async () => {
  let calls = 0
  globalThis.fetch = (async () => {
    calls += 1
    await new Promise((resolve) => setTimeout(resolve, 5))
    return Response.json({ ok: true })
  }) as unknown as typeof fetch

  const [first, second] = await Promise.all([
    productionApiFetch("https://identity.example.test/realms/realm-one/shared-read", {
      headers: { accept: "application/json" },
    }),
    productionApiFetch("https://identity.example.test/realms/realm-one/shared-read", {
      headers: { accept: "application/json" },
    }),
  ])

  expect(calls).toBe(1)
  expect(await first.json()).toEqual({ ok: true })
  expect(await second.json()).toEqual({ ok: true })
})
