import { describe, expect, test } from "bun:test"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { demoLoginBootstrap } from "../../demo/demoLoginBootstrap.js"
import { passwordPolicyDefaults } from "../../passwords/public/passwordPolicyDefaults.js"
import type { LoginDiscovery } from "./loginAdapter.js"
import { loginProductionAdapterCreate } from "./loginProductionAdapterCreate.js"

type ProductionAdapterOptions = Parameters<typeof loginProductionAdapterCreate>[0]

function adapterCreate(api: Record<string, (...args: never[]) => unknown>) {
  let discovery: LoginDiscovery = demoLoginBootstrap
  const calls: { args: readonly unknown[]; method: string }[] = []
  const recording = new Proxy(api, {
    get(target, property) {
      const method = target[property as string]
      if (typeof method !== "function") return method
      return (...args: never[]) => {
        calls.push({ args, method: String(property) })
        return (method as (...callArgs: never[]) => unknown)(...args)
      }
    },
  })
  const adapter = loginProductionAdapterCreate({
    api: recording as unknown as ProductionAdapterOptions["api"],
    discovery: () => discovery,
    discoverySet: (next) => {
      discovery = next
    },
    domain: "acme.example",
    interactionHandle: () => undefined,
    interactionResume: () => {},
  })
  return { adapter, calls, realmId: demoLoginBootstrap.organization.realmId }
}

const loginChallenge = (token: string) => ({
  challenge: {
    expiresAt: 2,
    id: "challenge-1",
    purpose: "login" as const,
    requiredAssurance: "multi_factor" as const,
  },
  token,
})

const factorChallenge = (token: string, factor: "email_otp" | "passkey" | "totp") => ({
  challenge: { ...loginChallenge(token).challenge, factor },
  token,
})

const authentication = { authenticatedAt: 1, realmId: demoLoginBootstrap.organization.realmId, userId: "user-1" }

