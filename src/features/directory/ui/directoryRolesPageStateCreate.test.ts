import { describe, expect, test } from "bun:test"
import { flush as flushSync } from "solid-js"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import type { ProjectListItem } from "../../projects/public/projectListItemSchema.js"
import type { ProjectRole } from "../../projects/public/projectRoleSchema.js"
import type { DirectoryRolesAdapter } from "./directoryRolesAdapter.js"

const [{ createRoot }, { directoryRolesPageStateCreate }] = await Promise.all([
  import("solid-js"),
  import("./directoryRolesPageStateCreate.js"),
])

const organizationId = "01900000-0000-7000-8000-000000000011"
const projectOneId = "01900000-0000-7000-8000-000000000031"
const projectTwoId = "01900000-0000-7000-8000-000000000032"

const roleFixture = (projectId: string, key: string): ProjectRole => ({
  createdAt: 1_755_782_400_000,
  displayName: key,
  id: `${projectId}-${key}`,
  key,
  projectId,
  realmId: "realm-one",
  updatedAt: 1_755_782_400_000,
})

/** A project as the list request returns it with `include=roles`; `roles` is absent when the actor may not read them. */
const projectFixture = (id: string, roles?: ProjectRole[]): ProjectListItem => ({
  authorizationRequired: false,
  createdAt: 1_755_782_400_000,
  id,
  name: `Project ${id.slice(-2)}`,
  organizationId,
  projectAccessRequired: false,
  realmId: "realm-one",
  roleCount: roles?.length ?? 0,
  status: "active",
  updatedAt: 1_755_782_400_000,
  ...(roles === undefined ? {} : { roles }),
})

const summaryFixture = {
  roles: { admin: 0, guest: 0, member: 1, owner: 0 },
  total: 1,
}

type AdapterCalls = { projectList: number }

function adapterCreate(calls: AdapterCalls, overrides: Partial<DirectoryRolesAdapter> = {}): DirectoryRolesAdapter {
  return {
    organizationRoleList: async () => resultCreate([]),
    projectList: async () => {
      calls.projectList += 1
      return resultCreate([
        projectFixture(projectOneId, [roleFixture(projectOneId, "editor")]),
        projectFixture(projectTwoId, [roleFixture(projectTwoId, "viewer"), roleFixture(projectTwoId, "owner")]),
      ])
    },
    projectRoleCreate: async () => resultCreate(roleFixture(projectOneId, "new")),
    projectRoleDelete: async () => resultCreate({ deleted: true as const }),
    projectRoleUpdate: async () => resultCreate(roleFixture(projectOneId, "updated")),
    userSummary: async () => resultCreate(summaryFixture),
    ...overrides,
  }
}

const createState = (adapter: DirectoryRolesAdapter, cacheKey: string) =>
  createRoot((dispose) => ({
    dispose,
    state: directoryRolesPageStateCreate({
      adapter,
      cacheKey: () => cacheKey,
      canManage: () => true,
      confirm: () => true,
      organizationId: () => organizationId,
    }),
  }))

const flushLoad = async () => {
  for (let index = 0; index < 4; index += 1) {
    await Promise.resolve()
    flushSync()
  }
}

