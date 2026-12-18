import { beforeEach, describe, expect, test } from "bun:test"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { productionPageMemory } from "../../../ui/production/productionPageMemory.js"
import type { MachineAdminAdapter } from "./machineAdminAdapter.js"

const [{ createRoot }, { machineAdminPageStateCreate }] = await Promise.all([
  import("solid-js"),
  import("./machineAdminPageStateCreate.js"),
])

const machineUserFixture = { displayName: "Billing sync", id: "machine-user-one", status: "active" }

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

const refusalCreate = (op: string, message: string, code: string, statusCode: number) => {
  const failure = resultErrorCodedCreate(op, message, code, { requestId: "req-machine-refusal" })
  failure.statusCode = statusCode
  return failure
}

const pageCreate = (overrides: Partial<Record<keyof MachineAdminAdapter, unknown>>) =>
  createRoot(() =>
    machineAdminPageStateCreate({
      adapter: {
        credentialList: async () => resultCreate({ items: [], nextPageToken: undefined }),
        machineUserGet: async () => resultCreate(machineUserFixture),
        machineUserList: async () => resultCreate({ items: [machineUserFixture], nextPageToken: undefined }),
        ...overrides,
      } as unknown as MachineAdminAdapter,
      confirm: () => true,
      machineUserId: () => machineUserFixture.id,
      now: () => 0,
      screen: () => "machine-user-detail",
    }),
  )

beforeEach(() => {
  productionPageMemory.clear()
  productionPageMemory.scopeSet({ realmId: "realm-one", subjectId: "user-machine-refusal" })
})

describe("machine administration refused actions", () => {
  test("a step-up refusal of a credential revoke asks for a stronger sign-in instead of an inline notice", async () => {
    const page = pageCreate({
      credentialRevoke: async () =>
        refusalCreate(
          "credentialRevoke",
          "A stronger sign-in is required.",
          "authorization.insufficient-assurance",
          403,
        ),
    })
    await settle()

    await page.credentialRevoke("credential-one")

    expect(page.status()).toBe("assurance-required")
    expect(page.actionErrorGet()).toBeUndefined()
  })

  test("a refused credential revoke keeps the page ready and shows the refusal inline", async () => {
    const page = pageCreate({
      credentialRevoke: async () =>
        refusalCreate("credentialRevoke", "The credential is already revoked.", "machine-users.conflict", 409),
    })
    await settle()
    expect(page.status()).toBe("ready")

    await page.credentialRevoke("credential-one")

    expect(page.status()).toBe("ready")
    expect(page.actionErrorGet()).toEqual({
      code: "machine-users.conflict",
      message: "The credential is already revoked.",
      requestId: "req-machine-refusal",
      status: 409,
    })
    expect(page.dialogErrorGet()).toBeUndefined()
  })

  test("a refused credential issue stays in the dialog and keeps the page ready", async () => {
    const page = pageCreate({
      apiKeyCreate: async () =>
        refusalCreate("apiKeyCreate", "The expiry must be in the future.", "machine-users.invalid", 422),
    })
    await settle()

    const issued = await page.apiKeyCreate("machine-user-one", { name: "ci" })

    expect(issued).toBe(false)
    expect(page.status()).toBe("ready")
    expect(page.dialogErrorGet()).toEqual({
      code: "machine-users.invalid",
      message: "The expiry must be in the future.",
      requestId: "req-machine-refusal",
      status: 422,
    })
    expect(page.actionErrorGet()).toBeUndefined()
  })

  test("a 401 session-expired refusal ends the page", async () => {
    const page = pageCreate({
      credentialRevoke: async () =>
        refusalCreate("credentialRevoke", "Your session has ended.", "sessions.unauthorized", 401),
    })
    await settle()

    await page.credentialRevoke("credential-one")

    expect(page.status()).toBe("expired")
  })
})
