import { describe, expect, test } from "bun:test"
import { accountUserMeGetShareCreate } from "./accountUserMeGetShareCreate.js"

type UserMeGet = Parameters<typeof accountUserMeGetShareCreate>[0]

/** A `/me` reader whose responses are resolved by the test, so in-flight timing is explicit. */
function pendingUserMeGet() {
  const calls: { readonly options: unknown; readonly realmId: string }[] = []
  const resolvers: ((value: unknown) => void)[] = []
  const userMeGet = (realmId: string, options?: unknown) =>
    new Promise((resolve) => {
      calls.push({ options, realmId })
      resolvers.push(resolve)
    })
  return {
    calls,
    resolveAll: () => {
      for (const resolve of resolvers) resolve({ status: "current", success: true })
    },
    userMeGet: userMeGet as unknown as UserMeGet,
  }
}

describe("accountUserMeGetShareCreate", () => {
  test("concurrent reads for the same realm share one request", async () => {
    const reader = pendingUserMeGet()
    const shared = accountUserMeGetShareCreate(reader.userMeGet)
    const first = shared("r1")
    const second = shared("r1")
    expect(reader.calls).toHaveLength(1)
    reader.resolveAll()
    expect(await first).toBe(await second)
  })

  test("a read after the shared request settles goes to the network again", async () => {
    const reader = pendingUserMeGet()
    const shared = accountUserMeGetShareCreate(reader.userMeGet)
    const first = shared("r1")
    reader.resolveAll()
    await first
    await Promise.resolve()
    void shared("r1")
    expect(reader.calls).toHaveLength(2)
  })

  test("conditional reads with options are never joined", () => {
    const reader = pendingUserMeGet()
    const shared = accountUserMeGetShareCreate(reader.userMeGet)
    void shared("r1")
    void shared("r1", { ifModifiedSince: "Mon, 01 Jan 2024 00:00:00 GMT" })
    expect(reader.calls).toHaveLength(2)
  })
})
