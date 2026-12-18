import { describe, expect, test } from "bun:test"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { productionPageMemory } from "../../../ui/production/productionPageMemory.js"
import type { OidcAdminAdapter } from "./oidcAdminAdapter.js"

const [{ createRoot }, { oidcAdminPageStateCreate }] = await Promise.all([
  import("solid-js"),
  import("./oidcAdminPageStateCreate.js"),
])

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

const refusalCreate = (op: string, message: string, code: string, statusCode: number) => {
  const failure = resultErrorCodedCreate(op, message, code, { requestId: "req-oidc-refusal" })
  failure.statusCode = statusCode
  return failure
}

/** A detail page for one client whose list and signing keys load, so only the refused call matters. */
const detailPageCreate = (overrides: Partial<Record<keyof OidcAdminAdapter, unknown>>) =>
  createRoot(() => {
    const adapter = {
      clientGet: async () => resultCreate({ id: "client-one", name: "Portal" }),
      clientList: async () => resultCreate({ items: [] }),
      consentList: async () => resultCreate({ items: [] }),
      discoveryGet: async () => resultCreate({}),
      jwksGet: async () => resultCreate({ keys: [] }),
      signingKeyList: async () => resultCreate({ items: [] }),
      ...overrides,
    } as unknown as OidcAdminAdapter
    return oidcAdminPageStateCreate({
      adapter,
      clientId: () => "client-one",
      confirm: () => true,
      consentUserId: () => undefined,
      screen: () => "oidc-client-detail",
    })
  })

const listPageCreate = (overrides: Partial<Record<keyof OidcAdminAdapter, unknown>>) =>
  createRoot(() =>
    oidcAdminPageStateCreate({
      adapter: {
        clientList: async () => resultCreate({ items: [{ id: "client-one", name: "Portal" }] }),
        ...overrides,
      } as unknown as OidcAdminAdapter,
      clientId: () => undefined,
      confirm: () => true,
      consentUserId: () => undefined,
      screen: () => "oidc-clients",
    }),
  )

describe("oidc administration refused actions", () => {
  test("a refused signing key retire keeps the page ready and shows the refusal inline", async () => {
    productionPageMemory.clear()
    productionPageMemory.scopeSet({ realmId: "realm-one", subjectId: "user-refusal-keys" })
    const page = detailPageCreate({
      signingKeyRetire: async () =>
        refusalCreate("signingKeyRetire", "The last active signing key cannot be retired.", "oidc.conflict", 409),
    })
    await settle()
    expect(page.status()).toBe("ready")

    await page.signingKeyRetire("key-one")

    expect(page.status()).toBe("ready")
    expect(page.actionErrorGet()).toEqual({
      code: "oidc.conflict",
      message: "The last active signing key cannot be retired.",
      requestId: "req-oidc-refusal",
      status: 409,
    })
  })

  test("a refused client create keeps the page ready and reports the refusal in the dialog", async () => {
    productionPageMemory.clear()
    productionPageMemory.scopeSet({ realmId: "realm-one", subjectId: "user-refusal-create" })
    const page = listPageCreate({
      clientCreate: async () =>
        refusalCreate("clientCreate", "A client with this name already exists.", "oidc.duplicate", 409),
    })
    await settle()

    const created = await page.clientCreate({ name: "Portal" } as never)

    expect(created).toBe(false)
    expect(page.status()).toBe("ready")
    expect(page.dialogErrorGet()).toEqual({
      code: "oidc.duplicate",
      message: "A client with this name already exists.",
      requestId: "req-oidc-refusal",
      status: 409,
    })
    expect(page.actionErrorGet()).toBeUndefined()
  })

  test("a 401 session-expired refusal ends the page", async () => {
    productionPageMemory.clear()
    productionPageMemory.scopeSet({ realmId: "realm-one", subjectId: "user-refusal-expired" })
    const page = detailPageCreate({
      signingKeyRetire: async () =>
        refusalCreate("signingKeyRetire", "Your session has ended.", "sessions.unauthorized", 401),
    })
    await settle()

    await page.signingKeyRetire("key-one")

    expect(page.status()).toBe("expired")
  })
})
