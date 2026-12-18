import { describe, expect, mock, test } from "bun:test"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { resultErrorCreate } from "../../../platform/errors/resultErrorCreate.js"
import { demoAdminProjectGrants } from "../../demo/demoAdminProjectGrants.js"
import { demoAdminProjectRoles } from "../../demo/demoAdminProjectRoles.js"
import type { ProjectAdminAdapter } from "./projectAdminAdapter.js"
import { projectAdminDemoAdapterCreate } from "./projectAdminDemoAdapterCreate.js"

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

const { projectAdminPageStateCreate } = await import("./projectAdminPageStateCreate.js")

const projectId = "01900000-0000-7000-8000-000000000031"

const flushLoad = async () => {
  await Promise.resolve()
  await Promise.resolve()
}

const stateCreate = (failure: ReturnType<typeof resultErrorCreate>) =>
  projectAdminPageStateCreate({
    adapter: {
      ...projectAdminDemoAdapterCreate(() => "success"),
      projectGet: async () => failure,
    },
    confirm: () => true,
    organizationId: () => "01900000-0000-7000-8000-000000000011",
    projectId: () => projectId,
    screen: () => "project-detail",
  })

describe("project administration error classification", () => {
  test("classifies an explicit tenant mismatch as cross-tenant", async () => {
    const failure = resultErrorCodedCreate(
      "projectGet",
      "The project is not available in this tenant context.",
      "projects.tenant-mismatch",
    )
    failure.statusCode = 404

    const state = stateCreate(failure)
    await flushLoad()

    expect(state.status()).toBe("cross-tenant")
  })

  test("keeps a projects.not-found 404 as a normal error", async () => {
    const failure = resultErrorCodedCreate("projectGet", "The project was not found.", "projects.not-found")
    failure.statusCode = 404

    const state = stateCreate(failure)
    await flushLoad()

    expect(state.status()).toBe("error")
  })

  test("keeps an uncoded generic 404 as a normal error", async () => {
    const failure = resultErrorCreate("projectGet", "The project could not be loaded.")
    failure.statusCode = 404

    const state = stateCreate(failure)
    await flushLoad()

    expect(state.status()).toBe("error")
  })
})

const refusalCreate = (op: string, message: string, code: string, statusCode: number) => {
  const failure = resultErrorCodedCreate(op, message, code, { requestId: "req-project-refusal" })
  failure.statusCode = statusCode
  return failure
}

const loadedStateCreate = (overrides: Partial<Record<keyof ProjectAdminAdapter, unknown>>) =>
  projectAdminPageStateCreate({
    adapter: { ...projectAdminDemoAdapterCreate(() => "success"), ...overrides } as ProjectAdminAdapter,
    confirm: () => true,
    organizationId: () => "01900000-0000-7000-8000-000000000011",
    projectId: () => projectId,
    screen: () => "project-detail",
  })

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe("project administration refused actions", () => {
  test("a refused inline action keeps the page ready and shows the refusal inline with code and request id", async () => {
    const state = loadedStateCreate({
      projectLifecycleSet: async () =>
        refusalCreate("projectLifecycleSet", "The project cannot be deactivated.", "projects.conflict", 409),
    })
    await settle()
    expect(state.status()).toBe("ready")

    await state.projectLifecycleSet(projectId, "inactive")

    expect(state.status()).toBe("ready")
    expect(state.actionErrorGet()).toEqual({
      code: "projects.conflict",
      message: "The project cannot be deactivated.",
      requestId: "req-project-refusal",
      status: 409,
    })
    expect(state.dialogErrorGet()).toBeUndefined()
  })

  test("a refused dialog submit keeps the page ready and reports the refusal in the dialog", async () => {
    const state = loadedStateCreate({
      roleCreate: async () =>
        refusalCreate("roleCreate", "The role key is already used.", "projects.roles.duplicate", 409),
    })
    await settle()

    const created = await state.roleCreate(projectId, "editor", "Editor")

    expect(created).toBe(false)
    expect(state.status()).toBe("ready")
    expect(state.dialogErrorGet()).toEqual({
      code: "projects.roles.duplicate",
      message: "The role key is already used.",
      requestId: "req-project-refusal",
      status: 409,
    })
    expect(state.actionErrorGet()).toBeUndefined()
  })

  test("a session the server reports as expired ends the page, for an action or a dialog", async () => {
    const expired = refusalCreate("projectLifecycleSet", "Your session has ended.", "sessions.unauthorized", 401)
    const state = loadedStateCreate({
      projectLifecycleSet: async () => expired,
      roleCreate: async () => expired,
    })
    await settle()

    await state.projectLifecycleSet(projectId, "inactive")
    expect(state.status()).toBe("expired")

    const second = loadedStateCreate({ roleCreate: async () => expired })
    await settle()
    await second.roleCreate(projectId, "editor", "Editor")
    expect(second.status()).toBe("expired")
  })
})

describe("project administration detail page after removing its last role or grant", () => {
  test("removing the last role keeps the project detail ready and its header in place", async () => {
    const onlyRole = demoAdminProjectRoles.find((item) => item.projectId === projectId)
    if (onlyRole === undefined) throw new Error("demo project has no role")
    const state = loadedStateCreate({
      grantList: async () => resultCreate({ items: [] }),
      roleList: async () => resultCreate({ items: [onlyRole] }),
    })
    await settle()
    expect(state.status()).toBe("ready")

    await state.roleDelete(projectId, onlyRole.id)

    expect(state.status()).toBe("ready")
    expect(state.roles()).toEqual([])
    expect(state.project()?.id).toBe(projectId)
  })

  test("revoking the last grant keeps the project detail ready and its header in place", async () => {
    const onlyGrant = demoAdminProjectGrants.find((item) => item.projectId === projectId)
    if (onlyGrant === undefined) throw new Error("demo project has no grant")
    const state = loadedStateCreate({
      grantList: async () => resultCreate({ items: [onlyGrant] }),
      roleList: async () => resultCreate({ items: [] }),
    })
    await settle()
    expect(state.status()).toBe("ready")

    await state.grantDelete(projectId, onlyGrant.id)

    expect(state.status()).toBe("ready")
    expect(state.grants()).toEqual([])
    expect(state.project()?.id).toBe(projectId)
  })
})
