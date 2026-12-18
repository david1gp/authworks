import { afterAll, beforeAll, expect, spyOn, test } from "bun:test"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Hono } from "hono"
import * as v from "valibot"
import { errorLogDetailsCreate } from "../../src/platform/errors/errorLogDetailsCreate.js"
import { httpErrorResponseSchema } from "../../src/platform/http/httpErrorResponseSchema.js"
import { httpIncomingRequestIdGet } from "../../src/platform/http/httpIncomingRequestIdGet.js"
import { httpResultResponseCreate } from "../../src/platform/http/httpResultResponseCreate.js"
import { httpServerDiagnosticsMiddlewareCreate } from "../../src/platform/http/httpServerDiagnosticsMiddlewareCreate.js"
import { httpServerErrorHandlersInstall } from "../../src/platform/http/httpServerErrorHandlersInstall.js"
import { uiStaticServerAppCreate } from "../../src/platform/http/uiStaticServerAppCreate.js"

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const secretBody = "body-secret-value"
const secretQuery = "query-secret-token"
let uiDirectory = ""

beforeAll(async () => {
  uiDirectory = await mkdtemp(join(tmpdir(), "authworks-ui-errors-"))
  await writeFile(join(uiDirectory, "index.html"), "<html>app</html>")
  await mkdir(join(uiDirectory, "assets"))
  await writeFile(join(uiDirectory, "assets", "app.js"), "console.log(1)")
})

afterAll(async () => {
  await rm(uiDirectory, { force: true, recursive: true })
})

function applicationCreate(diagnostics: unknown[], options: { readonly enabled?: boolean } = {}): Hono {
  const application = new Hono()
  httpServerErrorHandlersInstall(application)
  application.use(
    "*",
    httpServerDiagnosticsMiddlewareCreate({
      ...options,
      log: (diagnostic) => diagnostics.push(diagnostic),
    }),
  )
  application.post("/realms/:realmId/items", (context) =>
    httpResultResponseCreate(context, { data: { value: "ok" }, success: true }, 201),
  )
  application.get("/realms/:realmId/boom", () => {
    throw new Error(`boom ${secretBody} ${secretQuery}`)
  })
  application.get("/realms/:realmId/me", (context) =>
    httpResultResponseCreate(context, {
      errorMessage: secretBody,
      op: "userMeGet",
      code: "platform.invalid",
      success: false,
    }),
  )
  application.route("/", uiStaticServerAppCreate({ uiDirectory }))
  return application
}

test("incoming x-request-id is honored only when it matches the safe pattern", () => {
  expect(httpIncomingRequestIdGet("request-abc_1.2")).toBe("request-abc_1.2")
  expect(httpIncomingRequestIdGet("a".repeat(128))).toBe("a".repeat(128))
  expect(httpIncomingRequestIdGet("short")).toBeUndefined()
  expect(httpIncomingRequestIdGet("a".repeat(129))).toBeUndefined()
  expect(httpIncomingRequestIdGet("has space 123")).toBeUndefined()
  expect(httpIncomingRequestIdGet("semi;colon-123")).toBeUndefined()
  expect(httpIncomingRequestIdGet("slash/path-123")).toBeUndefined()
  expect(httpIncomingRequestIdGet(undefined)).toBeUndefined()
})

test("request id is honored on success and echoed on errors", async () => {
  const diagnostics: unknown[] = []
  const application = applicationCreate(diagnostics)

  const success = await application.request("https://identity.example.test/realms/realm-one/items", {
    headers: { "x-request-id": "client-request-01" },
    method: "POST",
  })
  expect(success.status).toBe(201)
  expect(success.headers.get("x-request-id")).toBe("client-request-01")

  const rejected = await application.request("https://identity.example.test/realms/realm-one/items", {
    headers: { "x-request-id": "bad id;drop" },
    method: "POST",
  })
  expect(rejected.headers.get("x-request-id")).toMatch(uuidPattern)
})

