import { expect, test } from "bun:test"
import { Hono } from "hono"
import { sessionBrowserModeHeaderName } from "../../src/features/sessions/public/sessionBrowserModeHeaderName.js"
import { sessionBrowserModeOriginMiddlewareCreate } from "../../src/features/sessions/server/sessionBrowserModeOriginMiddlewareCreate.js"

const publicOrigin = "https://identity.example.test"

function appCreate(options: { readonly browserMode?: boolean; readonly publicOrigin?: string } = {}) {
  const app = new Hono()
  app.use(
    "*",
    sessionBrowserModeOriginMiddlewareCreate({
      browserMode: options.browserMode ?? true,
      publicOrigin: options.publicOrigin ?? publicOrigin,
    }),
  )
  app.all("/realms/r/password/login", (context) => context.json({ ok: true }))
  return app
}

function requestSend(app: Hono, headers: Record<string, string>, method = "POST") {
  return app.request(`${publicOrigin}/realms/r/password/login`, { headers, method })
}

test("browser-mode unsafe requests with the public origin are accepted", async () => {
  const response = await requestSend(appCreate(), { [sessionBrowserModeHeaderName]: "true", origin: publicOrigin })
  expect(response.status).toBe(200)
})

test("browser-mode unsafe requests without an origin header are accepted", async () => {
  const response = await requestSend(appCreate(), { [sessionBrowserModeHeaderName]: "true" })
  expect(response.status).toBe(200)
})

test("browser-mode unsafe requests with a foreign or opaque origin are rejected as forbidden", async () => {
  for (const origin of ["https://evil.example.test", "null", "http://identity.example.test", `${publicOrigin}:8443`]) {
    const response = await requestSend(appCreate(), { [sessionBrowserModeHeaderName]: "true", origin })
    expect(response.status).toBe(403)
    expect(await response.json()).toMatchObject({
      error: { code: "platform.forbidden", message: "The request origin is invalid." },
    })
  }
})

test("requests that do not use browser mode are unaffected by the origin", async () => {
  const foreign = { origin: "https://evil.example.test" }
  expect((await requestSend(appCreate(), foreign)).status).toBe(200)
  expect((await requestSend(appCreate(), { ...foreign, [sessionBrowserModeHeaderName]: "false" })).status).toBe(200)
  expect(
    (await requestSend(appCreate({ browserMode: false }), { ...foreign, [sessionBrowserModeHeaderName]: "true" }))
      .status,
  ).toBe(200)
  expect((await requestSend(appCreate({ browserMode: undefined }), foreign)).status).toBe(200)
})

test("safe methods are unaffected by the origin", async () => {
  const headers = { [sessionBrowserModeHeaderName]: "true", origin: "https://evil.example.test" }
  expect((await requestSend(appCreate(), headers, "GET")).status).toBe(200)
})

test("an invalid configured public origin fails closed for browser-mode requests with an origin", async () => {
  const app = appCreate({ publicOrigin: "not-an-origin" })
  const rejected = await requestSend(app, { [sessionBrowserModeHeaderName]: "true", origin: publicOrigin })
  expect(rejected.status).toBe(403)
  expect((await requestSend(app, { [sessionBrowserModeHeaderName]: "true" })).status).toBe(200)
})
