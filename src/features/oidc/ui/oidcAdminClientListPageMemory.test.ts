import { beforeEach, describe, expect, test } from "bun:test"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { productionPageMemory } from "../../../ui/production/productionPageMemory.js"
import type { OidcClient } from "../public/oidcClientSchema.js"
import type { OidcAdminAdapter } from "./oidcAdminAdapter.js"

const [{ createRoot, flush: flushSync }, { oidcAdminPageStateCreate }] = await Promise.all([
  import("solid-js"),
  import("./oidcAdminPageStateCreate.js"),
])

const clientFixture = { id: "client-one", name: "Portal" } as unknown as OidcClient

const flush = async () => {
  await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 0))
  await Promise.resolve()
}

const adapterCreate = (list: () => Promise<ReturnType<typeof resultCreate>>) =>
  ({ clientList: list }) as unknown as OidcAdminAdapter

const pageCreate = (adapter: OidcAdminAdapter) =>
  createRoot((dispose) => {
    const page = oidcAdminPageStateCreate({
      adapter,
      clientId: () => undefined,
      confirm: () => false,
      consentUserId: () => undefined,
      screen: () => "oidc-clients",
    })
    return { dispose, page }
  })

beforeEach(() => {
  productionPageMemory.clear()
  productionPageMemory.scopeSet({ realmId: "realm-one", subjectId: "user-a" })
})

describe("oidc client list page memory", () => {
  test("a revisit renders the stored client list at once, reloading", async () => {
    const first = pageCreate(adapterCreate(async () => resultCreate({ items: [clientFixture] })))
    flushSync()
    await flush()
    expect(first.page.status()).toBe("ready")
    first.dispose()

    const revisit = pageCreate(adapterCreate(() => new Promise(() => undefined)))
    flushSync()
    await flush()

    expect(revisit.page.clients().map((client) => client.id)).toEqual(["client-one"])
    expect(revisit.page.status()).toBe("ready")
    expect(revisit.page.reloading()).toBe(true)
    expect(revisit.page.issuedSecret()).toBeUndefined()
    revisit.dispose()
  })
})
