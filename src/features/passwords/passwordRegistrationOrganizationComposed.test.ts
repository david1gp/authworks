import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { serverApplicationCreate } from "../../compositions/serverApplicationCreate.js"
import { runtimeCreate } from "../../platform/runtime/runtimeCreate.js"
import { realmApiClientCreate } from "../realms/client/realmApiClientCreate.js"

test("self-registration into an organization grants membership, so organization sign-in works after verification", async () => {
  const directory = await mkdtemp(join(tmpdir(), "authworks-registration-org-"))
  const baseUrl = "https://registration-org.example.com"
  const systemSecret = "registration-org-system-secret"
  let verificationToken = ""
  let stop = () => {}
  try {
    const created = serverApplicationCreate({
      browserMode: true,
      databasePath: join(directory, "authworks.sqlite"),
      onVerificationToken: ({ token }) => {
        verificationToken = token
      },
      publicOrigin: baseUrl,
      runtime: runtimeCreate(),
      systemSecret,
    })
    if (!created.success) throw new Error("server creation failed")
    const app = created.data
    stop = app.stop
    const fetch = async (input: string | URL | Request, init?: RequestInit) =>
      app.request(input instanceof Request ? input : input.toString(), init)
    const realm = await realmApiClientCreate({ baseUrl, fetch, token: systemSecret }).realmCreate({
      domain: "registration-org.example.com",
      name: "Registration Org",
    })
    if (!realm.success) throw new Error("realm creation failed")
    const realmId = realm.data.realm.id
    const prefix = `${baseUrl}/realms/${realmId}`
    const system = { authorization: `Bearer ${systemSecret}`, "content-type": "application/json" }
    const organizationCreate = async (name: string) => {
      const response = await fetch(`${baseUrl}/system/realms/${realmId}/organizations`, {
        body: JSON.stringify({ name }),
        headers: system,
        method: "POST",
      })
      expect(response.status).toBe(201)
      return ((await response.json()) as { organization: { id: string } }).organization.id
    }
    const memberships = async (organizationId: string) => {
      const response = await fetch(`${baseUrl}/system/realms/${realmId}/organizations/${organizationId}/memberships`, {
        headers: system,
      })
      expect(response.status).toBe(200)
      return ((await response.json()) as { items: { roles: string[]; userId: string }[] }).items
    }
    const post = (path: string, body: object, headers: Record<string, string> = {}) =>
      fetch(`${prefix}${path}`, {
        body: JSON.stringify(body),
        headers: { "content-type": "application/json", ...headers },
        method: "POST",
      })
    const organizationId = await organizationCreate("Acme")

    const registered = await post("/password/register", {
      email: "member@example.com",
      organizationId,
      password: "Correct Horse 12",
      profile: {},
      userName: "member",
    })
    expect(registered.status).toBe(200)
    expect(verificationToken).toHaveLength(43)
    expect((await post("/password/verify-email", { token: verificationToken })).status).toBe(200)

    const granted = await memberships(organizationId)
    expect(granted).toHaveLength(1)
    expect(granted[0]?.roles).toEqual(["member"])

    const signedIn = await post(
      "/password/login",
      { identifier: "member", organizationId, password: "Correct Horse 12" },
      { "x-authworks-browser-mode": "true" },
    )
    expect(signedIn.status).toBe(200)
    expect(signedIn.headers.get("set-cookie")).toBeTruthy()
  } finally {
    stop()
    await rm(directory, { force: true, recursive: true })
  }
})