describe("loginProductionAdapterCreate login-MFA transports", () => {
  test("second factors report a missing challenge instead of posting", async () => {
    const { adapter, calls } = adapterCreate({})
    const statuses: string[] = []

    expect((await adapter.mfaEmailOtpStart?.())?.success).toBe(false)
    expect((await adapter.mfaEmailOtpVerify?.("challenge-1", "123456"))?.success).toBe(false)
    const passkey = await adapter.mfaPasskeyAuthenticate?.({
      statusSet: (status) => {
        statuses.push(status)
      },
    })
    expect(passkey?.success).toBe(false)
    expect(statuses).toEqual(["failure"])
    expect(calls).toEqual([])
  })

  test("email code start and verify use the seeded login challenge token", async () => {
    const seed = "s".repeat(43)
    const { adapter, calls, realmId } = adapterCreate({
      mfaChallengeComplete: async (_realm: string, token: string, code: string) => {
        expect(token).toBe(seed)
        expect(code).toBe("123456")
        return resultCreate({ authentication })
      },
      mfaChallengeFactorSelect: async (_realm: string, token: string, factor: string) =>
        resultCreate({ challenge: { ...loginChallenge(token).challenge, factor }, token }),
      mfaEmailOtpChallengeStart: async (_realm: string, token: string) => {
        expect(token).toBe(seed)
        return resultCreate({ accepted: true as const, challengeId: "mfa-email-1", expiresAt: 2, retryAt: 0 })
      },
    })
    adapter.mfaChallengeTokenSet?.(seed)

    const started = await adapter.mfaEmailOtpStart?.()
    expect(started?.success).toBe(true)
    const resent = await adapter.mfaEmailOtpResend?.("mfa-email-1")
    expect(resent?.success).toBe(true)
    const verified = await adapter.mfaEmailOtpVerify?.("mfa-email-1", "123456")
    expect(verified).toMatchObject({ data: { userId: "user-1" }, success: true })
    // The factor is selected once; resend and verify must not re-select (that would discard the pending code).
    expect(calls.map((call) => [call.method, call.args[0]])).toEqual([
      ["mfaChallengeFactorSelect", realmId],
      ["mfaEmailOtpChallengeStart", realmId],
      ["mfaEmailOtpChallengeStart", realmId],
      ["mfaChallengeComplete", realmId],
    ])
    expect(calls[0]?.args).toEqual([realmId, seed, "email_otp"])
  })

  test("a user-picked email code is selected when the challenge starts on another factor", async () => {
    const token = "f".repeat(43)
    const { adapter, calls, realmId } = adapterCreate({
      mfaChallengeComplete: async () => resultCreate({ authentication }),
      mfaChallengeFactorSelect: async (_realm: string, selectedToken: string, factor: "email_otp" | "totp") =>
        resultCreate(factorChallenge(selectedToken, factor)),
      mfaEmailOtpChallengeStart: async () =>
        resultCreate({ accepted: true as const, challengeId: "mfa-email-1", expiresAt: 2, retryAt: 0 }),
      passwordLogin: async () =>
        resultCreate({
          authentication,
          challenge: factorChallenge(token, "totp"),
        }),
    })

    await adapter.passwordLogin("alex@acme.example", "correct-horse")
    expect((await adapter.mfaEmailOtpStart?.())?.success).toBe(true)
    // Switching back to the authenticator app selects it again; repeating it does not.
    expect((await adapter.mfaComplete(token, "123456")).success).toBe(true)
    expect((await adapter.mfaComplete(token, "123456")).success).toBe(true)
    expect(calls.map((call) => call.method)).toEqual([
      "passwordLogin",
      "mfaChallengeFactorSelect",
      "mfaEmailOtpChallengeStart",
      "mfaChallengeFactorSelect",
      "mfaChallengeComplete",
      "mfaChallengeComplete",
    ])
    expect(calls[1]?.args).toEqual([realmId, token, "email_otp"])
    expect(calls[3]?.args).toEqual([realmId, token, "totp"])
  })

  test("the current factor is not re-selected and recovery codes skip selection", async () => {
    const token = "g".repeat(43)
    const { adapter, calls } = adapterCreate({
      mfaChallengeComplete: async () => resultCreate({ authentication }),
      mfaChallengeFactorSelect: async () => resultCreate(factorChallenge(token, "totp")),
      passwordLogin: async () => resultCreate({ authentication, challenge: factorChallenge(token, "passkey") }),
    })

    await adapter.passwordLogin("alex@acme.example", "correct-horse")
    expect((await adapter.mfaComplete(token, "ABCD-EFGH-IJKL")).success).toBe(true)
    expect((await adapter.mfaComplete(token, "123456")).success).toBe(true)
    expect((await adapter.mfaComplete(token, "654321")).success).toBe(true)
    expect(calls.map((call) => call.method)).toEqual([
      "passwordLogin",
      "mfaChallengeComplete",
      "mfaChallengeFactorSelect",
      "mfaChallengeComplete",
      "mfaChallengeComplete",
    ])
  })

  test("a rejected factor selection stops the factor start", async () => {
    const seed = "h".repeat(43)
    const { adapter, calls } = adapterCreate({
      mfaChallengeFactorSelect: async () =>
        resultErrorCodedCreate("mfaChallengeFactorSelect", "The MFA factor is disabled.", "mfa.factor-disabled"),
    })
    adapter.mfaChallengeTokenSet?.(seed)
    const statuses: string[] = []

    expect((await adapter.mfaEmailOtpStart?.())?.success).toBe(false)
    expect((await adapter.mfaComplete(seed, "123456")).success).toBe(false)
    const passkey = await adapter.mfaPasskeyAuthenticate?.({ statusSet: (status) => void statuses.push(status) })
    expect(passkey?.success).toBe(false)
    expect(statuses).toEqual(["pending", "failure"])
    expect(calls.map((call) => call.method)).toEqual([
      "mfaChallengeFactorSelect",
      "mfaChallengeFactorSelect",
      "mfaChallengeFactorSelect",
    ])
  })

  test("a forced rotation posts to the user-scoped endpoint and reads the public realm policy", async () => {
    const { adapter, calls, realmId } = adapterCreate({
      passwordChange: async () => resultCreate({ changed: true as const }),
      passwordPolicyGet: async () => resultCreate({ policy: { ...passwordPolicyDefaults, minimumLength: 16 } }),
    })

    const changed = await adapter.passwordChange("user-1", "old-password", "new-password-1")
    const policy = await adapter.passwordPolicy()

    expect(changed).toMatchObject({ data: { changed: true }, success: true })
    expect(policy).toMatchObject({ data: { minimumLength: 16 }, success: true })
    expect(calls).toEqual([
      { args: [realmId, "user-1", "old-password", "new-password-1"], method: "passwordChange" },
      { args: [realmId], method: "passwordPolicyGet" },
    ])
  })

  test("a forced password rotation survives the primary login outcome", async () => {
    const { adapter } = adapterCreate({
      passwordLogin: async () =>
        resultCreate({ authentication, challenge: loginChallenge("p".repeat(43)), passwordChangeRequired: true }),
    })

    const login = await adapter.passwordLogin("alex@acme.example", "old-password")
    expect(login).toMatchObject({
      data: { passwordChangeRequired: true, userId: "user-1" },
      success: true,
    })
  })

  test("email second-factor enrollment reuses the login challenge start transport", async () => {
    const seed = "e".repeat(43)
    const { adapter, calls, realmId } = adapterCreate({
      mfaChallengeFactorSelect: async (_realm: string, token: string, factor: string) =>
        resultCreate({ challenge: { ...loginChallenge(token).challenge, factor }, token }),
      mfaEmailOtpChallengeStart: async (_realm: string, token: string) => {
        expect(token).toBe(seed)
        return resultCreate({ accepted: true as const, challengeId: "mfa-email-enroll-1", expiresAt: 2, retryAt: 0 })
      },
    })
    adapter.mfaChallengeTokenSet?.(seed)

    const enrolled = await adapter.mfaEmailOtpEnroll?.()
    expect(enrolled?.success).toBe(true)
    expect(calls.map((call) => [call.method, call.args[0]])).toEqual([
      ["mfaChallengeFactorSelect", realmId],
      ["mfaEmailOtpChallengeStart", realmId],
    ])
  })

  test("a primary login challenge is recorded for later second factors", async () => {
    const primaryToken = "p".repeat(43)
    const { adapter, calls, realmId } = adapterCreate({
      mfaChallengeComplete: async (_realm: string, token: string, _code: string) => {
        expect(token).toBe(primaryToken)
        return resultCreate({ authentication })
      },
      passwordLogin: async () => resultCreate({ authentication, challenge: loginChallenge(primaryToken) }),
    })

    const login = await adapter.passwordLogin("alex@acme.example", "correct-horse")
    expect(login.success).toBe(true)
    const verified = await adapter.mfaEmailOtpVerify?.("mfa-email-1", "654321")
    expect(verified?.success).toBe(true)
    expect(calls.map((call) => call.method)).toEqual(["passwordLogin", "mfaChallengeComplete"])
    expect(realmId).toBeString()
  })
})

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

