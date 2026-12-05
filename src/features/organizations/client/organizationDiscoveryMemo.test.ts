import { afterEach, describe, expect, test } from "bun:test"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { demoLoginBootstrap } from "../../demo/demoLoginBootstrap.js"
import { organizationDiscoveryMemoGet } from "./organizationDiscoveryMemoGet.js"
import { organizationDiscoveryMemoPrime } from "./organizationDiscoveryMemoPrime.js"

const originalFetch = globalThis.fetch
let baseUrlCounter = 0
const freshBaseUrl = () => `https://memo-${++baseUrlCounter}.example`

afterEach(() => {
  globalThis.fetch = originalFetch
})

describe("organizationDiscoveryMemoGet", () => {
  test("a primed discovery answers without another request", async () => {
    const baseUrl = freshBaseUrl()
    let requests = 0
    globalThis.fetch = (async () => {
      requests += 1
      throw new Error("discovery must not be requested after priming")
    }) as unknown as typeof fetch

    organizationDiscoveryMemoPrime({ baseUrl, discovery: demoLoginBootstrap, domain: "login.example" })
    const result = await organizationDiscoveryMemoGet({ baseUrl, domain: "login.example" })

    expect(requests).toBe(0)
    expect(result).toEqual(resultCreate(demoLoginBootstrap))
  })

  test("concurrent lookups for one origin and domain share a single request", async () => {
    const baseUrl = freshBaseUrl()
    let requests = 0
    globalThis.fetch = (async () => {
      requests += 1
      return new Response(JSON.stringify({ found: false }), {
        headers: { "content-type": "application/json" },
        status: 200,
      })
    }) as unknown as typeof fetch

    const [first, second] = await Promise.all([
      organizationDiscoveryMemoGet({ baseUrl, domain: "shared.example" }),
      organizationDiscoveryMemoGet({ baseUrl, domain: "shared.example" }),
    ])

    expect(requests).toBe(1)
    expect(first).toEqual(second)
  })

  test("a failed lookup is not remembered, so the next call retries", async () => {
    const baseUrl = freshBaseUrl()
    let requests = 0
    globalThis.fetch = (async () => {
      requests += 1
      return new Response("unavailable", { status: 503 })
    }) as unknown as typeof fetch

    const first = await organizationDiscoveryMemoGet({ baseUrl, domain: "flaky.example" })
    const second = await organizationDiscoveryMemoGet({ baseUrl, domain: "flaky.example" })

    expect(first.success).toBe(false)
    expect(second.success).toBe(false)
    expect(requests).toBe(2)
  })
})
