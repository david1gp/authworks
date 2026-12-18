import { describe, expect, mock, test } from "bun:test"

// The Solid runtime is not resolvable under the test condition, so the primitives the
// users page state creator uses are replaced with equivalent non-reactive behaviour.
mock.module("solid-js", () => ({
  createEffect: (compute: () => unknown, apply: (next: unknown) => unknown, options?: { defer?: boolean }) => {
    const next = compute()
    if (!options?.defer) apply(next)
  },
  createSignal: <T>(initial: T) => {
    let value = initial
    return [() => value, (next: T) => (value = next)] as const
  },
  untrack: <T>(read: () => T) => read(),
}))

import type { DirectoryAdminAdapter } from "../../src/features/directory/ui/directoryAdminAdapter.js"

const [
  { directoryAdminUsersPageStateCreate },
  { resultErrorCreate },
  { resultErrorCodedCreate },
  { resultCreate },
  { englishCatalog },
] = await Promise.all([
  import("../../src/features/directory/ui/directoryAdminUsersPageStateCreate.js"),
  import("../../src/platform/errors/resultErrorCreate.js"),
  import("../../src/platform/errors/resultErrorCodedCreate.js"),
  import("../../src/platform/errors/resultCreate.js"),
  import("../../src/ui/i18n/model/englishCatalog.js"),
])

const emptySummary = { roles: { admin: 0, guest: 0, member: 0, owner: 0 }, total: 0 }

const listOk = <T>(data: T) => Promise.resolve(resultCreate(data))

const failingServiceAccountCreate = () =>
  Promise.resolve(resultErrorCreate("serviceAccountCreate", "The service account was not created."))

const baseAdapter = (
  overrides?: Partial<Pick<DirectoryAdminAdapter, "invitationRevoke" | "serviceAccountCreate">>,
): DirectoryAdminAdapter => ({
  directoryUserCreate: () => Promise.resolve(resultErrorCreate("directoryUserCreate", "The user was not created.")),
  invitationCreate: () => Promise.resolve(resultErrorCreate("invitationCreate", "The invitation was not sent.")),
  invitationList: () => listOk({ items: [] }),
  invitationRevoke: () => listOk({ revoked: true }),
  membershipCreate: () => Promise.resolve(resultErrorCreate("membershipCreate", "The membership was not created.")),
  organizationUserList: () => listOk({ items: [] }),
  organizationUserSummary: () => listOk(emptySummary),
  realmUserList: () => listOk({ items: [] }),
  serviceAccountCreate: failingServiceAccountCreate,
  serviceAccountList: () => listOk({ items: [] }),
  ...overrides,
})

const pageCreate = (adapter: ReturnType<typeof baseAdapter>) =>
  directoryAdminUsersPageStateCreate({
    adapter,
    confirm: () => true,
    invitationOrigin: "https://auth.example",
    organizationId: () => "org-1",
    realmAdministrator: () => true,
    realmId: () => "realm-1",
    search: () => "",
  })

describe("users page dialog failures", () => {
  test("a rejected service account create surfaces the reason in the dialog", async () => {
    const page = pageCreate(baseAdapter())
    await Promise.resolve()

    const created = await page.serviceAccountCreateSubmit({ displayName: "Sync", scopes: "", userName: "sync" })

    expect(created).toBe(false)
    expect(page.formRefusal()?.message).toBe("The service account was not created.")
    expect(["ready", "empty"]).toContain(page.status())
    expect(page.serviceSecret()).toBeUndefined()
  })

  test("a rejected invitation create surfaces the reason in the dialog", async () => {
    const page = pageCreate(baseAdapter())
    await Promise.resolve()

    await page.invitationCreateSubmit({ email: "ada@example.com", roles: ["member"] })

    expect(page.formRefusal()?.message).toBe("The invitation was not sent.")
    expect(["ready", "empty"]).toContain(page.status())
    expect(page.invitationToken()).toBeUndefined()
  })

  test("a rejected human user create surfaces the reason in the dialog", async () => {
    const page = pageCreate(baseAdapter())
    await Promise.resolve()

    await page.userCreateSubmit({ email: "ada@example.com", profile: {}, userName: "ada" })

    expect(page.formRefusal()?.message).toBe("The user was not created.")
    expect(["ready", "empty"]).toContain(page.status())
    expect(page.createdUser()).toBeUndefined()
  })

  test("a refused invitation revoke is an inline refusal with its code and request id; the page stays ready", async () => {
    const page = pageCreate(
      baseAdapter({
        invitationRevoke: () =>
          Promise.resolve(
            resultErrorCodedCreate("invitationRevoke", "The invitation cannot be revoked.", "organizations.forbidden", {
              requestId: "req-revoke-0001",
            }),
          ),
      }),
    )
    await Promise.resolve()

    await page.invitationRevoke("invitation-1", "ada@example.com")

    expect(["ready", "empty"]).toContain(page.status())
    expect(page.actionRefusal()).toEqual({
      code: "organizations.forbidden",
      message: "The invitation cannot be revoked.",
      requestId: "req-revoke-0001",
    })
    expect(page.formRefusal()).toBeUndefined()
  })

  test("a lost session during a dialog submit takes the page to its expired state", async () => {
    const sessionLost = Object.assign(
      resultErrorCodedCreate("serviceAccountCreate", "Your session has expired.", "sessions.unauthorized"),
      { statusCode: 401 },
    )
    const page = pageCreate(baseAdapter({ serviceAccountCreate: () => Promise.resolve(sessionLost) }))
    await Promise.resolve()

    await page.serviceAccountCreateSubmit({ displayName: "Sync", scopes: "", userName: "sync" })

    expect(page.status()).toBe("expired")
  })

  test("a created service account clears the dialog error channel", async () => {
    const page = pageCreate(
      baseAdapter({
        serviceAccountCreate: () =>
          listOk({
            clientId: "sync",
            machineUser: {
              createdAt: 0,
              displayName: "Sync",
              id: "01900000-0000-7000-8000-000000000071",
              realmId: "01900000-0000-7000-8000-000000000072",
              scopes: [],
              status: "active",
              updatedAt: 0,
              userName: "sync",
            },
            secret: "secret",
          }),
      }),
    )
    await Promise.resolve()

    const created = await page.serviceAccountCreateSubmit({ displayName: "Sync", scopes: "", userName: "sync" })

    expect(created).toBe(true)
    expect(page.validationMessage()).toBeUndefined()
    expect(page.serviceSecret()?.secret).toBe("secret")
  })

  test("the mirrored fallback message exists in the English catalog", () => {
    expect(englishCatalog["common.error"]).toBeString()
  })
})
