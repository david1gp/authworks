import { afterEach, expect, test } from "bun:test"
import { productionApiFetch } from "./productionApiFetch.js"
import { productionApiFetchReset } from "./productionApiFetchReset.js"
import { productionApiFetchVisibilityClearInstall } from "./productionApiFetchVisibilityClearInstall.js"

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
  productionApiFetchReset()
})

test("returning to a visible tab drops reusable lookup GETs", async () => {
  let reads = 0
  globalThis.fetch = (async (_input: string | URL | Request) => {
    reads += 1
    return Response.json({ reads })
  }) as typeof fetch
  const target = Object.assign(new EventTarget(), { visibilityState: "hidden" })
  productionApiFetchVisibilityClearInstall(target)

  const url = "https://login.example.test/realms/realm-1/organization-roles"
  await productionApiFetch(url)
  await productionApiFetch(url)
  expect(reads).toBe(1)

  target.visibilityState = "visible"
  target.dispatchEvent(new Event("visibilitychange"))
  expect(await (await productionApiFetch(url)).json()).toEqual({ reads: 2 })
})

test("hiding the tab does not drop reusable GETs", async () => {
  let reads = 0
  globalThis.fetch = (async (_input: string | URL | Request) => {
    reads += 1
    return Response.json({ reads })
  }) as typeof fetch
  const target = Object.assign(new EventTarget(), { visibilityState: "visible" })
  productionApiFetchVisibilityClearInstall(target)

  const url = "https://login.example.test/realms/realm-1/organization-roles"
  await productionApiFetch(url)
  target.visibilityState = "hidden"
  target.dispatchEvent(new Event("visibilitychange"))
  await productionApiFetch(url)
  expect(reads).toBe(1)
})