describe("loginProductionAdapterCreate forced MFA enrollment", () => {
  const enrollChallenge = (token: string) => ({
    challenge: {
      ...loginChallenge(token).challenge,
      availableFactors: ["totp" as const],
      factor: "totp" as const,
      purpose: "enroll" as const,
    },
    token,
  })
  const enrollmentStart = {
    enrollment: {
      confirmedAt: null,
      id: "enrollment-1",
      label: "Authenticator app",
      status: "pending" as const,
      userId: "user-1",
    },
    otpauthUri: "otpauth://totp/acme:user-1?secret=ABCDEFGHIJKLMNOP",
    secret: "ABCDEFGHIJKLMNOP",
  }

  test("an enrollment challenge sets up TOTP through the challenge-token endpoints", async () => {
    const token = "e".repeat(43)
    const { adapter, calls, realmId } = adapterCreate({
      mfaChallengeTotpEnrollConfirm: async () => resultCreate({ authentication }),
      mfaChallengeTotpEnrollStart: async () => resultCreate(enrollmentStart),
      passwordLogin: async () => resultCreate({ authentication, challenge: enrollChallenge(token) }),
    })

    const login = await adapter.passwordLogin("alex@acme.example", "correct-horse")
    expect(login).toMatchObject({ data: { challenge: { challenge: { purpose: "enroll" } } }, success: true })
    expect((await adapter.mfaTotpEnrollStart()).success).toBe(true)
    const confirmed = await adapter.mfaTotpEnrollConfirm("enrollment-1", "123456")
    expect(confirmed).toMatchObject({ data: { confirmed: true }, success: true })
    expect(calls.map((call) => [call.method, ...call.args])).toEqual([
      ["passwordLogin", realmId, "alex@acme.example", "correct-horse", demoLoginBootstrap.organization.id],
      ["mfaChallengeTotpEnrollStart", realmId, token],
      ["mfaChallengeTotpEnrollConfirm", realmId, token, "enrollment-1", "123456"],
    ])
    // The challenge is consumed by the confirmation: a later setup must not reuse its token.
    expect((await adapter.mfaEmailOtpStart?.())?.success).toBe(false)
  })

  test("a seeded enrollment challenge token is used for setup; a plain login challenge keeps the session endpoints", async () => {
    const token = "k".repeat(43)
    const { adapter, calls, realmId } = adapterCreate({
      mfaChallengeTotpEnrollStart: async () => resultCreate(enrollmentStart),
      mfaTotpEnrollStart: async () => resultCreate(enrollmentStart),
    })

    adapter.mfaChallengeTokenSet?.(token, "enroll")
    expect((await adapter.mfaTotpEnrollStart()).success).toBe(true)
    adapter.mfaChallengeTokenSet?.(token)
    expect((await adapter.mfaTotpEnrollStart()).success).toBe(true)
    expect(calls.map((call) => [call.method, ...call.args])).toEqual([
      ["mfaChallengeTotpEnrollStart", realmId, token],
      ["mfaTotpEnrollStart", realmId],
    ])
  })

  test("a failed token confirmation keeps the enrollment challenge for another attempt", async () => {
    const token = "r".repeat(43)
    let confirmations = 0
    const { adapter, calls } = adapterCreate({
      mfaChallengeTotpEnrollConfirm: async () => {
        confirmations += 1
        return confirmations === 1
          ? resultErrorCodedCreate("loginMfaTotpEnrollConfirm", "The TOTP code is invalid.", "mfa.invalid")
          : resultCreate({ authentication })
      },
      passwordLogin: async () => resultCreate({ authentication, challenge: enrollChallenge(token) }),
    })

    await adapter.passwordLogin("alex@acme.example", "correct-horse")
    expect((await adapter.mfaTotpEnrollConfirm("enrollment-1", "000000")).success).toBe(false)
    expect((await adapter.mfaTotpEnrollConfirm("enrollment-1", "123456")).success).toBe(true)
    expect(calls.filter((call) => call.method === "mfaChallengeTotpEnrollConfirm")).toHaveLength(2)
  })
})

