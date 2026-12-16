import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { serverApplicationCreate } from "../../compositions/serverApplicationCreate.js"
import { runtimeCreate } from "../../platform/runtime/runtimeCreate.js"
import { realmApiClientCreate } from "../realms/client/realmApiClientCreate.js"
import { mfaTotpCodeCreate } from "./domain/mfaTotpCodeCreate.js"

test("TOTP enrollment, challenge, recovery code and removal work through the composed app", async () => {
  const directory = await mkdtemp(join(tmpdir(), "authworks-totp-api-"))
  const baseUrl = "https://totp-api.example.com"
  const systemSecret = "totp-api-system-secret"
  let now = Date.now()
  let verificationToken = ""
  let stop = () => {}
  try {
    const created = serverApplicationCreate({
      browserMode: true,
      databasePath: join(directory, "authworks.sqlite"),
      publicOrigin: baseUrl,
      systemSecret,
      runtime: { ...runtimeCreate(), now: () => now },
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
      domain: "totp-api.example.com",
      name: "TOTP API",
    })
    if (!realm.success) throw new Error(realm.errorMessage)
    const policy = await fetch(`${baseUrl}/system/realms/${realm.data.realm.id}/mfa-policy`, {
      method: "PATCH",
      headers: { authorization: `Bearer ${systemSecret}`, "content-type": "application/json" },
      body: JSON.stringify({ mode: "optional", lockoutDurationMs: 900_000, maxAttempts: 5, totpWindow: 1 }),
    })
    expect(policy.status).toBe(200)
    const prefix = `${baseUrl}/realms/${realm.data.realm.id}`
    const post = (path: string, body: object, headers: Record<string, string> = {}, method = "POST") =>
      fetch(`${prefix}${path}`, {
        method,
        headers: { "content-type": "application/json", "x-authworks-browser-mode": "true", ...headers },
        body: JSON.stringify(body),
      })
    const login = () => post("/password/login", { identifier: "totp", password: "Correct Horse 12" })
    const csrfHeaders = async (cookie: string) => {
      const response = await fetch(`${prefix}/sessions/csrf`, { headers: { cookie } })
      expect(response.status).toBe(200)
      return {
        cookie: `${cookie}; ${response.headers.get("set-cookie")?.split(";")[0]}`,
        origin: baseUrl,
        "x-csrf-token": (await response.json()).csrfToken as string,
      }
    }
    expect(
      (
        await post("/password/register", {
          email: "totp@example.com",
          userName: "totp",
          password: "Correct Horse 12",
          profile: {},
        })
      ).status,
    ).toBe(200)
    expect((await post("/password/verify-email", { token: verificationToken })).status).toBe(200)
    const signedIn = await login()
    expect(signedIn.status).toBe(200)
    const cookie = signedIn.headers.get("set-cookie")?.split(";")[0]
    if (!cookie) throw new Error("missing session cookie")
    const headers = await csrfHeaders(cookie)
    const started = await post("/mfa/totp/enroll", {}, headers)
    expect(started.status).toBe(200)
    const enrollment = await started.json()
    const code = () => {
      const result = mfaTotpCodeCreate(enrollment.secret, Math.floor(now / 30_000))
      if (!result.success) throw new Error(result.errorMessage)
      return result.data
    }
    const wrongCode = code() === "000000" ? "000001" : "000000"
    const wrong = await post("/mfa/totp/confirm", { enrollmentId: enrollment.enrollment.id, code: wrongCode }, headers)
    expect(wrong.status).toBe(400)
    expect((await wrong.json()).error.code).toBe("mfa.invalid")
    const confirmed = await post("/mfa/totp/confirm", { enrollmentId: enrollment.enrollment.id, code: code() }, headers)
    expect(confirmed.status).toBe(200)
    expect((await confirmed.json()).enrollment.id).toBe(enrollment.enrollment.id)
    const recovery = await post("/mfa/recovery-codes", {}, headers)
    expect(recovery.status).toBe(200)
    const recoveryCode = (await recovery.json()).codes[0] as string
    const requiredPolicy = await fetch(`${baseUrl}/system/realms/${realm.data.realm.id}/mfa-policy`, {
      method: "PATCH",
      headers: { authorization: `Bearer ${systemSecret}`, "content-type": "application/json" },
      body: JSON.stringify({ mode: "required", lockoutDurationMs: 900_000, maxAttempts: 5, totpWindow: 1 }),
    })
    expect(requiredPolicy.status).toBe(200)
    expect((await post("/sessions/logout", {}, headers)).status).toBe(200)
    const challenged = await login()
    expect(challenged.status).toBe(200)
    expect(challenged.headers.get("set-cookie")).toBeNull()
    const challenge = (await challenged.json()).challenge
    expect(challenge.token).toHaveLength(43)
    const badChallenge = await post("/mfa/challenge/complete", { token: challenge.token, code: wrongCode })
    expect(badChallenge.status).toBe(401)
    expect((await badChallenge.json()).error.code).toBe("mfa.unauthorized")
    now += 30_000
    const completed = await post("/mfa/challenge/complete", { token: challenge.token, code: code() })
    expect(completed.status).toBe(200)
    const secondCookie = completed.headers.get("set-cookie")?.split(";")[0]
    if (!secondCookie) throw new Error("missing MFA session cookie")
    const secondHeaders = await csrfHeaders(secondCookie)
    expect((await post("/sessions/logout", {}, secondHeaders)).status).toBe(200)
    const recoveryLogin = await login()
    const recoveryToken = (await recoveryLogin.json()).challenge.token
    const recoveryComplete = await post("/mfa/challenge/complete", {
      token: recoveryToken,
      code: recoveryCode,
    })
    expect(recoveryComplete.status).toBe(200)
    const recoveryCookie = recoveryComplete.headers.get("set-cookie")?.split(";")[0]
    if (!recoveryCookie) throw new Error("missing recovery session cookie")
    const recoveryHeaders = await csrfHeaders(recoveryCookie)
    expect((await post("/sessions/logout", {}, recoveryHeaders)).status).toBe(200)
    const reuseLogin = await login()
    const reuseToken = (await reuseLogin.json()).challenge.token
    const reused = await post("/mfa/challenge/complete", {
      token: reuseToken,
      code: recoveryCode,
    })
    expect(reused.status).toBe(401)
    expect((await reused.json()).error.code).toBe("mfa.unauthorized")
    now += 30_000
    const finalLogin = await post("/mfa/challenge/complete", { token: reuseToken, code: code() })
    expect(finalLogin.status).toBe(200)
    const finalCookie = finalLogin.headers.get("set-cookie")?.split(";")[0]
    if (!finalCookie) throw new Error("missing session cookie")
    const finalHeaders = await csrfHeaders(finalCookie)
    const removed = await post("/mfa/totp", { enrollmentId: enrollment.enrollment.id }, finalHeaders, "DELETE")
    expect(removed.status).toBe(200)
    expect(await removed.json()).toEqual({ removed: true })
    const optionalPolicy = await fetch(`${baseUrl}/system/realms/${realm.data.realm.id}/mfa-policy`, {
      method: "PATCH",
      headers: { authorization: `Bearer ${systemSecret}`, "content-type": "application/json" },
      body: JSON.stringify({ mode: "optional", lockoutDurationMs: 900_000, maxAttempts: 5, totpWindow: 1 }),
    })
    expect(optionalPolicy.status).toBe(200)
    expect((await post("/sessions/logout", {}, finalHeaders)).status).toBe(200)
    const normal = await login()
    expect(normal.status).toBe(200)
    expect((await normal.json()).challenge).toBeUndefined()
    expect(normal.headers.get("set-cookie")).not.toBeNull()
  } finally {
    stop()
    await rm(directory, { force: true, recursive: true })
  }
})

