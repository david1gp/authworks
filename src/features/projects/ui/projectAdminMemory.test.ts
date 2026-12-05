import { beforeEach, describe, expect, mock, test } from "bun:test"
import type { Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { productionPageMemory } from "../../../ui/production/productionPageMemory.js"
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

const userA = { realmId: "realm-one", subjectId: "user-a" }

const projectListState = (listProjects: () => Promise<Result<ProjectListResponse>>) => {
  const demo = projectAdminDemoAdapterCreate(() => "success")
  return projectAdminPageStateCreate({
    adapter: { ...demo, projectList: listProjects },
    confirm: () => true,
    organizationId: () => undefined,
    projectId: () => undefined,
    screen: () => "projects",
  })
}

beforeEach(() => {
  productionPageMemory.clear()
  productionPageMemory.scopeSet(userA)
})

describe("project list page memory", () => {
  test("a first visit shows the loading state, with nothing stored yet", () => {
    const state = projectListState(() => new Promise<Result<ProjectListResponse>>(() => undefined))

    expect(state.status()).toBe("loading")
    expect(state.reloading()).toBe(false)
  })

  test("a revisit renders the stored list at once, reloading, then swaps in fresh data", async () => {
    const demo = projectAdminDemoAdapterCreate(() => "success")
    const first = projectListState((): Promise<Result<ProjectListResponse>> => demo.projectList({}))
    await flush()
    const stored = first.projects()
    expect(stored.length).toBeGreaterThan(1)

    let resolveFresh!: (value: Result<ProjectListResponse>) => void
    const revisit = projectListState(
      () =>
        new Promise<Result<ProjectListResponse>>((resolve) => {
          resolveFresh = resolve
        }),
    )

    expect(revisit.status()).toBe("ready")
    expect(revisit.projects().map((project) => project.id)).toEqual(stored.map((project) => project.id))
    await flush()
    expect(revisit.reloading()).toBe(true)

    resolveFresh(resultCreate({ items: stored.slice(0, 1) }))
    await flush()

    expect(revisit.status()).toBe("ready")
    expect(revisit.projects().length).toBe(1)
    expect(revisit.reloading()).toBe(false)
  })

  test("a different subject finds no stored list and shows the loading state", async () => {
    const demo = projectAdminDemoAdapterCreate(() => "success")
    projectListState((): Promise<Result<ProjectListResponse>> => demo.projectList({}))
    await flush()

    productionPageMemory.scopeSet({ realmId: "realm-one", subjectId: "user-b" })
    const otherUser = projectListState(() => new Promise<Result<ProjectListResponse>>(() => undefined))

    expect(otherUser.status()).toBe("loading")
    expect(otherUser.projects()).toEqual([])
  })
})
