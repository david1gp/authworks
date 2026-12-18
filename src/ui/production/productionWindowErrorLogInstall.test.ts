import { afterEach, expect, test } from "bun:test"
import { productionWindowErrorLogInstall } from "./productionWindowErrorLogInstall.js"

const originalConsoleError = console.error

afterEach(() => {
  console.error = originalConsoleError
})

function fakeWindow(pathname: string) {
  const listeners = new Map<string, (event: unknown) => void>()
  const target = {
    addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener),
    location: { pathname },
  }
  return { listeners, target: target as unknown as Window }
}

test("window error and unhandled rejection handlers log structured entries with a redacted path", () => {
  const logged: unknown[] = []
  console.error = (entry: unknown) => {
    logged.push(entry)
  }
  const { listeners, target } = fakeWindow("/realms/realm-one/users/user-1")
  productionWindowErrorLogInstall(target)

  listeners.get("error")?.({ error: new TypeError("boom"), message: "boom" })
  listeners.get("unhandledrejection")?.({ reason: "plain reason" })

  expect(logged[0]).toMatchObject({ event: "ui.error", kind: "window.error", message: "boom", name: "TypeError" })
  expect(logged[1]).toMatchObject({ event: "ui.error", kind: "window.unhandledrejection", message: "plain reason" })
  expect(JSON.stringify(logged)).not.toContain("realm-one")
  expect(JSON.stringify(logged)).not.toContain("user-1")
})
