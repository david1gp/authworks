import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { serverApplicationCreate } from "../../compositions/serverApplicationCreate.js"
import { runtimeCreate } from "../../platform/runtime/runtimeCreate.js"
import { realmApiClientCreate } from "../realms/client/realmApiClientCreate.js"

test("registration, browser session, and single-use expiring password recovery work through the composed app", async () => {
  const directory = await mkdtemp(join(tmpdir(), "authworks-recovery-api-"))
  const baseUrl = "https://recovery-api.example.com"
  const systemSecret = "recovery-api-system-secret"
  let now = Date.now()
  let verificationToken = ""
  let recoveryToken = ""
  let stop = () => {}
  try {
    const created = serverApplicationCreate({
      browserMode: true,
      databasePath: join(directory, "authworks.sqlite"),
      onRecoveryToken: ({ token }) => {
        recoveryToken = token
      },
      onVerificationToken: ({ token }) => {
        verificationToken = token
      },
      publicOrigin: baseUrl,
      runtime: { ...runtimeCreate(), now: () => now },
      systemSecret,
    })
    if (!created.success) throw new Error("server creation failed")
    const app = created.data
    stop = app.stop
    const fetch = async (input: string | URL | Request, init?: RequestInit) =>
      app.request(input instanceof Request ? input : input.toString(), init)
    const realm = await realmApiClientCreate({ baseUrl, fetch, token: systemSecret }).realmCreate({
      domain: "recovery-api.example.com",
      name: "Recovery API",
    })
    if (!realm.success) throw new Error("realm creation failed")
    const prefix = `${baseUrl}/realms/${realm.data.realm.id}`
    const post = (path: string, body: object, headers: Record<string, string> = {}) =>
      fetch(`${prefix}${path}`, {
        body: JSON.stringify(body),
        headers: { "content-type": "application/json", ...headers },
        method: "POST",
      })
    const login = (password: string) =>
      post("/password/login", { identifier: "recovery", password }, { "x-authworks-browser-mode": "true" })
    const registered = await post("/password/register", {
      email: "recovery@example.com",
      password: "Correct Horse 12",
      profile: {},
      userName: "recovery",
    })
    expect(registered.status).toBe(200)
    expect(verificationToken).toHaveLength(43)
    const unverified = await login("Correct Horse 12")
    expect(unverified.status).toBe(401)
    expect((await unverified.json()).error.code).toBe("passwords.unauthorized")
    expect((await post("/password/verify-email", { token: verificationToken })).status).toBe(200)
    const signedIn = await login("Correct Horse 12")
    expect(signedIn.status).toBe(200)
    const cookie = signedIn.headers.get("set-cookie")?.split(";")[0]
    expect(cookie).toBeDefined()
    if (!cookie) throw new Error("missing session cookie")
    const current = await fetch(`${prefix}/sessions/current`, { headers: { cookie } })
    expect(current.status).toBe(200)
    expect((await current.json()).session).toBeDefined()
    const csrf = await fetch(`${prefix}/sessions/csrf`, { headers: { cookie } })
    expect(csrf.status).toBe(200)
    const csrfToken = (await csrf.json()).csrfToken as string
    const csrfCookie = csrf.headers.get("set-cookie")?.split(";")[0]
    expect(csrfCookie).toBeDefined()
    const logout = await post(
      "/sessions/logout",
      {},
      { cookie: `${cookie}; ${csrfCookie}`, origin: baseUrl, "x-csrf-token": csrfToken },
    )
    expect(logout.status).toBe(200)
    expect((await fetch(`${prefix}/sessions/current`, { headers: { cookie } })).status).toBe(401)
    const unknown = await post("/password/recovery/request", { email: "unknown@example.com" })
    const known = await post("/password/recovery/request", { email: "recovery@example.com" })
    expect(unknown.status).toBe(200)
    expect(known.status).toBe(unknown.status)
    expect(await known.json()).toEqual(await unknown.json())
    expect(recoveryToken).toHaveLength(43)
    const token = recoveryToken
    const complete = await post("/password/recovery/complete", { newPassword: "Another Horse 34", token })
    expect(complete.status).toBe(200)
    expect((await login("Correct Horse 12")).status).toBe(401)
    expect((await login("Another Horse 34")).status).toBe(200)
    const reused = await post("/password/recovery/complete", { newPassword: "Third Horse 56", token })
    expect(reused.status).toBe(400)
    expect((await reused.json()).error.code).toBe("passwords.invalid")
    expect((await post("/password/recovery/request", { email: "recovery@example.com" })).status).toBe(200)
    expect(recoveryToken).not.toBe(token)
    now += 48 * 60 * 60 * 1000
    const expired = await post("/password/recovery/complete", { newPassword: "Third Horse 56", token: recoveryToken })
    expect(expired.status).toBe(400)
    expect((await expired.json()).error.code).toBe("passwords.invalid")
  } finally {
    stop()
    await rm(directory, { force: true, recursive: true })
  }
})