test("optional MFA challenges users who enrolled TOTP", async () => {
  const directory = await mkdtemp(join(tmpdir(), "authworks-totp-api-"))
  const baseUrl = "https://totp-api.example.com"
  const systemSecret = "totp-api-system-secret"
  const now = Date.now()
  let verificationToken = ""
  let stop = () => {}
  try {
    const created = serverApplicationCreate({
      browserMode: true,
      databasePath: join(directory, "authworks.sqlite"),
      publicOrigin: baseUrl,
      systemSecret,
      runtime: { ...runtimeCreate(), now: () => now },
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
      domain: "totp-api.example.com",
      name: "TOTP API",
    })
    if (!realm.success) throw new Error(realm.errorMessage)
    const policy = await fetch(`${baseUrl}/system/realms/${realm.data.realm.id}/mfa-policy`, {
      method: "PATCH",
      headers: { authorization: `Bearer ${systemSecret}`, "content-type": "application/json" },
      body: JSON.stringify({ mode: "optional", lockoutDurationMs: 900_000, maxAttempts: 5, totpWindow: 1 }),
    })
    expect(policy.status).toBe(200)
    const prefix = `${baseUrl}/realms/${realm.data.realm.id}`
    const post = (path: string, body: object, headers: Record<string, string> = {}, method = "POST") =>
      fetch(`${prefix}${path}`, {
        method,
        headers: { "content-type": "application/json", "x-authworks-browser-mode": "true", ...headers },
        body: JSON.stringify(body),
      })
    const login = () => post("/password/login", { identifier: "totp", password: "Correct Horse 12" })
    const csrfHeaders = async (cookie: string) => {
      const response = await fetch(`${prefix}/sessions/csrf`, { headers: { cookie } })
      expect(response.status).toBe(200)
      return {
        cookie: `${cookie}; ${response.headers.get("set-cookie")?.split(";")[0]}`,
        origin: baseUrl,
        "x-csrf-token": (await response.json()).csrfToken as string,
      }
    }
    expect(
      (
        await post("/password/register", {
          email: "totp@example.com",
          userName: "totp",
          password: "Correct Horse 12",
          profile: {},
        })
      ).status,
    ).toBe(200)
    expect((await post("/password/verify-email", { token: verificationToken })).status).toBe(200)
    const signedIn = await login()
    expect(signedIn.status).toBe(200)
    const cookie = signedIn.headers.get("set-cookie")?.split(";")[0]
    if (!cookie) throw new Error("missing session cookie")
    const headers = await csrfHeaders(cookie)
    const started = await post("/mfa/totp/enroll", {}, headers)
    expect(started.status).toBe(200)
    const enrollment = await started.json()
    const code = () => {
      const result = mfaTotpCodeCreate(enrollment.secret, Math.floor(now / 30_000))
      if (!result.success) throw new Error(result.errorMessage)
      return result.data
    }
    const wrongCode = code() === "000000" ? "000001" : "000000"
    const wrong = await post("/mfa/totp/confirm", { enrollmentId: enrollment.enrollment.id, code: wrongCode }, headers)
    expect(wrong.status).toBe(400)
    expect((await wrong.json()).error.code).toBe("mfa.invalid")
    const confirmed = await post("/mfa/totp/confirm", { enrollmentId: enrollment.enrollment.id, code: code() }, headers)
    expect(confirmed.status).toBe(200)
    expect((await confirmed.json()).enrollment.id).toBe(enrollment.enrollment.id)
    expect((await post("/sessions/logout", {}, headers)).status).toBe(200)
    const challenged = await login()
    expect(challenged.status).toBe(200)
    expect(challenged.headers.get("set-cookie")).toBeNull()
    expect((await challenged.json()).challenge.token).toHaveLength(43)
  } finally {
    stop()
    await rm(directory, { force: true, recursive: true })
  }
})
