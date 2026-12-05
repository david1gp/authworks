import { describe, expect, test } from "bun:test"
import { productionBootstrapHandoff } from "../../../ui/production/productionBootstrapHandoff.js"
import { productionApiFetchReset } from "../../../ui/production/productionApiFetchReset.js"
import type { ProductionSessionContextValue } from "../../../ui/production/productionSessionContextValue.js"
import type { UserCurrentResponse } from "../../users/public/userCurrentResponseSchema.js"
import { accountUserMeHandoffCreate } from "./accountUserMeHandoffCreate.js"

function sessionFor(userId: string) {
  return {
    guard: { authentication: { status: "authenticated", userId } },
  } as unknown as ProductionSessionContextValue
}

const bootstrapUser = { capabilities: {}, user: { id: "u1" } } as unknown as UserCurrentResponse

function networkSpy() {
  const calls: string[] = []
  const userMeGet = async (realmId: string) => {
    calls.push(realmId)
    return {
      data: { capabilities: {}, user: { id: "fresh" } } as unknown as UserCurrentResponse,
      status: "current" as const,
      success: true as const,
    }
  }
  return { calls, userMeGet }
}

describe("accountUserMeHandoffCreate", () => {
  test("bootstrap then first account load makes no /me request, a later load fetches", async () => {
    productionApiFetchReset()
    productionBootstrapHandoff.prime({ realmId: "r1", userId: "u1", values: { user: bootstrapUser } })
    const network = networkSpy()
    const userMeGet = accountUserMeHandoffCreate(network.userMeGet, sessionFor("u1"))

    const first = await userMeGet("r1")
    const second = await userMeGet("r1")
    expect(first).toEqual({ data: bootstrapUser, status: "current", success: true })
    expect(second).toEqual({ data: bootstrapUser, status: "current", success: true })
    expect(network.calls).toEqual([])

    productionApiFetchReset()
    const later = await userMeGet("r1")
    expect(network.calls).toEqual(["r1"])
    expect(later).toMatchObject({ data: { user: { id: "fresh" } }, success: true })
  })

  test("ignores the bootstrap value for another realm or user", async () => {
    productionApiFetchReset()
    productionBootstrapHandoff.prime({ realmId: "r1", userId: "u1", values: { user: bootstrapUser } })
    const network = networkSpy()

    await accountUserMeHandoffCreate(network.userMeGet, sessionFor("u1"))("r2")
    await accountUserMeHandoffCreate(network.userMeGet, sessionFor("u2"))("r1")
    expect(network.calls).toEqual(["r2", "r1"])
    productionApiFetchReset()
  })

  test("conditional reads always go to the network", async () => {
    productionApiFetchReset()
    productionBootstrapHandoff.prime({ realmId: "r1", userId: "u1", values: { user: bootstrapUser } })
    const seen: unknown[] = []
    const userMeGet = accountUserMeHandoffCreate(async (_realmId, options) => {
      seen.push(options)
      return { status: "unchanged", success: true } as const
    }, sessionFor("u1"))

    await userMeGet("r1", { ifNoneMatch: "etag" } as never)
    expect(seen).toHaveLength(1)
    productionApiFetchReset()
  })
})
