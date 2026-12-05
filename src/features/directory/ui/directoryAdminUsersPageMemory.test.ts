import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { flush as flushSync } from "solid-js"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { productionPageMemory } from "../../../ui/production/productionPageMemory.js"
import type { DirectoryEntry } from "../public/directoryEntrySchema.js"
import type { DirectoryAdminAdapter } from "./directoryAdminAdapter.js"

const [{ createRoot }, { directoryAdminUsersPageStateCreate }] = await Promise.all([
  import("solid-js"),
  import("./directoryAdminUsersPageStateCreate.js"),
])

const entryFixture: DirectoryEntry = {
  team: null,
  memberships: [],
  user: {
    createdAt: 1_755_782_400_000,
    email: "ada.osei@acme.example",
    emailVerified: true,
    id: "user-one",
    state: "active",
    userName: "ada.osei",
    verificationState: "verified",
  },
}

const storageCalls: string[] = []
const trackingStorage = {
  clear: () => storageCalls.push("clear"),
  getItem: (key: string) => (storageCalls.push(`getItem:${key}`), null),
  key: () => null,
  get length() {
    return 0
  },
  removeItem: (key: string) => storageCalls.push(`removeItem:${key}`),
  setItem: (key: string) => storageCalls.push(`setItem:${key}`),
}

const adapterCreate = (list: () => Promise<ReturnType<typeof resultCreate>>) =>
  ({
    directoryUserCreate: async () => resultCreate({ user: undefined as never }),
    invitationCreate: async () => ({ errorMessage: "unused", success: false }) as never,
    invitationList: async () => resultCreate({ items: [] }),
    invitationRevoke: async () => resultCreate({ revoked: true }),
    membershipCreate: async () => resultCreate({ membership: undefined as never }),
    organizationUserList: list,
    organizationUserSummary: async () => resultCreate({ roles: { admin: 0, guest: 0, member: 1, owner: 0 }, total: 1 }),
    realmUserList: list,
    serviceAccountCreate: async () => ({ errorMessage: "unused", success: false }) as never,
    serviceAccountList: async () => resultCreate({ items: [] }),
  }) as unknown as DirectoryAdminAdapter

const flush = async () => {
  await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 0))
  await Promise.resolve()
}

const pageCreate = (adapter: DirectoryAdminAdapter) =>
  createRoot((dispose) => {
    const page = directoryAdminUsersPageStateCreate({
      adapter,
      confirm: () => false,
      invitationOrigin: "https://auth.example",
      organizationId: () => "organization-one",
      realmAdministrator: () => false,
      realmId: () => "realm-one",
      search: () => "",
    })
    return { dispose, page }
  })

beforeEach(() => {
  productionPageMemory.clear()
  productionPageMemory.scopeSet({ realmId: "realm-one", subjectId: "user-a" })
  storageCalls.length = 0
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: trackingStorage })
})

afterEach(() => {
  Reflect.deleteProperty(globalThis, "localStorage")
})

describe("directory admin users page memory", () => {
  test("never touches localStorage, and a revisit renders the stored rows from memory", async () => {
    const adapter = adapterCreate(async () => resultCreate({ items: [entryFixture] }))
    const first = pageCreate(adapter)
    flushSync()
    await flush()
    expect(first.page.status()).toBe("ready")
    first.dispose()

    const revisit = pageCreate(adapterCreate(() => new Promise(() => undefined)))
    flushSync()
    await flush()

    expect(revisit.page.people().map((entry) => entry.user.id)).toEqual(["user-one"])
    expect(revisit.page.status()).toBe("ready")
    expect(revisit.page.reloading()).toBe(true)
    expect(storageCalls).toEqual([])
    revisit.dispose()
  })
})
