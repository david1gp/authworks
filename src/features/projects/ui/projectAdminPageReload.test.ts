import { describe, expect, mock, test } from "bun:test"
import type { Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import type { ProjectListResponse } from "../public/projectListResponseSchema.js"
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

const flush = async () => {
  for (let index = 0; index < 5; index += 1) await Promise.resolve()
}

describe("project list reloads keep last-good content", () => {
  test("the first load shows the loading state and no reloading indicator", () => {
    const demo = projectAdminDemoAdapterCreate(() => "success")
    const state = projectAdminPageStateCreate({
      adapter: { ...demo, projectList: () => new Promise<Result<ProjectListResponse>>(() => undefined) },
      confirm: () => true,
      organizationId: () => undefined,
      projectId: () => undefined,
      screen: () => "projects",
    })

    expect(state.status()).toBe("loading")
    expect(state.reloading()).toBe(false)
  })

  test("a refetch keeps the previous items visible, reports reloading, then clears it", async () => {
    const demo = projectAdminDemoAdapterCreate(() => "success")
    const first = await demo.projectList({})
    if (!first.success) throw new Error("fixture project list must succeed")
    let resolveSecond!: (value: Result<ProjectListResponse>) => void
    let calls = 0
    const state = projectAdminPageStateCreate({
      adapter: {
        ...demo,
        projectList: (query) => {
          calls += 1
          if (calls === 1) return demo.projectList(query)
          return new Promise<Result<ProjectListResponse>>((resolve) => {
            resolveSecond = resolve
          })
        },
      },
      confirm: () => true,
      organizationId: () => undefined,
      projectId: () => undefined,
      screen: () => "projects",
    })
    await flush()
    expect(state.status()).toBe("ready")
    const shown = state.projects()
    expect(shown.length).toBeGreaterThan(0)

    state.reload()

    expect(state.status()).toBe("ready")
    expect(state.reloading()).toBe(true)
    expect(state.projects()).toBe(shown)

    resolveSecond(resultCreate({ items: shown.slice(0, 1) }))
    await flush()

    expect(state.status()).toBe("ready")
    expect(state.reloading()).toBe(false)
    expect(state.projects().length).toBe(1)
  })

  test("a slow earlier project load cannot overwrite the newer project shown after it", async () => {
    const demo = projectAdminDemoAdapterCreate(() => "success")
    const listed = await demo.projectList({})
    if (!listed.success) throw new Error("fixture project list must succeed")
    const [slow, fast] = listed.data.items
    if (slow === undefined || fast === undefined) throw new Error("fixture needs two projects")
    let currentProjectId = slow.id
    let resolveSlow!: (value: Awaited<ReturnType<typeof demo.projectGet>>) => void
    const state = projectAdminPageStateCreate({
      adapter: {
        ...demo,
        projectGet: (projectId) => {
          if (projectId !== slow.id) return demo.projectGet(projectId)
          return new Promise<Awaited<ReturnType<typeof demo.projectGet>>>((resolve) => {
            resolveSlow = resolve
          })
        },
      },
      confirm: () => true,
      organizationId: () => undefined,
      projectId: () => currentProjectId,
      screen: () => "project-detail",
    })

    currentProjectId = fast.id
    state.reload()
    await flush()
    expect(state.project()?.id).toBe(fast.id)
    expect(state.status()).toBe("ready")

    resolveSlow(resultCreate(slow))
    await flush()

    expect(state.project()?.id).toBe(fast.id)
    expect(state.status()).toBe("ready")
    expect(state.reloading()).toBe(false)
  })
})
