import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { serverApplicationCreate } from "../../compositions/serverApplicationCreate.js"
import { realmApiClientCreate } from "../realms/client/realmApiClientCreate.js"
import { userApiClientCreate } from "../users/client/userApiClientCreate.js"
import { passwordPolicyDefaults } from "./public/passwordPolicyDefaults.js"

async function withServer(
  operation: (input: {
    change: (userId: string, currentPassword: string, newPassword: string) => Promise<Response>
    login: (identifier: string, password: string) => Promise<Response>
    userIdGet: (userName: string) => Promise<string>
    unlock: (userId: string) => Promise<Response>
  }) => Promise<void>,
) {
  const directory = await mkdtemp(join(tmpdir(), "authworks-change-guess-"))
  const baseUrl = "https://change-guess.example.com"
  const systemSecret = "change-guess-system-secret"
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
    const realm = await realmApiClientCreate(system).realmCreate({ domain: "change-guess.example.com", name: "Guess" })
    if (!realm.success) throw new Error("realm creation failed")
    const realmId = realm.data.realm.id
    const prefix = `${baseUrl}/realms/${realmId}`
    const post = (path: string, body: object) =>
      fetch(`${prefix}${path}`, {
        body: JSON.stringify(body),
        headers: { "content-type": "application/json" },
        method: "POST",
      })
    expect(
      (
        await post("/password/register", {
          email: "guess@example.com",
          password: "Correct Horse 12",
          profile: {},
          userName: "guess",
        })
      ).status,
    ).toBe(200)
    expect((await post("/password/verify-email", { token: verificationToken })).status).toBe(200)
    await operation({
      change: (userId, currentPassword, newPassword) =>
        post(`/users/${userId}/password`, { currentPassword, newPassword }),
      login: (identifier, password) => post("/password/login", { identifier, password }),
      unlock: (userId) =>
        fetch(`${baseUrl}/system/realms/${realmId}/users/${userId}/lifecycle`, {
          body: JSON.stringify({ state: "active" }),
          headers: { authorization: `Bearer ${systemSecret}`, "content-type": "application/json" },
          method: "POST",
        }),
      userIdGet: async (userName) => {
        const users = await userApiClientCreate(system).userList(realmId)
        if (!users.success) throw new Error("user list failed")
        const user = users.data.items.find((item) => item.userName === userName)
        if (!user) throw new Error("registered user missing")
        return user.id
      },
    })
  } finally {
    stop()
    await rm(directory, { force: true, recursive: true })
  }
}

test("unauthenticated password change counts wrong current passwords as failed attempts and locks the account", async () => {
  await withServer(async ({ change, login, unlock, userIdGet }) => {
    const userId = await userIdGet("guess")
    const unknown = await change("00000000-0000-7000-8000-000000000000", "Wrong Horse 12", "Brand New Horse 34")
    const first = await change(userId, "Wrong Horse 12", "Brand New Horse 34")
    expect(unknown.status).toBe(401)
    expect(first.status).toBe(unknown.status)
    const unknownError = (await unknown.json()).error
    const wrongError = (await first.json()).error
    expect({ code: wrongError.code, message: wrongError.message }).toEqual({
      code: unknownError.code,
      message: unknownError.message,
    })
    expect(wrongError.code).toBe("passwords.unauthorized")
    for (let attempt = 1; attempt < passwordPolicyDefaults.maximumAttempts; attempt++) {
      const denied = await change(userId, "Wrong Horse 12", "Brand New Horse 34")
      expect(denied.status).toBe(401)
      expect((await denied.json()).error.code).toBe("passwords.unauthorized")
    }
    // The account is now locked: the correct current password is refused with the same error, for change and login.
    const lockedChange = await change(userId, "Correct Horse 12", "Brand New Horse 34")
    expect(lockedChange.status).toBe(401)
    const lockedError = (await lockedChange.json()).error
    expect({ code: lockedError.code, message: lockedError.message }).toEqual({
      code: wrongError.code,
      message: wrongError.message,
    })
    expect((await login("guess", "Correct Horse 12")).status).toBe(401)
    expect((await login("guess", "Brand New Horse 34")).status).toBe(401)
    expect((await unlock(userId)).status).toBe(200)
    expect((await login("guess", "Correct Horse 12")).status).toBe(200)
  })
})

test("wrong password change attempts accumulate with wrong login attempts and a correct change still works", async () => {
  await withServer(async ({ change, login, userIdGet }) => {
    const userId = await userIdGet("guess")
    for (let attempt = 1; attempt < passwordPolicyDefaults.maximumAttempts - 1; attempt++)
      expect((await change(userId, "Wrong Horse 12", "Brand New Horse 34")).status).toBe(401)
    expect((await login("guess", "Wrong Horse 12")).status).toBe(401)
    // maximumAttempts - 1 failures so far: one correct change succeeds and resets the counter.
    const changed = await change(userId, "Correct Horse 12", "Brand New Horse 34")
    expect(changed.status).toBe(200)
    expect((await changed.json()).changed).toBe(true)
    expect((await login("guess", "Correct Horse 12")).status).toBe(401)
    expect((await login("guess", "Brand New Horse 34")).status).toBe(200)
    for (let attempt = 1; attempt < passwordPolicyDefaults.maximumAttempts; attempt++)
      expect((await change(userId, "Wrong Horse 12", "Another Horse 56")).status).toBe(401)
    // Counter was reset by the successful change, so the account is still usable.
    expect((await login("guess", "Brand New Horse 34")).status).toBe(200)
  })
})

test("unauthenticated password change is rate limited per user before verification", async () => {
  await withServer(async ({ change }) => {
    const unknownUserId = "00000000-0000-7000-8000-000000000001"
    for (let attempt = 0; attempt < 20; attempt++)
      expect((await change(unknownUserId, "Wrong Horse 12", "Brand New Horse 34")).status).toBe(401)
    const limited = await change(unknownUserId, "Wrong Horse 12", "Brand New Horse 34")
    expect(limited.status).toBe(429)
    expect((await limited.json()).error.code).toBe("rate_limited")
  })
})