test("a duplicate registration into another organization does not add membership for the existing account", async () => {
  const directory = await mkdtemp(join(tmpdir(), "authworks-registration-dup-"))
  const baseUrl = "https://registration-dup.example.com"
  const systemSecret = "registration-dup-system-secret"
  let verificationToken = ""
  let stop = () => {}
  try {
    const created = serverApplicationCreate({
      browserMode: true,
      databasePath: join(directory, "authworks.sqlite"),
      onVerificationToken: ({ token }) => {
        verificationToken = token
      },
      publicOrigin: baseUrl,
      runtime: runtimeCreate(),
      systemSecret,
    })
    if (!created.success) throw new Error("server creation failed")
    const app = created.data
    stop = app.stop
    const fetch = async (input: string | URL | Request, init?: RequestInit) =>
      app.request(input instanceof Request ? input : input.toString(), init)
    const realm = await realmApiClientCreate({ baseUrl, fetch, token: systemSecret }).realmCreate({
      domain: "registration-dup.example.com",
      name: "Registration Dup",
    })
    if (!realm.success) throw new Error("realm creation failed")
    const realmId = realm.data.realm.id
    const prefix = `${baseUrl}/realms/${realmId}`
    const system = { authorization: `Bearer ${systemSecret}`, "content-type": "application/json" }
    const organizationCreate = async (name: string) => {
      const response = await fetch(`${baseUrl}/system/realms/${realmId}/organizations`, {
        body: JSON.stringify({ name }),
        headers: system,
        method: "POST",
      })
      expect(response.status).toBe(201)
      return ((await response.json()) as { organization: { id: string } }).organization.id
    }
    const memberships = async (organizationId: string) => {
      const response = await fetch(`${baseUrl}/system/realms/${realmId}/organizations/${organizationId}/memberships`, {
        headers: system,
      })
      return ((await response.json()) as { items: { userId: string }[] }).items
    }
    const post = (path: string, body: object, headers: Record<string, string> = {}) =>
      fetch(`${prefix}${path}`, {
        body: JSON.stringify(body),
        headers: { "content-type": "application/json", ...headers },
        method: "POST",
      })
    const first = await organizationCreate("First")
    const second = await organizationCreate("Second")
    const password = "Correct Horse 12"

    const registered = await post("/password/register", {
      email: "dup@example.com",
      organizationId: first,
      password,
      profile: {},
      userName: "dup",
    })
    expect(registered.status).toBe(200)
    expect((await post("/password/verify-email", { token: verificationToken })).status).toBe(200)
    expect(await memberships(first)).toHaveLength(1)

    const duplicate = await post("/password/register", {
      email: "dup@example.com",
      organizationId: second,
      password,
      profile: {},
      userName: "dup",
    })
    expect(duplicate.status).toBe(200)
    expect(await memberships(second)).toHaveLength(0)

    const rejected = await post(
      "/password/login",
      { identifier: "dup", organizationId: second, password },
      { "x-authworks-browser-mode": "true" },
    )
    expect(rejected.status).toBe(403)
    expect((await rejected.json()).error.code).toBe("sessions.organization-forbidden")
  } finally {
    stop()
    await rm(directory, { force: true, recursive: true })
  }
})

test("registration into an organization whose policy disables registration is refused and grants nothing", async () => {
  const directory = await mkdtemp(join(tmpdir(), "authworks-registration-closed-"))
  const baseUrl = "https://registration-closed.example.com"
  const systemSecret = "registration-closed-system-secret"
  let stop = () => {}
  try {
    const created = serverApplicationCreate({
      browserMode: true,
      databasePath: join(directory, "authworks.sqlite"),
      publicOrigin: baseUrl,
      runtime: runtimeCreate(),
      systemSecret,
    })
    if (!created.success) throw new Error("server creation failed")
    const app = created.data
    stop = app.stop
    const fetch = async (input: string | URL | Request, init?: RequestInit) =>
      app.request(input instanceof Request ? input : input.toString(), init)
    const realm = await realmApiClientCreate({ baseUrl, fetch, token: systemSecret }).realmCreate({
      domain: "registration-closed.example.com",
      name: "Registration Closed",
    })
    if (!realm.success) throw new Error("realm creation failed")
    const realmId = realm.data.realm.id
    const system = { authorization: `Bearer ${systemSecret}`, "content-type": "application/json" }
    const created2 = await fetch(`${baseUrl}/system/realms/${realmId}/organizations`, {
      body: JSON.stringify({ name: "Closed" }),
      headers: system,
      method: "POST",
    })
    const organizationId = ((await created2.json()) as { organization: { id: string } }).organization.id
    const closed = await fetch(`${baseUrl}/system/realms/${realmId}/organizations/${organizationId}/login-policy`, {
      body: JSON.stringify({ allowRegistration: false }),
      headers: system,
      method: "PATCH",
    })
    expect(closed.status).toBe(200)

    const registered = await fetch(`${baseUrl}/realms/${realmId}/password/register`, {
      body: JSON.stringify({
        email: "closed@example.com",
        organizationId,
        password: "Correct Horse 12",
        profile: {},
        userName: "closed",
      }),
      headers: { "content-type": "application/json" },
      method: "POST",
    })
    expect(registered.status).toBe(403)
    expect((await registered.json()).error.code).toBe("passwords.forbidden")
    const memberships = await fetch(`${baseUrl}/system/realms/${realmId}/organizations/${organizationId}/memberships`, {
      headers: system,
    })
    expect(((await memberships.json()) as { items: unknown[] }).items).toHaveLength(0)
  } finally {
    stop()
    await rm(directory, { force: true, recursive: true })
  }
})
