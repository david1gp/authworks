import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { serverApplicationCreate } from "../../compositions/serverApplicationCreate.js"
import { runtimeCreate } from "../../platform/runtime/runtimeCreate.js"
import { realmApiClientCreate } from "../realms/client/realmApiClientCreate.js"
import { mfaTotpCodeCreate } from "./domain/mfaTotpCodeCreate.js"

test("required MFA without a factor yields an enrollment challenge that enrolls TOTP and issues the session", async () => {
  const directory = await mkdtemp(join(tmpdir(), "authworks-mfa-enroll-challenge-"))
  const baseUrl = "https://enroll-challenge.example.com"
  const systemSecret = "enroll-challenge-system-secret"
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
      domain: "enroll-challenge.example.com",
      name: "Enroll challenge",
    })
    if (!realm.success) throw new Error(realm.errorMessage)
    const policy = await fetch(`${baseUrl}/system/realms/${realm.data.realm.id}/mfa-policy`, {
      method: "PATCH",
      headers: { authorization: `Bearer ${systemSecret}`, "content-type": "application/json" },
      body: JSON.stringify({ mode: "required", lockoutDurationMs: 900_000, maxAttempts: 5, totpWindow: 1 }),
    })
    expect(policy.status).toBe(200)
    // A verified email would make email OTP an available factor; only TOTP is allowed here, so it must be enrolled.
    const loginPolicy = await fetch(`${baseUrl}/system/realms/${realm.data.realm.id}/login-policy`, {
      method: "PATCH",
      headers: { authorization: `Bearer ${systemSecret}`, "content-type": "application/json" },
      body: JSON.stringify({ allowedFactors: ["totp"], preferredFactorOrder: ["totp"], requiredMfa: true }),
    })
    expect(loginPolicy.status).toBe(200)
    const prefix = `${baseUrl}/realms/${realm.data.realm.id}`
    const post = (path: string, body: object) =>
      fetch(`${prefix}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-authworks-browser-mode": "true" },
        body: JSON.stringify(body),
      })
    const login = () => post("/password/login", { identifier: "enroll", password: "Correct Horse 12" })
    expect(
      (
        await post("/password/register", {
          email: "enroll@example.com",
          userName: "enroll",
          password: "Correct Horse 12",
          profile: {},
        })
      ).status,
    ).toBe(200)
    expect((await post("/password/verify-email", { token: verificationToken })).status).toBe(200)

    // Required MFA with no factor: no session, no refusal, an enrollment-scoped challenge instead.
    const first = await login()
    expect(first.status).toBe(200)
    expect(first.headers.get("set-cookie")).toBeNull()
    const enrollChallenge = (await first.json()).challenge as {
      challenge: { availableFactors: string[]; factor: string; purpose: string }
      token: string
    }
    expect(enrollChallenge.challenge).toMatchObject({ availableFactors: ["totp"], factor: "totp", purpose: "enroll" })
    const token = enrollChallenge.token

    // An enrollment challenge is not a login challenge: nothing but TOTP enrollment may use it.
    const asLogin = await post("/mfa/challenge/complete", { token, code: "000000" })
    expect(asLogin.status).toBe(400)
    expect((await asLogin.json()).error.code).toBe("mfa.invalid")
    expect((await post("/mfa/challenge/factor", { token, factor: "totp" })).status).toBe(400)
    expect((await post("/mfa/challenge/email-otp/start", { token })).status).toBe(400)

    const started = await post("/mfa/challenge/totp/enroll", { token })
    expect(started.status).toBe(200)
    const enrollment = await started.json()
    expect(enrollment.secret.length).toBeGreaterThanOrEqual(16)
    const code = () => {
      const result = mfaTotpCodeCreate(enrollment.secret, Math.floor(now / 30_000))
      if (!result.success) throw new Error(result.errorMessage)
      return result.data
    }
    const wrongCode = code() === "000000" ? "000001" : "000000"
    const wrong = await post("/mfa/challenge/totp/confirm", {
      code: wrongCode,
      enrollmentId: enrollment.enrollment.id,
      token,
    })
    expect(wrong.status).toBe(400)
    expect((await wrong.json()).error.code).toBe("mfa.invalid")
    expect(wrong.headers.get("set-cookie")).toBeNull()

    const confirmed = await post("/mfa/challenge/totp/confirm", {
      code: code(),
      enrollmentId: enrollment.enrollment.id,
      token,
    })
    expect(confirmed.status).toBe(200)
    const confirmedBody = await confirmed.json()
    expect(confirmedBody.session).toBeUndefined()
    const cookie = confirmed.headers.get("set-cookie")?.split(";")[0]
    if (!cookie) throw new Error("missing session cookie")
    const csrf = await fetch(`${prefix}/sessions/csrf`, { headers: { cookie } })
    expect(csrf.status).toBe(200)

    // The challenge is single-use.
    const replay = await post("/mfa/challenge/totp/confirm", {
      code: code(),
      enrollmentId: enrollment.enrollment.id,
      token,
    })
    expect(replay.status).toBe(400)
    expect((await post("/mfa/challenge/totp/enroll", { token })).status).toBe(400)

    // With a factor enrolled, login yields a normal challenge, which must not allow enrollment.
    const second = await login()
    expect(second.status).toBe(200)
    const normal = (await second.json()).challenge as { challenge: { purpose: string }; token: string }
    expect(normal.challenge.purpose).toBe("login")
    const normalEnroll = await post("/mfa/challenge/totp/enroll", { token: normal.token })
    expect(normalEnroll.status).toBe(400)
    expect((await normalEnroll.json()).error.code).toBe("mfa.invalid")
    const normalConfirm = await post("/mfa/challenge/totp/confirm", {
      code: code(),
      enrollmentId: enrollment.enrollment.id,
      token: normal.token,
    })
    expect(normalConfirm.status).toBe(400)
    expect((await post("/mfa/challenge/totp/enroll", { token: "x".repeat(43) })).status).toBe(400)
  } finally {
    stop()
    await rm(directory, { force: true, recursive: true })
  }
})
