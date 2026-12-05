import { describe, expect, test } from "bun:test"
import { productionPageMemoryStoreCreate } from "./productionPageMemoryStoreCreate.js"

const scopeA = { realmId: "realm-one", subjectId: "user-a" }
const scopeB = { realmId: "realm-one", subjectId: "user-b" }

describe("production page memory store", () => {
  test("returns the value stored for the same identity and query within one scope", () => {
    const store = productionPageMemoryStoreCreate({ maxEntries: 5 })
    store.scopeSet(scopeA)

    store.set("projects", '{"search":"a"}', { items: [1] })

    expect(store.get("projects", '{"search":"a"}')).toEqual({ items: [1] })
    expect(store.get("projects", '{"search":"b"}')).toBeUndefined()
    expect(store.get("organizations", '{"search":"a"}')).toBeUndefined()
  })

  test("stores nothing without a scope, so signed-out and demo pages never keep content", () => {
    const store = productionPageMemoryStoreCreate({ maxEntries: 5 })

    store.set("projects", "", { items: [1] })

    expect(store.size()).toBe(0)
    store.scopeSet(scopeA)
    expect(store.get("projects", "")).toBeUndefined()
  })

  test("never returns another user's snapshot for the same realm, identity, and query", () => {
    const store = productionPageMemoryStoreCreate({ maxEntries: 5 })
    store.scopeSet(scopeA)
    store.set("projects", "", { items: ["secret-of-a"] })

    store.scopeSet(scopeB)

    expect(store.get("projects", "")).toBeUndefined()
    expect(store.size()).toBe(0)
  })

  test("a realm change drops every snapshot", () => {
    const store = productionPageMemoryStoreCreate({ maxEntries: 5 })
    store.scopeSet(scopeA)
    store.set("projects", "", { items: [1] })

    store.scopeSet({ realmId: "realm-two", subjectId: "user-a" })

    expect(store.size()).toBe(0)
  })

  test("re-setting the same scope keeps the snapshots", () => {
    const store = productionPageMemoryStoreCreate({ maxEntries: 5 })
    store.scopeSet(scopeA)
    store.set("projects", "", { items: [1] })

    store.scopeSet({ ...scopeA })

    expect(store.get("projects", "")).toEqual({ items: [1] })
  })

  test("clear() drops every snapshot, for sign-out", () => {
    const store = productionPageMemoryStoreCreate({ maxEntries: 5 })
    store.scopeSet(scopeA)
    store.set("projects", "", { items: [1] })

    store.clear()

    expect(store.get("projects", "")).toBeUndefined()
  })

  test("is bounded: the least recently used snapshot is evicted first", () => {
    const store = productionPageMemoryStoreCreate({ maxEntries: 2 })
    store.scopeSet(scopeA)
    store.set("one", "", 1)
    store.set("two", "", 2)
    expect(store.get("one", "")).toBe(1)

    store.set("three", "", 3)

    expect(store.size()).toBe(2)
    expect(store.get("two", "")).toBeUndefined()
    expect(store.get("one", "")).toBe(1)
    expect(store.get("three", "")).toBe(3)
  })
})
