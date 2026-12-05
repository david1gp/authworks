import { describe, expect, test } from "bun:test"
import { flush } from "solid-js"
import type { AdminAdapter } from "../../src/features/admin/ui/adminAdapter.js"

const [{ createRoot }, { adminPageStateCreate }] = await Promise.all([
  import("solid-js"),
  import("../../src/features/admin/ui/adminPageStateCreate.js"),
])

type Result =
  | { readonly success: true; readonly data: unknown }
  | { readonly success: false; readonly code: string; readonly errorMessage: string; readonly statusCode: number }

const ok = (data: unknown): Result => ({ success: true, data })
const failed = (statusCode: number, code = `status.${statusCode}`): Result => ({
  success: false,
  code,
  errorMessage: `failed ${statusCode}`,
  statusCode,
})

const realm = {
  createdAt: 1,
  domains: ["realm.example"],
  id: "realm-1",
  name: "Realm One",
  status: "active",
  updatedAt: 1,
}
const summary = { memberCount: 3, organizationCount: 1 }
const events = { items: [{ id: "event-1" }], nextPageToken: undefined }
const usage = { limits: { dailyPerSender: 1, hourlyPerSender: 1 }, recent: [], senders: [] }

type Outcomes = {
  readonly sessionCurrent?: Result
  readonly realmGet?: Result
  readonly realmSummaryGet?: Result
  readonly eventList?: Result
  readonly whatsappOtpUsageGet?: Result
}

const adapterCreate = (outcomes: Outcomes = {}) => {
  const calls: string[] = []
  const gates: Array<() => void> = []
  const gated = (name: string, outcome: Result) => () => {
    calls.push(name)
    return new Promise<Result>((resolve) => {
      gates.push(() => resolve(outcome))
    })
  }
  const adapter = {
    sessionCurrent: gated("sessionCurrent", outcomes.sessionCurrent ?? ok({ session: "current" })),
    realmGet: gated("realmGet", outcomes.realmGet ?? ok({ realm })),
    realmSummaryGet: gated("realmSummaryGet", outcomes.realmSummaryGet ?? ok(summary)),
    eventList: gated("eventList", outcomes.eventList ?? ok(events)),
    whatsappOtpUsageGet: gated("whatsappOtpUsageGet", outcomes.whatsappOtpUsageGet ?? ok(usage)),
  }
  return {
    adapter,
    calls,
    release: () => {
      for (const open of gates.splice(0)) open()
    },
  }
}

const pageCreate = (adapter: ReturnType<typeof adapterCreate>["adapter"]) =>
  createRoot(() =>
    adminPageStateCreate({
      adapter: adapter as unknown as AdminAdapter,
      confirm: async () => true,
      screen: () => "realm",
    }),
  )

const settle = async () => {
  for (let index = 0; index < 20; index += 1) await new Promise((resolve) => setTimeout(resolve, 0))
  flush()
}

describe("admin realm home load", () => {
  test("starts every realm home read before any of them completes", async () => {
    const { adapter, calls, release } = adapterCreate()
    const page = pageCreate(adapter)
    await settle()

    expect([...calls].sort()).toEqual(
      ["eventList", "realmGet", "realmSummaryGet", "sessionCurrent", "whatsappOtpUsageGet"].sort(),
    )
    release()
    await settle()

    expect(page.status()).toBe("ready")
    expect(page.realm() as unknown).toEqual(realm)
    expect(page.realmSummary() as unknown).toEqual(summary)
    expect(page.events() as unknown).toEqual(events.items)
    expect(page.whatsappUsage() as unknown).toEqual(usage)
  })

  test("keeps the session failure as the status when the session probe fails", async () => {
    const { adapter, release } = adapterCreate({ sessionCurrent: failed(401, "sessions.unauthorized") })
    const page = pageCreate(adapter)
    await settle()
    release()
    await settle()

    expect(page.status()).toBe("expired")
    expect(page.realm() as unknown).toBeUndefined()
    expect(page.session()).toBeUndefined()
  })

  test("reports a realm read failure with its own status and skips realm state", async () => {
    const { adapter, release } = adapterCreate({ realmGet: failed(403, "realms.forbidden") })
    const page = pageCreate(adapter)
    await settle()
    release()
    await settle()

    expect(page.status()).toBe("permission-denied")
    expect(page.realm() as unknown).toBeUndefined()
  })

  test("keeps optional summary, events and WhatsApp tiles empty when those reads fail", async () => {
    const { adapter, release } = adapterCreate({
      eventList: failed(500),
      realmSummaryGet: failed(500),
      whatsappOtpUsageGet: failed(500),
    })
    const page = pageCreate(adapter)
    await settle()
    release()
    await settle()

    expect(page.status()).toBe("ready")
    expect(page.realm() as unknown).toEqual(realm)
    expect(page.realmSummary() as unknown).toBeUndefined()
    expect(page.events() as unknown).toEqual([])
    expect(page.whatsappUsage() as unknown).toBeUndefined()
  })
})
