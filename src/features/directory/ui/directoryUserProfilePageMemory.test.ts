import { beforeEach, describe, expect, test } from "bun:test"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { productionPageMemory } from "../../../ui/production/productionPageMemory.js"
import type { DirectoryUserProfileAdapter } from "./directoryUserProfileAdapter.js"

const [{ createRoot, flush: flushSync }, { directoryUserProfilePageStateCreate }] = await Promise.all([
  import("solid-js"),
  import("./directoryUserProfilePageStateCreate.js"),
])

const userFixture = {
  createdAt: 1_755_782_400_000,
  email: "ada.osei@acme.example",
  emailVerified: true,
  id: "user-one",
  profile: { displayName: "Ada Osei" },
  realmId: "realm-one",
  state: "active",
  updatedAt: 1_755_782_400_000,
  userName: "ada.osei",
  verificationState: "verified",
} as const

const methodsFixture = resultCreate({
  emailOtp: { available: false },
  passkeys: { credentials: [] },
  password: { available: true },
  recoveryCodes: { available: false, generatedAt: null, remaining: 0 },
  totp: { enrolled: false, enrollments: [] },
})

const flush = async () => {
  await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 0))
  await Promise.resolve()
}

const adapterCreate = (userGet: () => Promise<ReturnType<typeof resultCreate>>) =>
  ({
    authenticationMethodsGet: async () => methodsFixture,
    sessionsList: async () => resultCreate([]),
    teamList: async () => resultCreate({ items: [] }),
    userGet,
    userTeamGet: async () => resultCreate({ team: null }),
  }) as unknown as DirectoryUserProfileAdapter

const pageCreate = (adapter: DirectoryUserProfileAdapter) =>
  createRoot((dispose) => {
    const page = directoryUserProfilePageStateCreate(adapter, {
      actorOrganizationRoles: () => ["owner"],
      actorRealmAdministrator: () => false,
      actorUserId: () => "admin-user",
      confirm: () => false,
      organizationId: () => "organization-one",
      realmId: () => "realm-one",
      userId: () => "user-one",
    })
    return { dispose, page }
  })

beforeEach(() => {
  productionPageMemory.clear()
  productionPageMemory.scopeSet({ realmId: "realm-one", subjectId: "user-a" })
})

describe("directory user profile page memory", () => {
  test("a revisit renders the stored profile at once, reloading", async () => {
    const first = pageCreate(adapterCreate(async () => resultCreate({ user: userFixture, access: undefined })))
    flushSync()
    await flush()
    expect(first.page.statusGet()).toBe("ready")
    first.dispose()

    const revisit = pageCreate(adapterCreate(() => new Promise(() => undefined)))
    flushSync()
    await flush()

    expect(revisit.page.profileGet()?.user?.userName).toBe("ada.osei")
    expect(revisit.page.statusGet()).toBe("ready")
    expect(revisit.page.reloadingGet()).toBe(true)
    revisit.dispose()
  })
})
