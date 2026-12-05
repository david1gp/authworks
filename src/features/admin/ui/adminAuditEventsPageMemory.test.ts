import { beforeEach, describe, expect, test } from "bun:test"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { productionPageMemory } from "../../../ui/production/productionPageMemory.js"
import type { Event as TenantEvent } from "../../events/public/eventSchema.js"
import type { AdminAdapter } from "./adminAdapter.js"

const [{ createRoot, flush: flushSync }, { adminPageStateCreate }] = await Promise.all([
  import("solid-js"),
  import("./adminPageStateCreate.js"),
])

const eventsFixture = [{ id: "event-one" }, { id: "event-two" }] as unknown as TenantEvent[]

const flush = async () => {
  await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 0))
  await Promise.resolve()
}

const adapterCreate = (list: () => Promise<ReturnType<typeof resultCreate>>) =>
  ({ eventList: list }) as unknown as AdminAdapter

const pageCreate = (adapter: AdminAdapter) =>
  createRoot((dispose) => {
    const page = adminPageStateCreate({ adapter, confirm: () => false, screen: () => "audit-events" })
    return { dispose, page }
  })

beforeEach(() => {
  productionPageMemory.clear()
  productionPageMemory.scopeSet({ realmId: "realm-one", subjectId: "user-a" })
})

describe("admin audit events page memory", () => {
  test("a first visit shows the loading state, and a revisit renders the stored events while reloading", async () => {
    const first = pageCreate(adapterCreate(async () => resultCreate({ items: eventsFixture })))
    flushSync()
    await flush()
    expect(first.page.status()).toBe("ready")
    first.dispose()

    const revisit = pageCreate(adapterCreate(() => new Promise(() => undefined)))
    flushSync()
    await flush()

    expect(revisit.page.events().map((event) => event.id)).toEqual(["event-one", "event-two"])
    expect(revisit.page.status()).toBe("ready")
    expect(revisit.page.reloading()).toBe(true)
    revisit.dispose()
  })

  test("another subject finds no stored events and shows the loading state", async () => {
    const first = pageCreate(adapterCreate(async () => resultCreate({ items: eventsFixture })))
    flushSync()
    await flush()
    first.dispose()

    productionPageMemory.scopeSet({ realmId: "realm-one", subjectId: "user-b" })
    const other = pageCreate(adapterCreate(() => new Promise(() => undefined)))
    flushSync()
    await flush()

    expect(other.page.status()).toBe("loading")
    expect(other.page.events()).toEqual([])
    other.dispose()
  })
})
