import { describe, expect, test } from "bun:test"
import { recoverableChunkImport } from "./recoverableChunkImport.js"

function memoryStorage() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    removeItem: (key: string) => {
      values.delete(key)
    },
    setItem: (key: string, value: string) => {
      values.set(key, value)
    },
    size: () => values.size,
  }
}

const staleChunkError = () => new TypeError("Failed to fetch dynamically imported module: /assets/Admin-abc.js")

describe("recoverableChunkImport", () => {
  test("a chunk that fails to load triggers one reload for the current path and never settles", async () => {
    const storage = memoryStorage()
    let reloads = 0
    const pending = recoverableChunkImport({
      load: () => Promise.reject(staleChunkError()),
      pathname: () => "/admin/users",
      reload: () => {
        reloads++
      },
      storage,
    })
    let settled = false
    void pending.then(
      () => {
        settled = true
      },
      () => {
        settled = true
      },
    )
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(reloads).toBe(1)
    expect(settled).toBe(false)
  })

  test("a chunk that still fails after the reload rejects instead of reloading again", async () => {
    const storage = memoryStorage()
    let reloads = 0
    const options = {
      load: () => Promise.reject(staleChunkError()),
      pathname: () => "/admin/users",
      reload: () => {
        reloads++
      },
      storage,
    }
    void recoverableChunkImport(options)
    await expect(recoverableChunkImport(options)).rejects.toThrow("dynamically imported module")
    expect(reloads).toBe(1)
  })

  test("the reload guard is per path, so another route can still recover once", async () => {
    const storage = memoryStorage()
    let reloads = 0
    const reload = () => {
      reloads++
    }
    void recoverableChunkImport({
      load: () => Promise.reject(staleChunkError()),
      pathname: () => "/a",
      reload,
      storage,
    })
    void recoverableChunkImport({
      load: () => Promise.reject(staleChunkError()),
      pathname: () => "/b",
      reload,
      storage,
    })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(reloads).toBe(2)
  })

  test("a successful import clears the guard, so a later stale chunk on the same path reloads again", async () => {
    const storage = memoryStorage()
    let reloads = 0
    const reload = () => {
      reloads++
    }
    void recoverableChunkImport({
      load: () => Promise.reject(staleChunkError()),
      pathname: () => "/x",
      reload,
      storage,
    })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(storage.size()).toBe(1)
    expect(
      await recoverableChunkImport({ load: () => Promise.resolve({ ok: true }), pathname: () => "/x", storage }),
    ).toEqual({
      ok: true,
    })
    expect(storage.size()).toBe(0)
    void recoverableChunkImport({
      load: () => Promise.reject(staleChunkError()),
      pathname: () => "/x",
      reload,
      storage,
    })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(reloads).toBe(2)
  })

  test("unrelated import errors propagate without a reload", async () => {
    let reloads = 0
    await expect(
      recoverableChunkImport({
        load: () => Promise.reject(new Error("module body threw")),
        pathname: () => "/x",
        reload: () => {
          reloads++
        },
        storage: memoryStorage(),
      }),
    ).rejects.toThrow("module body threw")
    expect(reloads).toBe(0)
  })
})
