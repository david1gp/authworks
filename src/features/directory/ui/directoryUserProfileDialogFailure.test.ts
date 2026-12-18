import { beforeEach, describe, expect, test } from "bun:test"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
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

/** A refused request as the HTTP client reports it: the error code plus the response status. */
const refusalCreate = (op: string, message: string, code: string, statusCode: number) => {
  const failure = resultErrorCodedCreate(op, message, code, { requestId: "req-directory-refusal" })
  failure.statusCode = statusCode
  return failure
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
      passwordSet: async () =>
        resultErrorCodedCreate("passwordSet", message, "passwords.invalid", { requestId: "req-directory-passwords" }),
    })
    flushSync()
    await flush()
    expect(page.statusGet()).toBe("ready")

    page.passwordSet("Aa1!short")
    page.passwordConfirmSet("Aa1!short")
    flushSync()
    expect(await page.passwordSubmit()).toBe(false)
    flushSync()

    expect(page.formErrorGet()).toEqual({ code: "passwords.invalid", message, requestId: "req-directory-passwords" })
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

    expect(page.formErrorGet()?.message).toBe(message)
    expect(page.statusGet()).toBe("ready")
    dispose()
  })

  test("a lost session during a dialog submit still takes the page to its expired state", async () => {
    const { dispose, page } = pageCreate({
      passwordSet: async () =>
        refusalCreate("passwordSet", "Your session has expired. Sign in again.", "sessions.unauthorized", 401),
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

describe("directory user profile refused actions", () => {
  test("a refused role save is reported in the role dialog and the dialog stays open", async () => {
    const message = "The project does not accept this role."
    const { dispose, page } = pageCreate({
      projectRoleList: async () => resultCreate([{ key: "editor", displayName: "Editor" }]),
      assignmentCreate: async () => refusalCreate("assignmentCreate", message, "assignments.conflict", 409),
    })
    flushSync()
    await flush()

    await page.assignRolesLoad("project-one")
    page.assignRoleToggle("editor")
    flushSync()
    expect(await page.assignRolesSave()).toBe(false)
    flushSync()

    expect(page.formErrorGet()?.message).toBe(message)
    expect(page.actionErrorGet()).toBeUndefined()
    expect(page.statusGet()).toBe("ready")
    expect(page.profileGet()?.user?.userName).toBe("ada.osei")
    dispose()
  })

  test("a refused team assignment is reported inline in the access tab and keeps the page on screen", async () => {
    const message = "The team is closed to new members."
    const { dispose, page } = pageCreate({
      teamMemberAssign: async () => refusalCreate("teamMemberAssign", message, "teams.conflict", 409),
    })
    flushSync()
    await flush()

    expect(await page.teamAssignSubmit("team-two")).toBe(false)
    flushSync()

    expect(page.formErrorGet()?.message).toBe(message)
    expect(page.statusGet()).toBe("ready")
    dispose()
  })

  test("a refused realm administrator revoke is an inline notice and the page stays on screen", async () => {
    const message = "The last realm administrator cannot be removed."
    const { dispose, page } = pageCreate({
      realmAdministratorRevoke: async () =>
        refusalCreate("realmAdministratorRevoke", message, "realm-administrators.conflict", 409),
    })
    flushSync()
    await flush()

    await page.realmAdministratorRevoke()
    flushSync()

    expect(page.actionErrorGet()?.message).toBe(message)
    expect(page.statusGet()).toBe("ready")
    dispose()
  })

  test("a refused lifecycle change is an inline notice and the page stays on screen", async () => {
    const message = "The user cannot be suspended right now."
    const { dispose, page } = pageCreate({
      userLifecycleSet: async () => refusalCreate("userLifecycleSet", message, "users.conflict", 409),
    })
    flushSync()
    await flush()

    await page.lifecycleSet("suspended")
    flushSync()

    expect(page.actionErrorGet()?.message).toBe(message)
    expect(page.statusGet()).toBe("ready")
    dispose()
  })

  test("a forbidden passkey revoke is an inline notice, not a permission-denied page", async () => {
    const message = "You may not revoke this passkey."
    const { dispose, page } = pageCreate({
      passkeyRevoke: async () => refusalCreate("passkeyRevoke", message, "passkeys.forbidden", 403),
    })
    flushSync()
    await flush()

    await page.passkeyRevoke("credential-one")
    flushSync()

    expect(page.actionErrorGet()?.message).toBe(message)
    expect(page.statusGet()).toBe("ready")
    dispose()
  })

  test("a refused membership add from the menu is an inline notice", async () => {
    const message = "The user already belongs to this organization."
    const { dispose, page } = pageCreate({
      membershipCreate: async () => refusalCreate("membershipCreate", message, "memberships.conflict", 409),
    })
    flushSync()
    await flush()

    await page.membershipAdd()
    flushSync()

    expect(page.actionErrorGet()?.message).toBe(message)
    expect(page.statusGet()).toBe("ready")
    dispose()
  })

  test("a lost session during a menu action still takes the page to its expired state", async () => {
    const { dispose, page } = pageCreate({
      passkeyRevoke: async () =>
        refusalCreate("passkeyRevoke", "Your session has expired. Sign in again.", "sessions.unauthorized", 401),
    })
    flushSync()
    await flush()

    await page.passkeyRevoke("credential-one")
    flushSync()

    expect(page.statusGet()).toBe("expired")
    dispose()
  })
})

describe("directory user profile error details", () => {
  test("an inline refusal keeps its code, status and request id for the notice", async () => {
    const { dispose, page } = pageCreate({
      membershipCreate: async () =>
        refusalCreate("membershipCreate", "The user is already a member.", "memberships.conflict", 409),
    })
    flushSync()
    await flush()

    await page.membershipAdd()
    flushSync()

    expect(page.actionErrorGet()).toEqual({
      code: "memberships.conflict",
      message: "The user is already a member.",
      requestId: "req-directory-refusal",
      status: 409,
    })
    dispose()
  })

  test("a client-side validation error has a message only and no request id", async () => {
    const { dispose, page } = pageCreate({})
    flushSync()
    await flush()

    page.deleteConfirmSet("someone-else")
    flushSync()
    expect(await page.deleteSubmit()).toBe(false)
    flushSync()

    expect(page.formErrorGet()).toEqual({ message: messageTranslate("admin.userProfile.deleteConfirmMismatch") })
    dispose()
  })
})
