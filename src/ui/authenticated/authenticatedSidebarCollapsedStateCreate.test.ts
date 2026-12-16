import { afterEach, describe, expect, test } from "bun:test"
import { flush } from "solid-js"
import { authenticatedSidebarCollapsedParse } from "./authenticatedSidebarCollapsedParse.js"
import { authenticatedSidebarCollapsedStateCreate } from "./authenticatedSidebarCollapsedStateCreate.js"
import { authenticatedSidebarCollapsedStorageKey } from "./authenticatedSidebarCollapsedStorageKey.js"

const storageData = new Map<string, string>()
const storage = {
  getItem: (key: string) => storageData.get(key) ?? null,
  setItem: (key: string, value: string) => void storageData.set(key, value),
}
const globalWindow = globalThis as unknown as { window?: unknown }
const previousWindow = globalWindow.window

afterEach(() => {
  storageData.clear()
  globalWindow.window = previousWindow
})

describe("sidebar collapsed preference", () => {
  test("uses the documented localStorage key", () => {
    expect(authenticatedSidebarCollapsedStorageKey).toBe("authworks:sidebar-collapsed")
  })

  test("only the stored value 1 means collapsed", () => {
    expect(authenticatedSidebarCollapsedParse("1")).toBe(true)
    expect(authenticatedSidebarCollapsedParse("0")).toBe(false)
    expect(authenticatedSidebarCollapsedParse("true")).toBe(false)
    expect(authenticatedSidebarCollapsedParse(null)).toBe(false)
    expect(authenticatedSidebarCollapsedParse(undefined)).toBe(false)
  })

  test("toggling persists the rail state", () => {
    globalWindow.window = { localStorage: storage }
    const state = authenticatedSidebarCollapsedStateCreate()
    expect(state.collapsed()).toBe(false)
    state.toggle()
    flush()
    expect(state.collapsed()).toBe(true)
    expect(storageData.get(authenticatedSidebarCollapsedStorageKey)).toBe("1")
    state.toggle()
    flush()
    expect(state.collapsed()).toBe(false)
    expect(storageData.get(authenticatedSidebarCollapsedStorageKey)).toBe("0")
  })

  test("restores a persisted collapsed rail", () => {
    storageData.set(authenticatedSidebarCollapsedStorageKey, "1")
    globalWindow.window = { localStorage: storage }
    expect(authenticatedSidebarCollapsedStateCreate().collapsed()).toBe(true)
  })

  test("survives unavailable storage", () => {
    globalWindow.window = {
      localStorage: {
        getItem: () => {
          throw new Error("blocked")
        },
        setItem: () => {
          throw new Error("blocked")
        },
      },
    }
    const state = authenticatedSidebarCollapsedStateCreate()
    expect(state.collapsed()).toBe(false)
    state.set(true)
    flush()
    expect(state.collapsed()).toBe(true)
  })
})
