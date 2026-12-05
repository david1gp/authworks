import { afterEach, expect, test } from "bun:test"
import { productionApiFetch } from "./productionApiFetch.js"
import { productionApiFetchReset } from "./productionApiFetchReset.js"
import { productionPageMemory } from "./productionPageMemory.js"
import { productionFetchMutationResetInstall } from "./productionFetchMutationResetInstall.js"

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
  productionApiFetchReset()
  productionPageMemory.clear()
})

test("a mutation through any client drops reused production GETs", async () => {
  let reads = 0
  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    if ((init?.method ?? "GET") === "GET") reads += 1
    return Response.json({ reads })
  }) as typeof fetch
  productionFetchMutationResetInstall(globalThis)

  const url = "https://login.example.test/realms/realm-1/organizations/org-1/teams"
  await productionApiFetch(url)
  await productionApiFetch(url)
  expect(reads).toBe(1)

  await globalThis.fetch("https://login.example.test/realms/realm-1/me", { method: "PATCH" })
  const after = await productionApiFetch(url)
  expect(reads).toBe(2)
  expect(await after.json()).toEqual({ reads: 2 })
})

test("a mutation drops every stored page snapshot, sign-out included", async () => {
  globalThis.fetch = (async () => Response.json({})) as unknown as typeof fetch
  productionFetchMutationResetInstall(globalThis)
  productionPageMemory.scopeSet({ realmId: "realm-one", subjectId: "user-a" })
  productionPageMemory.set("projects", "", { items: [1] })

  await globalThis.fetch("https://login.example.test/realms/realm-1/organizations", { method: "GET" })
  expect(productionPageMemory.get("projects", "")).toEqual({ items: [1] })

  await globalThis.fetch("https://login.example.test/realms/realm-1/projects", { method: "POST" })
  expect(productionPageMemory.get("projects", "")).toBeUndefined()
  productionPageMemory.scopeSet(undefined)
})
