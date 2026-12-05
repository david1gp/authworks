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

const projectFixture = (id: string): ProjectListItem => ({
  authorizationRequired: false,
  createdAt: 1_755_782_400_000,
  id,
  name: `Project ${id.slice(-2)}`,
  organizationId,
  projectAccessRequired: false,
  realmId: "realm-one",
  status: "active",
  updatedAt: 1_755_782_400_000,
})

const roleFixture = (projectId: string, key: string): ProjectRole => ({
  createdAt: 1_755_782_400_000,
  displayName: key,
  id: `${projectId}-${key}`,
  key,
  projectId,
  realmId: "realm-one",
  updatedAt: 1_755_782_400_000,
})

const summaryFixture = {
  roles: { admin: 0, guest: 0, member: 1, owner: 0 },
  total: 1,
}

type AdapterCalls = { projectRoleListMany: string[][] }

function adapterCreate(calls: AdapterCalls, overrides: Partial<DirectoryRolesAdapter> = {}): DirectoryRolesAdapter {
  return {
    organizationRoleList: async () => resultCreate([]),
    projectList: async () => resultCreate([projectFixture(projectOneId), projectFixture(projectTwoId)]),
    projectRoleCreate: async () => resultCreate(roleFixture(projectOneId, "new")),
    projectRoleDelete: async () => resultCreate({ deleted: true as const }),
    projectRoleListMany: async (projectIds) => {
      calls.projectRoleListMany.push([...projectIds])
      return resultCreate([
        { items: [roleFixture(projectOneId, "editor")], projectId: projectOneId },
        { items: [roleFixture(projectTwoId, "viewer"), roleFixture(projectTwoId, "owner")], projectId: projectTwoId },
      ])
    },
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
  test("loads the roles of every project with one bulk request", async () => {
    const calls: AdapterCalls = { projectRoleListMany: [] }
    const { state, dispose } = createState(adapterCreate(calls), "roles-one-request")
    await flushLoad()

    expect(calls.projectRoleListMany).toEqual([[projectOneId, projectTwoId]])
    expect(state.status()).toBe("ready")
    expect(state.entry(projectOneId)?.roles.map((role) => role.key)).toEqual(["editor"])
    expect(state.entry(projectTwoId)?.roles.map((role) => role.key)).toEqual(["viewer", "owner"])
    expect(state.entries().map((entry) => entry.owned)).toEqual([true, true])
    dispose()
  })

  test("does not request project roles when the organization has no projects", async () => {
    const calls: AdapterCalls = { projectRoleListMany: [] }
    const adapter = adapterCreate(calls, {
      projectList: async () => resultCreate([]),
    })
    const { state, dispose } = createState(adapter, "roles-no-projects")
    await flushLoad()

    expect(calls.projectRoleListMany).toEqual([])
    expect(state.status()).toBe("empty")
    dispose()
  })

  test("a denied bulk role read fails the page with permission-denied", async () => {
    const calls: AdapterCalls = { projectRoleListMany: [] }
    const denied = resultErrorCodedCreate(
      "projectRoleListMany",
      "The actor is not authorized for this project.",
      "projects.forbidden",
    )
    denied.statusCode = 403
    const { state, dispose } = createState(
      adapterCreate(calls, { projectRoleListMany: async () => denied }),
      "roles-denied",
    )
    await flushLoad()

    expect(state.status()).toBe("permission-denied")
    expect(state.error()).toBe("The actor is not authorized for this project.")
    dispose()
  })
})
