import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { serverApplicationCreate } from "../../compositions/serverApplicationCreate.js"
import { passwordApiClientCreate } from "../passwords/client/passwordApiClientCreate.js"
import { realmApiClientCreate } from "../realms/client/realmApiClientCreate.js"
import { userApiClientCreate } from "./client/userApiClientCreate.js"

test("composed administration lifecycle immediately gates password login", async () => {
  const directory = await mkdtemp(join(tmpdir(), "authworks-lifecycle-api-"))
  const domain = "lifecycle-api.example.com"
  const baseUrl = `https://${domain}`
  const systemSecret = "lifecycle-api-system-secret"
  let verificationToken = ""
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
    const fetch = async (input: string | URL | Request, init?: RequestInit) =>
      app.request(input instanceof Request ? input : input.toString(), init)
    const system = { baseUrl, fetch, token: systemSecret }
    const realm = await realmApiClientCreate(system).realmCreate({ domain, name: "Lifecycle API" })
    if (!realm.success) throw new Error("realm creation failed")
    const realmId = realm.data.realm.id
    const passwords = passwordApiClientCreate({ baseUrl, fetch })
    expect(
      (
        await passwords.passwordRegister(realmId, {
          email: "lifecycle@example.com",
          password: "Correct Horse 12",
          profile: {},
          userName: "lifecycle",
        })
      ).success,
    ).toBe(true)
    expect(verificationToken).toHaveLength(43)
    expect((await passwords.passwordEmailVerify(realmId, { token: verificationToken })).success).toBe(true)
    const listed = await userApiClientCreate(system).userList(realmId)
    if (!listed.success) throw new Error("user list failed")
    const user = listed.data.items.find((item) => item.userName === "lifecycle")
    expect(user).toBeDefined()
    if (!user) throw new Error("registered user missing")
    const login = () =>
      fetch(`${baseUrl}/realms/${realmId}/password/login`, {
        body: JSON.stringify({ identifier: "lifecycle", password: "Correct Horse 12" }),
        headers: { "content-type": "application/json" },
        method: "POST",
      })
    const expectAllowed = async () => {
      const response = await login()
      expect(response.status).toBe(200)
      expect(((await response.json()) as { session?: { token?: string } }).session?.token).toHaveLength(43)
    }
    const expectDenied = async () => {
      const response = await login()
      expect(response.status).toBe(401)
      const body = (await response.json()) as { error: { code: string; message: string } }
      expect(body.error.code).toBe("passwords.unauthorized")
      expect(body.error.message).toBe("The credentials are invalid.")
    }
    const lifecycle = async (state: string) => {
      const response = await fetch(`${baseUrl}/system/realms/${realmId}/users/${user.id}/lifecycle`, {
        body: JSON.stringify({ state }),
        headers: { authorization: `Bearer ${systemSecret}`, "content-type": "application/json" },
        method: "POST",
      })
      expect(response.status).toBe(200)
      expect(((await response.json()) as { user: { state: string } }).user.state).toBe(state)
    }
    await expectAllowed()
    await lifecycle("locked")
    await expectDenied()
    await lifecycle("active")
    await expectAllowed()
    await lifecycle("inactive")
    await expectDenied()
    await lifecycle("active")
    await expectAllowed()
    const deleted = await fetch(`${baseUrl}/system/realms/${realmId}/users/${user.id}`, {
      headers: { authorization: `Bearer ${systemSecret}` },
      method: "DELETE",
    })
    expect(deleted.status).toBe(200)
    expect(((await deleted.json()) as { user: { id: string; state: string } }).user).toMatchObject({
      id: user.id,
      state: "deleted",
    })
    await expectDenied()
  } finally {
    await rm(directory, { force: true, recursive: true })
  }
})
