import { describe, expect, test } from "bun:test"
import { productionPageReloadStateCreate } from "./productionPageReloadStateCreate.js"

// Solid 2 applies signal writes outside a reactive root on the next task, so reads of `reloading` wait for it.
const settled = () => new Promise<void>((resolve) => setTimeout(resolve, 0))
const reloadingAfterSettle = async (reload: ReturnType<typeof productionPageReloadStateCreate>) => {
  await settled()
  return reload.reloading()
}

describe("production page reload state", () => {
  test("the first load of an identity does not keep content and is not reloading", async () => {
    const reload = productionPageReloadStateCreate()

    const attempt = reload.start("projects", false)

    expect(attempt.keepContent).toBe(false)
    expect(await reloadingAfterSettle(reload)).toBe(false)
  })

  test("a refetch of the shown identity keeps content and toggles reloading true then false", async () => {
    const reload = productionPageReloadStateCreate()
    reload.start("projects", false).finish(true)

    const second = reload.start("projects", true)

    expect(second.keepContent).toBe(true)
    expect(await reloadingAfterSettle(reload)).toBe(true)
    second.finish(true)
    expect(await reloadingAfterSettle(reload)).toBe(false)
  })

  test("a different identity never keeps the previous content", async () => {
    const reload = productionPageReloadStateCreate()
    reload.start("organization:A", false).finish(true)

    const next = reload.start("organization:B", true)

    expect(next.keepContent).toBe(false)
    expect(await reloadingAfterSettle(reload)).toBe(false)
  })

  test("a failed load clears the shown identity so the next load shows loading again", async () => {
    const reload = productionPageReloadStateCreate()
    reload.start("admin:sessions", false).finish(true)
    reload.start("admin:sessions", true).finish(false)

    const retry = reload.start("admin:sessions", false)

    expect(retry.keepContent).toBe(false)
  })

  test("content on screen that is not ready (loading or error) is never kept", async () => {
    const reload = productionPageReloadStateCreate()
    reload.start("projects", false).finish(true)

    expect(reload.start("projects", false).keepContent).toBe(false)
  })

  test("a superseded load cannot clear reloading while the newer load is still in flight", async () => {
    const reload = productionPageReloadStateCreate()
    reload.start("projects", false).finish(true)
    const older = reload.start("projects", true)
    const newer = reload.start("projects", true)

    older.finish(true)
    expect(await reloadingAfterSettle(reload)).toBe(true)

    newer.finish(true)
    expect(await reloadingAfterSettle(reload)).toBe(false)
  })

  test("isCurrent() is true only for the newest started load", () => {
    const reload = productionPageReloadStateCreate()

    const older = reload.start("projects", false)
    expect(older.isCurrent()).toBe(true)

    const newer = reload.start("organization:B", false)
    expect(older.isCurrent()).toBe(false)
    expect(newer.isCurrent()).toBe(true)
  })

  test("show() adopts content restored from a cache so its first refresh keeps it", async () => {
    const reload = productionPageReloadStateCreate()
    reload.show("roles:org-1")

    const refresh = reload.start("roles:org-1", true)

    expect(refresh.keepContent).toBe(true)
    expect(await reloadingAfterSettle(reload)).toBe(true)
  })
})
