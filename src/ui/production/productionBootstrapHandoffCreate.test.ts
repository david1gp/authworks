import { describe, expect, test } from "bun:test"
import type { SessionResponse } from "../../features/sessions/public/sessionResponseSchema.js"
import { productionBootstrapHandoffCreate } from "./productionBootstrapHandoffCreate.js"

const windowMs = 10_000
const session = { session: { id: "s1" } } as unknown as SessionResponse

function setup() {
  let clock = 0
  const handoff = productionBootstrapHandoffCreate({ now: () => clock, windowMs })
  return {
    advance: (ms: number) => {
      clock += ms
    },
    handoff,
  }
}

describe("productionBootstrapHandoffCreate", () => {
  test("serves the primed session to every reader within the window, for the same realm", () => {
    const { handoff } = setup()
    handoff.prime({ realmId: "r1", userId: "u1", values: { session } })
    expect(handoff.take("session", { realmId: "r1" })).toBe(session)
    expect(handoff.take("session", { realmId: "r1" })).toBe(session)
  })

  test("ignores values for a different realm", () => {
    const { handoff } = setup()
    handoff.prime({ realmId: "r1", userId: "u1", values: { session } })
    expect(handoff.take("session", { realmId: "r2" })).toBeUndefined()
  })

  test("ignores user-scoped values for a different user, and without a user", () => {
    const { handoff } = setup()
    const user = { capabilities: {}, user: { id: "u1" } } as never
    handoff.prime({ realmId: "r1", userId: "u1", values: { user } })
    expect(handoff.take("user", { realmId: "r1", userId: "u2" })).toBeUndefined()
    expect(handoff.take("user", { realmId: "r1" })).toBeUndefined()
    expect(handoff.take("user", { realmId: "r1", userId: "u1" })).toBe(user)
  })

  test("fetches fresh once the window has passed", () => {
    const { advance, handoff } = setup()
    handoff.prime({ realmId: "r1", userId: "u1", values: { session } })
    advance(windowMs - 1)
    expect(handoff.take("session", { realmId: "r1" })).toBe(session)
    advance(1)
    expect(handoff.take("session", { realmId: "r1" })).toBeUndefined()
  })

  test("serves nothing after clear, and nothing for kinds that were not primed", () => {
    const { handoff } = setup()
    handoff.prime({ realmId: "r1", userId: "u1", values: { session } })
    expect(handoff.take("memberships", { realmId: "r1", userId: "u1" })).toBeUndefined()
    handoff.clear()
    expect(handoff.take("session", { realmId: "r1" })).toBeUndefined()
  })

  test("a newer priming replaces the older one", () => {
    const { handoff } = setup()
    handoff.prime({ realmId: "r1", userId: "u1", values: { session } })
    const next = { session: { id: "s2" } } as unknown as SessionResponse
    handoff.prime({ realmId: "r2", values: { session: next } })
    expect(handoff.take("session", { realmId: "r1" })).toBeUndefined()
    expect(handoff.take("session", { realmId: "r2" })).toBe(next)
  })
})
