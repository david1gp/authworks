import { expect, test } from "bun:test"
import * as v from "valibot"
import { sessionBrowserRequest } from "./sessionBrowserRequest.js"

const okSchema = v.object({ ok: v.literal(true) })
const baseUrl = "https://example.test"
const csrfMismatch = () =>
  Response.json({ error: { code: "platform.forbidden", message: "The CSRF token is invalid." } }, { status: 403 })

type FakeSession = {
  readonly fetch: (input: string | URL | Request, init?: RequestInit) => Promise<Response>
  readonly csrfCalls: () => number
  readonly unsafeCalls: () => number
  readonly seenHeaders: Headers[]
  rotate(): void
  failCsrfWith(status: number | undefined): void
}

// Simulates the server: GET /sessions/csrf mints a token paired with the browser's csrf cookie, unsafe methods must
// send the current token, and mismatches get the middleware's 403 `forbidden` response.
function fakeSession(): FakeSession {
  let current = "token-0"
  let minted = 0
  let csrfStatus: number | undefined
  let csrfCalls = 0
  let unsafeCalls = 0
  const seenHeaders: Headers[] = []
  const fetchFake = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = String(input)
    const method = (init?.method ?? "GET").toUpperCase()
    const headers = new Headers(init?.headers)
    seenHeaders.push(headers)
    if (url.endsWith("/sessions/csrf")) {
      csrfCalls++
      if (csrfStatus !== undefined)
        return Response.json({ error: { code: "platform.internal", message: "boom" } }, { status: csrfStatus })
      minted++
      current = `token-${minted}`
      return Response.json({ csrfToken: current })
    }
    if (method !== "GET") {
      unsafeCalls++
      if (headers.get("x-csrf-token") !== current) return csrfMismatch()
    }
    return Response.json({ ok: true })
  }
  return {
    fetch: fetchFake,
    csrfCalls: () => csrfCalls,
    unsafeCalls: () => unsafeCalls,
    seenHeaders,
    rotate: () => {
      minted++
      current = `token-${minted}`
    },
    failCsrfWith: (status) => {
      csrfStatus = status
    },
  }
}

function mutation(session: FakeSession, realmId: string, path = "/things") {
  return sessionBrowserRequest({
    baseUrl,
    fetch: session.fetch,
    init: { method: "POST", body: "{}" },
    op: "test.mutation",
    path: `/realms/${realmId}${path}`,
    realmId,
    schema: okSchema,
  })
}

test("CSRF token is fetched once for sequential mutations in the same realm", async () => {
  const session = fakeSession()
  for (let index = 0; index < 4; index++) {
    const result = await mutation(session, "realm-cache-sequential")
    expect(result.success).toBe(true)
  }
  expect(session.csrfCalls()).toBe(1)
  expect(session.unsafeCalls()).toBe(4)
})

test("concurrent mutations share one in-flight CSRF token fetch", async () => {
  const session = fakeSession()
  const results = await Promise.all([
    mutation(session, "realm-cache-concurrent"),
    mutation(session, "realm-cache-concurrent"),
    mutation(session, "realm-cache-concurrent"),
  ])
  expect(results.every((result) => result.success)).toBe(true)
  expect(session.csrfCalls()).toBe(1)
})

test("CSRF mismatch refetches the token and retries the mutation exactly once", async () => {
  const session = fakeSession()
  expect((await mutation(session, "realm-retry-once")).success).toBe(true)
  session.rotate()
  const retried = await mutation(session, "realm-retry-once")
  expect(retried.success).toBe(true)
  expect(session.csrfCalls()).toBe(2)
  expect(session.unsafeCalls()).toBe(3)
})

test("a persistent CSRF mismatch is retried once and then reported without looping", async () => {
  const session = fakeSession()
  let rejected = 0
  const alwaysRejecting = async (input: string | URL | Request, init?: RequestInit) => {
    if (String(input).endsWith("/sessions/csrf")) return session.fetch(input, init)
    rejected++
    return csrfMismatch()
  }
  const result = await sessionBrowserRequest({
    baseUrl,
    fetch: alwaysRejecting,
    init: { method: "POST", body: "{}" },
    op: "test.mutation",
    path: "/realms/realm-retry-persistent/things",
    realmId: "realm-retry-persistent",
    schema: okSchema,
  })
  expect(result.success).toBe(false)
  expect(rejected).toBe(2)
})