test("unhandled route errors return a JSON platform.internal body without stack and log structured details", async () => {
  const diagnostics: unknown[] = []
  const consoleErrors: unknown[] = []
  const consoleError = spyOn(console, "error").mockImplementation((entry: unknown) => {
    consoleErrors.push(entry)
  })
  try {
    const application = applicationCreate(diagnostics)
    const response = await application.request(
      `https://identity.example.test/realms/realm-one/boom?token=${secretQuery}`,
      {
        headers: { "x-request-id": "boom-request-01" },
      },
    )

    expect(response.status).toBe(500)
    expect(response.headers.get("x-request-id")).toBe("boom-request-01")
    expect(response.headers.get("content-type")).toContain("application/json")
    const bodyText = await response.text()
    expect(bodyText).not.toContain("stack")
    expect(bodyText).not.toContain(secretBody)
    expect(bodyText).not.toContain(secretQuery)
    const body = v.parse(httpErrorResponseSchema, JSON.parse(bodyText))
    expect(body.error).toMatchObject({ code: "platform.internal", requestId: "boom-request-01", status: 500 })

    const httpError = consoleErrors.find((entry) => (entry as { event?: string }).event === "authworks.http.error") as
      | Record<string, unknown>
      | undefined
    expect(httpError).toMatchObject({
      errorName: "Error",
      event: "authworks.http.error",
      method: "GET",
      path: "/realms/[redacted]/[redacted]",
      requestId: "boom-request-01",
    })
    expect(typeof httpError?.stack).toBe("string")
    expect(httpError?.errorMessage).toContain(secretBody)

    expect(diagnostics).toEqual([
      {
        code: "platform.internal",
        durationMs: expect.any(Number),
        event: "authworks.http.error",
        method: "GET",
        op: "/realms/:realmId/boom",
        path: "/realms/[redacted]/[redacted]",
        requestId: "boom-request-01",
        status: 500,
      },
    ])
    const diagnosticText = JSON.stringify(diagnostics)
    expect(diagnosticText).not.toContain(secretQuery)
    expect(diagnosticText).not.toContain(secretBody)
  } finally {
    consoleError.mockRestore()
  }
})

test("unmatched API requests get a JSON platform.not-found body with the request id", async () => {
  const diagnostics: unknown[] = []
  const application = applicationCreate(diagnostics)

  const post = await application.request("https://identity.example.test/realms/realm-one/unknown", {
    headers: { "x-request-id": "missing-request-1" },
    method: "POST",
  })
  expect(post.status).toBe(404)
  expect(post.headers.get("x-request-id")).toBe("missing-request-1")
  expect(v.parse(httpErrorResponseSchema, await post.json()).error).toMatchObject({
    code: "platform.not-found",
    requestId: "missing-request-1",
    status: 404,
  })

  const jsonGet = await application.request("https://identity.example.test/realms/realm-one/unknown", {
    headers: { accept: "application/json" },
  })
  expect(jsonGet.status).toBe(404)
  expect(v.parse(httpErrorResponseSchema, await jsonGet.json()).error.code).toBe("platform.not-found")
  expect(diagnostics.at(-1)).toMatchObject({ code: "platform.not-found", event: "authworks.http.error", status: 404 })
})

test("browser document requests keep the SPA fallback and plain 404 for unknown files", async () => {
  const diagnostics: unknown[] = []
  const application = applicationCreate(diagnostics)

  const spa = await application.request("https://identity.example.test/login/some-page", {
    headers: { accept: "text/html" },
  })
  expect(spa.status).toBe(200)
  expect(await spa.text()).toContain("app")

  const asset = await application.request("https://identity.example.test/assets/app.js")
  expect(asset.status).toBe(200)

  const unknownHtml = await application.request("https://identity.example.test/unknown-page", {
    headers: { accept: "text/html" },
  })
  expect(unknownHtml.status).toBe(404)
  expect(unknownHtml.headers.get("content-type")).toContain("text/plain")
  expect(await unknownHtml.text()).toBe("404 Not Found")
  expect(unknownHtml.headers.get("x-request-id")).toMatch(uuidPattern)
})

test("failed results log the error code and duration without response bodies", async () => {
  const diagnostics: unknown[] = []
  const application = applicationCreate(diagnostics)

  const response = await application.request("https://identity.example.test/realms/realm-one/me", {
    headers: { "x-request-id": "result-error-01" },
  })
  expect(response.status).toBe(400)
  expect(diagnostics).toEqual([
    {
      code: "platform.invalid",
      durationMs: expect.any(Number),
      event: "authworks.http.error",
      method: "GET",
      op: "userMeGet",
      path: "/realms/[redacted]/me",
      requestId: "result-error-01",
      status: 400,
    },
  ])
  expect(JSON.stringify(diagnostics)).not.toContain(secretBody)
})

test("request ids are still assigned and echoed when diagnostics logging is disabled", async () => {
  const diagnostics: unknown[] = []
  const consoleError = spyOn(console, "error").mockImplementation(() => undefined)
  try {
    const application = applicationCreate(diagnostics, { enabled: false })

    const response = await application.request("https://identity.example.test/realms/realm-one/boom", {
      headers: { "x-request-id": "disabled-request-1" },
    })
    expect(response.status).toBe(500)
    expect(response.headers.get("x-request-id")).toBe("disabled-request-1")
    expect(diagnostics).toEqual([])
  } finally {
    consoleError.mockRestore()
  }
})

test("error log details describe causes without unbounded length", () => {
  const cause = new TypeError("inner failure")
  const error = new Error("outer failure", { cause })
  const details = errorLogDetailsCreate(error)
  expect(details).toMatchObject({
    cause: { errorName: "TypeError", errorMessage: "inner failure" },
    errorMessage: "outer failure",
    errorName: "Error",
  })
  expect(typeof details.stack).toBe("string")
  expect(errorLogDetailsCreate("plain text").errorName).toBe("string")
  expect(errorLogDetailsCreate(new Error("x".repeat(2000))).errorMessage.length).toBeLessThanOrEqual(503)
})
