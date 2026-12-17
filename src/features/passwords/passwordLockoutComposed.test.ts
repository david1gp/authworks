import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { serverApplicationCreate } from "../../compositions/serverApplicationCreate.js"
import { realmApiClientCreate } from "../realms/client/realmApiClientCreate.js"
import { userApiClientCreate } from "../users/client/userApiClientCreate.js"
import { passwordPolicyDefaults } from "./public/passwordPolicyDefaults.js"

test("password lockout conceals account existence and administrator unlock restores login", async () => {
  const directory = await mkdtemp(join(tmpdir(), "authworks-lockout-api-"))
  const baseUrl = "https://lockout-api.example.com"
  const systemSecret = "lockout-api-system-secret"
  let verificationToken = ""
  let stop = () => {}
  try {
    const created = serverApplicationCreate({
      databasePath: join(directory, "authworks.sqlite"),
      onVerificationToken: ({ token }) => {
        verificationToken = token
      },
      publicOrigin: baseUrl,
      systemSecret,
    })
    if (!created.success) throw new Error("server creation failed")
    const app = created.data
    stop = app.stop
    const fetch = async (input: string | URL | Request, init?: RequestInit) =>
      app.request(input instanceof Request ? input : input.toString(), init)
    const system = { baseUrl, fetch, token: systemSecret }
    const realm = await realmApiClientCreate(system).realmCreate({
      domain: "lockout-api.example.com",
      name: "Lockout API",
    })
    if (!realm.success) throw new Error("realm creation failed")
    const realmId = realm.data.realm.id
    const prefix = `${baseUrl}/realms/${realmId}`
    const post = (path: string, body: object) =>
      fetch(`${prefix}${path}`, {
        body: JSON.stringify(body),
        headers: { "content-type": "application/json" },
        method: "POST",
      })
    const login = (identifier: string, password: string) => post("/password/login", { identifier, password })
    expect(
      (
        await post("/password/register", {
          email: "lockout@example.com",
          password: "Correct Horse 12",
          profile: {},
          userName: "lockout",
        })
      ).status,
    ).toBe(200)
    expect((await post("/password/verify-email", { token: verificationToken })).status).toBe(200)
    const users = await userApiClientCreate(system).userList(realmId)
    if (!users.success) throw new Error("user list failed")
    const user = users.data.items.find((item) => item.userName === "lockout")
    if (!user) throw new Error("registered user missing")
    const unknown = await login("unknown", "Wrong Horse 12")
    const wrong = await login("lockout", "Wrong Horse 12")
    expect(unknown.status).toBe(401)
    expect(wrong.status).toBe(unknown.status)
    const unknownError = (await unknown.json()).error
    const wrongError = (await wrong.json()).error
    expect({ code: wrongError.code, message: wrongError.message }).toEqual({
      code: unknownError.code,
      message: unknownError.message,
    })
    for (let attempt = 1; attempt < passwordPolicyDefaults.maximumAttempts; attempt++) {
      const denied = await login("lockout", "Wrong Horse 12")
      expect(denied.status).toBe(401)
      expect((await denied.json()).error.code).toBe("passwords.unauthorized")
    }
    const locked = await login("lockout", "Correct Horse 12")
    expect(locked.status).toBe(401)
    expect((await locked.json()).error.code).toBe("passwords.unauthorized")
    const unlock = await fetch(`${baseUrl}/system/realms/${realmId}/users/${user.id}/lifecycle`, {
      body: JSON.stringify({ state: "active" }),
      headers: { authorization: `Bearer ${systemSecret}`, "content-type": "application/json" },
      method: "POST",
    })
    expect(unlock.status).toBe(200)
    expect((await unlock.json()).user.state).toBe("active")
    const allowed = await login("lockout", "Correct Horse 12")
    expect(allowed.status).toBe(200)
    expect((await allowed.json()).session.token).toHaveLength(43)
  } finally {
    stop()
    await rm(directory, { force: true, recursive: true })
  }
})
