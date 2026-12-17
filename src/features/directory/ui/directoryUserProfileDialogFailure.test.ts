import { beforeEach, describe, expect, test } from "bun:test"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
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

const pageCreate = (overrides: Partial<Record<keyof DirectoryUserProfileAdapter, unknown>>) =>
  createRoot((dispose) => {
    const adapter = {
      authenticationMethodsGet: async () => methodsFixture,
      sessionsList: async () => resultCreate([]),
      teamList: async () => resultCreate({ items: [] }),
      userGet: async () => resultCreate({ access: undefined, user: userFixture }),
      userTeamGet: async () => resultCreate({ team: null }),
      ...overrides,
    } as unknown as DirectoryUserProfileAdapter
    const page = directoryUserProfilePageStateCreate(adapter, {
      actorOrganizationRoles: () => ["owner"],
      actorRealmAdministrator: () => true,
      actorUserId: () => "admin-user",
      confirm: () => true,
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

describe("directory user profile dialog submits", () => {
  test("a password the server refuses is reported in the dialog and keeps the profile on screen", async () => {
    const message = "The password does not meet the password policy."
    const { dispose, page } = pageCreate({
      passwordSet: async () => resultErrorCodedCreate("passwordSet", message, "passwords.invalid"),
    })
    flushSync()
    await flush()
    expect(page.statusGet()).toBe("ready")

    page.passwordSet("Aa1!short")
    page.passwordConfirmSet("Aa1!short")
    flushSync()
    expect(await page.passwordSubmit()).toBe(false)
    flushSync()

    expect(page.formErrorGet()).toBe(message)
    expect(page.errorGet()).toBeUndefined()
    expect(page.statusGet()).toBe("ready")
    expect(page.profileGet()?.user?.userName).toBe("ada.osei")
    dispose()
  })

  test("a refused user deletion is reported in the dialog and keeps the profile on screen", async () => {
    const message = "The user could not be deleted."
    const { dispose, page } = pageCreate({
      userDelete: async () => resultErrorCodedCreate("userDelete", message, "users.conflict"),
    })
    flushSync()
    await flush()

    page.deleteConfirmSet("ada.osei")
    flushSync()
    expect(await page.deleteSubmit()).toBe(false)
    flushSync()

    expect(page.formErrorGet()).toBe(message)
    expect(page.statusGet()).toBe("ready")
    dispose()
  })

  test("a lost session during a dialog submit still takes the page to its expired state", async () => {
    const { dispose, page } = pageCreate({
      passwordSet: async () =>
        resultErrorCodedCreate("passwordSet", "Your session has expired. Sign in again.", "sessions.unauthorized"),
    })
    flushSync()
    await flush()

    page.passwordSet("Aa1!longenough")
    page.passwordConfirmSet("Aa1!longenough")
    flushSync()
    expect(await page.passwordSubmit()).toBe(false)
    flushSync()

    expect(page.statusGet()).toBe("expired")
    dispose()
  })
})