describe("loginProductionAdapterCreate discovery reads", () => {
  test("starts recent sessions while WhatsApp availability is still pending", async () => {
    let releaseAvailability: ((value: unknown) => void) | undefined
    const { adapter, calls } = adapterCreate({
      discover: async () => resultCreate(demoLoginBootstrap),
      recentList: async () => resultCreate({ items: [] }),
      whatsappOtpAvailabilityGet: () =>
        new Promise((resolve) => {
          releaseAvailability = resolve
        }),
    })

    const discovered = adapter.discover()
    await settle()
    // Both reads depend only on the discovered realm, so neither waits for the other to resolve.
    expect(calls.map((call) => call.method)).toEqual(["discover", "recentList", "whatsappOtpAvailabilityGet"])
    expect(releaseAvailability).toBeFunction()

    releaseAvailability?.(resultCreate({ available: true }))
    expect((await discovered).success).toBe(true)
    expect(adapter.whatsappOtpAvailable?.()).toBe(true)
  })

  test("recent accounts keep the same mapping and are read once per discovery", async () => {
    const { adapter, calls } = adapterCreate({
      discover: async () => resultCreate(demoLoginBootstrap),
      recentList: async () =>
        resultCreate({
          items: [
            {
              authenticationMethod: "password",
              id: "session-1",
              label: "Alex",
              lastUsedAt: 10,
              loginIdentifier: "alex@acme.example",
            },
            {
              authenticationMethod: "passkey",
              id: "session-2",
              lastUsedAt: 20,
              loginIdentifier: "alex@acme.example",
            },
            { authenticationMethod: "password", id: "session-3", lastUsedAt: 30 },
          ],
        }),
      whatsappOtpAvailabilityGet: async () => resultCreate({ available: false }),
    })

    await adapter.discover()
    const recent = await adapter.recentAccounts()
    expect(recent.success).toBe(true)
    if (!recent.success) return
    expect(recent.data).toEqual([
      {
        authenticationMethod: "password",
        identifier: "alex@acme.example",
        label: "Alex",
        lastUsedAt: 10,
        sessionId: "session-1",
      },
    ])
    expect(adapter.whatsappOtpAvailable?.()).toBe(false)
    expect(calls.filter((call) => call.method === "recentList")).toHaveLength(1)

    await adapter.recentAccounts()
    expect(calls.filter((call) => call.method === "recentList")).toHaveLength(2)
  })
})

describe("loginProductionAdapterCreate second-factor choices", () => {
  test("reads the available factors with the seeded token and skips reselecting the current one", async () => {
    const seed = "s".repeat(43)
    const { adapter, calls, realmId } = adapterCreate({
      mfaChallengeRead: async (_realm: string, token: string) =>
        resultCreate({
          challenge: { ...factorChallenge(token, "totp").challenge, availableFactors: ["totp", "recovery_code"] },
          token,
        }),
      mfaChallengeComplete: async () => resultCreate({ authentication }),
    })
    adapter.mfaChallengeTokenSet?.(seed)

    expect(await adapter.mfaChallengeFactors?.()).toMatchObject({ data: ["totp", "recovery_code"], success: true })
    await adapter.mfaComplete(seed, "123456")

    expect(calls.map((call) => call.method)).toEqual(["mfaChallengeRead", "mfaChallengeComplete"])
    expect(calls[0]?.args).toEqual([realmId, seed] as never)
  })
})