test("non-CSRF 403 responses are not retried", async () => {
  let unsafeCalls = 0
  const originRejected = async (input: string | URL | Request, init?: RequestInit) => {
    if (String(input).endsWith("/sessions/csrf")) return Response.json({ csrfToken: "a".repeat(43) })
    unsafeCalls++
    return Response.json(
      { error: { code: "platform.forbidden", message: "The request origin is invalid." } },
      { status: 403 },
    )
  }
  const result = await sessionBrowserRequest({
    baseUrl,
    fetch: originRejected,
    init: { method: "POST", body: "{}" },
    op: "test.mutation",
    path: "/realms/realm-no-retry/things",
    realmId: "realm-no-retry",
    schema: okSchema,
  })
  expect(result.success).toBe(false)
  expect(unsafeCalls).toBe(1)
})

test("a failed token fetch is not cached: the next mutation fetches again", async () => {
  const session = fakeSession()
  session.failCsrfWith(500)
  const failed = await mutation(session, "realm-cache-failure")
  expect(failed.success).toBe(false)
  expect(session.csrfCalls()).toBe(1)
  expect(session.unsafeCalls()).toBe(0)

  session.failCsrfWith(undefined)
  const recovered = await mutation(session, "realm-cache-failure")
  expect(recovered.success).toBe(true)
  expect(session.csrfCalls()).toBe(2)
})

test("sign-out clears the cached token so the next mutation fetches a fresh one", async () => {
  const session = fakeSession()
  expect((await mutation(session, "realm-logout")).success).toBe(true)
  expect((await mutation(session, "realm-logout", "/sessions/logout")).success).toBe(true)
  expect((await mutation(session, "realm-logout")).success).toBe(true)
  expect(session.csrfCalls()).toBe(2)
})

test("concurrent mutations with one stale token both succeed after a single token refetch", async () => {
  const session = fakeSession()
  expect((await mutation(session, "realm-stale-concurrent")).success).toBe(true)
  session.rotate()
  const results = await Promise.all([
    mutation(session, "realm-stale-concurrent"),
    mutation(session, "realm-stale-concurrent"),
  ])
  expect(results.every((result) => result.success)).toBe(true)
  expect(session.csrfCalls()).toBe(2)
})

test("a late CSRF mismatch does not evict the fresh token another mutation already fetched", async () => {
  const session = fakeSession()
  expect((await mutation(session, "realm-stale-late")).success).toBe(true)
  session.rotate()
  let mismatches = 0
  const slowSecondMismatch = async (input: string | URL | Request, init?: RequestInit) => {
    const response = await session.fetch(input, init)
    if (response.status !== 403) return response
    mismatches++
    if (mismatches === 2) await new Promise((resolve) => setTimeout(resolve, 20))
    return response
  }
  const send = () =>
    sessionBrowserRequest({
      baseUrl,
      fetch: slowSecondMismatch,
      init: { method: "POST", body: "{}" },
      op: "test.mutation",
      path: "/realms/realm-stale-late/things",
      realmId: "realm-stale-late",
      schema: okSchema,
    })
  const results = await Promise.all([send(), send()])
  expect(results.every((result) => result.success)).toBe(true)
  expect(mismatches).toBe(2)
  expect(session.csrfCalls()).toBe(2)
})

test("safe GET reads do not fetch or send a CSRF token", async () => {
  const session = fakeSession()
  const result = await sessionBrowserRequest({
    baseUrl,
    fetch: session.fetch,
    init: { method: "GET" },
    op: "test.read",
    path: "/realms/realm-get/me/metadata",
    realmId: "realm-get",
    schema: okSchema,
  })
  expect(result.success).toBe(true)
  expect(session.csrfCalls()).toBe(0)
  expect(session.seenHeaders.at(-1)?.has("x-csrf-token")).toBe(false)
})