describe("directory roles page state", () => {
  test("loads every project with its roles in one project request", async () => {
    const calls: AdapterCalls = { projectList: 0 }
    const { state, dispose } = createState(adapterCreate(calls), "roles-one-request")
    await flushLoad()

    expect(calls.projectList).toBe(1)
    expect(state.status()).toBe("ready")
    expect(state.entry(projectOneId)?.roles.map((role) => role.key)).toEqual(["editor"])
    expect(state.entry(projectTwoId)?.roles.map((role) => role.key)).toEqual(["viewer", "owner"])
    expect(state.entries().map((entry) => entry.owned)).toEqual([true, true])
    expect(state.entry(projectOneId)?.project).not.toHaveProperty("roles")
    dispose()
  })

  test("an organization without projects is empty", async () => {
    const calls: AdapterCalls = { projectList: 0 }
    const adapter = adapterCreate(calls, { projectList: async () => resultCreate([]) })
    const { state, dispose } = createState(adapter, "roles-no-projects")
    await flushLoad()

    expect(state.status()).toBe("empty")
    dispose()
  })

  test("a project whose roles the actor may not read fails the page with permission-denied", async () => {
    const calls: AdapterCalls = { projectList: 0 }
    const adapter = adapterCreate(calls, {
      projectList: async () => resultCreate([projectFixture(projectOneId), projectFixture(projectTwoId, [])]),
    })
    const { state, dispose } = createState(adapter, "roles-denied")
    await flushLoad()

    expect(state.status()).toBe("permission-denied")
    expect(state.error()).toBe("You do not have permission to view this administration data.")
    dispose()
  })

  test("a failed project request fails the page with its error", async () => {
    const calls: AdapterCalls = { projectList: 0 }
    const failed = {
      code: "projects.read-failed",
      errorMessage: "The projects could not be read.",
      success: false as const,
      op: "projectList",
    }
    const { state, dispose } = createState(adapterCreate(calls, { projectList: async () => failed }), "roles-failed")
    await flushLoad()

    expect(state.status()).toBe("error")
    expect(state.error()).toBe("The projects could not be read.")
    dispose()
  })
})

describe("directory roles refused actions", () => {
  test("a refused role create is reported in the dialog with code and request id; the page stays ready", async () => {
    const calls: AdapterCalls = { projectList: 0 }
    const refused = resultErrorCodedCreate("projectRoleCreate", "The role key is taken.", "projects.conflict", {
      requestId: "req-role-0001",
    })
    const { state, dispose } = createState(
      adapterCreate(calls, { projectRoleCreate: async () => refused }),
      "roles-refused-create",
    )
    await flushLoad()

    const created = await state.roleCreate(projectOneId, { key: "editor", displayName: "Editor" })

    flushSync()
    expect(created).toBe(false)
    expect(state.status()).toBe("ready")
    expect(state.formRefusal()?.message).toBe("The role key is taken.")
    expect(state.formRefusal()?.requestId).toBe("req-role-0001")
    expect(state.entry(projectOneId)?.roles.map((role) => role.key)).toEqual(["editor"])
    dispose()
  })

  test("a refused role delete is an inline refusal; the role stays listed", async () => {
    const calls: AdapterCalls = { projectList: 0 }
    const refused = Object.assign(
      resultErrorCodedCreate("projectRoleDelete", "The role is in use.", "projects.conflict", {
        requestId: "req-role-0002",
      }),
      { statusCode: 409 },
    )
    const { state, dispose } = createState(
      adapterCreate(calls, { projectRoleDelete: async () => refused }),
      "roles-refused-delete",
    )
    await flushLoad()

    await state.roleDelete(projectOneId, "01900000-0000-7000-8000-000000000041")

    flushSync()
    expect(state.status()).toBe("ready")
    expect(state.actionRefusal()).toEqual({
      code: "projects.conflict",
      message: "The role is in use.",
      requestId: "req-role-0002",
      status: 409,
    })
    dispose()
  })

  test("a lost session during a role save takes the page to its expired state", async () => {
    const calls: AdapterCalls = { projectList: 0 }
    const lost = Object.assign(
      resultErrorCodedCreate("projectRoleUpdate", "Your session has expired.", "sessions.unauthorized"),
      { statusCode: 401 },
    )
    const { state, dispose } = createState(
      adapterCreate(calls, { projectRoleUpdate: async () => lost }),
      "roles-expired",
    )
    await flushLoad()

    await state.roleUpdate(projectOneId, "role-1", { displayName: "Editor" })

    flushSync()
    expect(state.status()).toBe("expired")
    dispose()
  })
})
