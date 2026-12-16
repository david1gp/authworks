import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { serverApplicationCreate } from "../../compositions/serverApplicationCreate.js"
import { realmApiClientCreate } from "../realms/client/realmApiClientCreate.js"

test("required password change and authenticated self-service enforce password policy", async () => {
  const directory = await mkdtemp(join(tmpdir(), "authworks-change-api-"))
  const baseUrl = "https://change-api.example.com"
  const systemSecret = "change-api-system-secret"
  let verificationToken = ""
  let stop = () => {}
  try {
    const created = serverApplicationCreate({
      databasePath: join(directory, "authworks.sqlite"),
      publicOrigin: baseUrl,
      systemSecret,
      onVerificationToken: ({ token }) => {
        verificationToken = token
      },
    })
    if (!created.success) throw new Error(created.errorMessage)
    const app = created.data
    stop = app.stop
    const fetch = async (input: string | URL | Request, init?: RequestInit) =>
      app.request(input instanceof Request ? input : input.toString(), init)
    const realm = await realmApiClientCreate({ baseUrl, fetch, token: systemSecret }).realmCreate({
      domain: "change-api.example.com",
      name: "Change API",
    })
    if (!realm.success) throw new Error(realm.errorMessage)
    const realmId = realm.data.realm.id
    const prefix = `${baseUrl}/realms/${realmId}`
    const post = (url: string, body: object, headers: Record<string, string> = {}) =>
      fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
      })
    const login = (password: string) =>
      post(`${prefix}/password/login`, { identifier: "change", password }, { "x-authworks-browser-mode": "true" })
    expect(
      (
        await post(`${prefix}/password/register`, {
          email: "change@example.com",
          userName: "change",
          password: "Correct Horse 12",
          profile: {},
        })
      ).status,
    ).toBe(200)
    const verified = await post(`${prefix}/password/verify-email`, { token: verificationToken })
    expect(verified.status).toBe(200)
    const userId = (await verified.json()).user.id as string
    const replaced = await post(
      `${baseUrl}/system/realms/${realmId}/users/${userId}/password`,
      { password: "Initial Horse 12", passwordChangeRequired: true },
      { authorization: `Bearer ${systemSecret}` },
    )
    expect(replaced.status).toBe(200)
    expect(await replaced.json()).toEqual({ changed: true })
    const required = await login("Initial Horse 12")
    expect(required.status).toBe(200)
    expect(required.headers.get("set-cookie")).toBeNull()
    const requiredBody = await required.json()
    expect(requiredBody).toMatchObject({ passwordChangeRequired: true, authentication: { userId, realmId } })
    expect(requiredBody.session).toBeUndefined()
    const changeUrl = `${prefix}/users/${userId}/password`
    const weak = await post(changeUrl, { currentPassword: "Initial Horse 12", newPassword: "weak" })
    expect(weak.status).toBe(400)
    expect((await weak.json()).error).toMatchObject({
      code: "passwords.invalid",
      message: "The password does not meet the password policy.",
    })
    const changed = await post(changeUrl, { currentPassword: "Initial Horse 12", newPassword: "Second Horse 34" })
    expect(changed.status).toBe(200)
    expect(await changed.json()).toEqual({ changed: true })
    const normal = await post(`${prefix}/password/login`, { identifier: "change", password: "Second Horse 34" })
    expect(normal.status).toBe(200)
    const normalBody = await normal.json()
    expect(normalBody.passwordChangeRequired).toBeUndefined()
    const token = normalBody.session.token as string
    const me = (currentPassword: string, newPassword: string) =>
      post(`${prefix}/me/password`, { currentPassword, newPassword }, { authorization: `Bearer ${token}` })
    const wrong = await me("Wrong Horse 12", "Third Horse 56")
    expect(wrong.status).toBe(401)
    expect((await wrong.json()).error.code).toBe("passwords.unauthorized")
    const weakMe = await me("Second Horse 34", "weak")
    expect(weakMe.status).toBe(400)
    expect((await weakMe.json()).error).toMatchObject({
      code: "passwords.invalid",
      message: "The password does not meet the password policy.",
    })
    const changedMe = await me("Second Horse 34", "Third Horse 56")
    expect(changedMe.status).toBe(200)
    expect(await changedMe.json()).toEqual({ changed: true })
    expect((await login("Second Horse 34")).status).toBe(401)
    expect((await login("Third Horse 56")).status).toBe(200)
  } finally {
    stop()
    await rm(directory, { force: true, recursive: true })
  }
})
