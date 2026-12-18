import { describe, expect, test } from "bun:test"
import { createRoot } from "solid-js"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { User } from "../../users/public/userSchema.js"
import type { DirectoryAdminAdapter } from "./directoryAdminAdapter.js"

const { directoryAdminUsersPageStateCreate } = await import("./directoryAdminUsersPageStateCreate.js")
type UsersPage = ReturnType<typeof directoryAdminUsersPageStateCreate>

const createdUserFixture: User = {
  createdAt: 1_755_782_400_000,
  email: "new.person@acme.example",
  emailVerified: false,
  id: "user-new",
  profile: {},
  realmId: "realm-one",
  state: "initial",
  updatedAt: 1_755_782_400_000,
  userName: "new.person",
  verificationState: "unverified",
} as User

type AdapterCalls = {
  directoryUserCreate: number
  membershipCreate: Array<{ organizationId: string; userId: string; roles: readonly string[] }>
}

const adapterStubCreate = (calls: AdapterCalls, membershipFailure?: string): DirectoryAdminAdapter =>
  ({
    directoryUserCreate: async () => {
      calls.directoryUserCreate += 1
      return resultCreate({ user: createdUserFixture })
    },
    invitationList: async () => resultCreate({ items: [] }),
    membershipCreate: async (organizationId: string, input: { roles: readonly string[]; userId: string }) => {
      calls.membershipCreate.push({ organizationId, roles: [...input.roles], userId: input.userId })
      if (membershipFailure !== undefined)
        return resultErrorCodedCreate("test.membershipCreate", membershipFailure, "organizations.invalid")
      return resultCreate({
        membership: {
          createdAt: 1,
          id: "membership-new",
          organizationId,
          realmId: "realm-one",
          roles: [...input.roles],
          updatedAt: 1,
          userId: input.userId,
        } as never,
      })
    },
    organizationUserList: async () => resultCreate({ items: [], summary: undefined }),
    organizationUserSummary: async () => resultCreate({ roles: { admin: 0, guest: 0, member: 0, owner: 0 }, total: 0 }),
    realmUserList: async () => resultCreate({ items: [] }),
    serviceAccountList: async () => resultCreate({ items: [] }),
  }) as unknown as DirectoryAdminAdapter

const submitInput = {
  email: "new.person@acme.example",
  profile: { firstName: "New" },
  userName: "new.person",
}

const withPage = (adapter: DirectoryAdminAdapter, search: string, run: (page: UsersPage) => Promise<void>) =>
  createRoot(async (dispose) => {
    try {
      await run(
        directoryAdminUsersPageStateCreate({
          adapter,
          confirm: () => false,
          invitationOrigin: "https://auth.example",
          organizationId: () => "organization-one",
          realmAdministrator: () => true,
          realmId: () => "realm-one",
          search: () => search,
        }),
      )
    } finally {
      dispose()
    }
  })

describe("directory admin user create adds the user to the organization", () => {
  test("in organization scope, creating a user then adds it as a member of that organization", async () => {
    const calls: AdapterCalls = { directoryUserCreate: 0, membershipCreate: [] }
    await withPage(adapterStubCreate(calls), "", async (page) => {
      await page.userCreateSubmit(submitInput)
      expect(calls.directoryUserCreate).toBe(1)
      expect(calls.membershipCreate).toEqual([
        { organizationId: "organization-one", roles: ["member"], userId: "user-new" },
      ])
      expect(page.createdUser()?.id).toBe("user-new")
      expect(page.validationMessage()).toBeUndefined()
    })
  })

  test("in realm scope (scope=all), creating a user does not add an organization membership", async () => {
    const calls: AdapterCalls = { directoryUserCreate: 0, membershipCreate: [] }
    await withPage(adapterStubCreate(calls), "?scope=all", async (page) => {
      await page.userCreateSubmit(submitInput)
      expect(calls.directoryUserCreate).toBe(1)
      expect(calls.membershipCreate).toEqual([])
      expect(page.createdUser()?.id).toBe("user-new")
    })
  })

  test("a failed membership is surfaced as the dialog error and the user is reported as not a member", async () => {
    const calls: AdapterCalls = { directoryUserCreate: 0, membershipCreate: [] }
    await withPage(adapterStubCreate(calls, "The membership request is invalid."), "", async (page) => {
      await page.userCreateSubmit(submitInput)
      expect(calls.membershipCreate).toHaveLength(1)
      expect(page.formRefusal()?.message).toBe("The membership request is invalid.")
      expect(page.createdUser()).toBeUndefined()
      expect(page.notice()).toBe(messageTranslate("admin.users.createdNotMember", { userName: "new.person" }))
    })
  })
})
