import { afterEach, expect, test } from "bun:test"
import { createRoot, flush } from "solid-js"
import { accountSecurityProductionStateCreate } from "../../src/features/account/ui/accountSecurityProductionStateCreate.js"

const originalFetch = globalThis.fetch
const originalWindow = globalThis.window
const cleanups: (() => void)[] = []

afterEach(async () => {
  await new Promise<void>((resolve) => setTimeout(resolve, 0))
  for (const cleanup of cleanups.splice(0)) cleanup()
  globalThis.fetch = originalFetch
  Object.defineProperty(globalThis, "window", { configurable: true, value: originalWindow })
})

test("reloading a ready security screen refreshes the data without leaving the ready state, an error retry shows loading", async () => {
  const browserWindow = {
    addEventListener: () => undefined,
    location: { origin: "https://auth.example.test" },
    removeEventListener: () => undefined,
  } as unknown as Window
  Object.defineProperty(globalThis, "window", { configurable: true, value: browserWindow })
  let methodsRequests = 0
  let failNext = false
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input)
    if (!url.endsWith("/me/authentication-methods")) throw new Error(`Unexpected account security request: ${url}`)
    methodsRequests += 1
    if (failNext)
      return Response.json({ error: { code: "platform.internal", message: "Failed.", status: 500 } }, { status: 500 })
    return Response.json({
      emailOtp: { available: true },
      passkeys: { credentials: [] },
      password: { available: methodsRequests > 1 },
      recoveryCodes: { available: false, generatedAt: null, remaining: 0 },
      totp: { enrolled: false, enrollments: [] },
    })
  }) as typeof fetch

  let dispose: (() => void) | undefined
  const state = createRoot((rootDispose) => {
    dispose = rootDispose
    return accountSecurityProductionStateCreate({
      apiBaseUrl: "https://api.example.test",
      realmId: () => "realm-one",
      screen: () => "factors",
    })
  })
  if (dispose === undefined) throw new Error("Account security state root did not provide a disposer.")
  cleanups.push(dispose)
  await waitFor(() => state.status() === "ready")
  expect(state.methods().password.available).toBe(false)

  state.reload()
  flush()
  expect(state.status()).toBe("ready")
  await waitFor(() => methodsRequests === 2)
  await waitFor(() => state.methods().password.available)
  expect(state.status()).toBe("ready")

  failNext = true
  state.reload()
  await waitFor(() => state.status() === "error")
  failNext = false
  state.reload()
  flush()
  expect(state.status()).toBe("loading")
  await waitFor(() => state.status() === "ready")
})

async function waitFor(predicate: () => boolean) {
  for (let attempt = 0; attempt < 20 && !predicate(); attempt += 1)
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0)
    })
  expect(predicate()).toBe(true)
}
