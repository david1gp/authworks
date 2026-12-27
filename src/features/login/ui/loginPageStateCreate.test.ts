import { afterAll, afterEach, beforeAll, describe, expect, mock, test } from "bun:test"
import { Window } from "happy-dom"
import { flush } from "solid-js"
import type { Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { englishCatalog } from "../../../ui/i18n/model/englishCatalog.js"
import type { DemoFixtureState } from "../../demo/demoFixtureStateSchema.js"
import { demoLoginBootstrap } from "../../demo/demoLoginBootstrap.js"
import { passwordPolicyDefaults } from "../../passwords/public/passwordPolicyDefaults.js"
import type { LoginRecentAccount } from "../model/loginRecentAccountSchema.js"
import type { LoginScreen } from "../model/loginScreenSchema.js"
import type { LoginAdapter, LoginDiscovery } from "./loginAdapter.js"
import { loginDemoAdapterCreate } from "./loginDemoAdapterCreate.js"

type LoginPageStateCreate = (typeof import("./loginPageStateCreate.js"))["loginPageStateCreate"]

let createRoot: typeof import("solid-js").createRoot
let createSignal: typeof import("solid-js").createSignal
let loginPageStateCreate: LoginPageStateCreate

beforeAll(async () => {
  const solid = await import("solid-js")
  createRoot = solid.createRoot
  createSignal = solid.createSignal
  loginPageStateCreate = (await import("./loginPageStateCreate.js")).loginPageStateCreate
})

afterAll(() => mock.restore())

const globalValues = globalThis as unknown as Record<string, unknown>
const previousGlobals = new Map<string, unknown>()
const cleanups: Array<() => void> = []

const flushEffects = async () => {
  flush()
  await new Promise<void>((resolve) => setTimeout(resolve, 0))
  flush()
}

const stateCreate = (
  route: () => LoginScreen,
  initialStatus?: "loading" | "ready",
  onResume: () => void = () => {},
  fixtureState: DemoFixtureState = "success",
  adapterOverrides: Partial<LoginAdapter> = {},
  initialDiscovery: LoginDiscovery = demoLoginBootstrap,
  onNavigate: (path: string) => void = () => {},
  recoveryToken: () => string = () => "recovery-token",
  initialMfaChallengeToken: () => string | undefined = () => undefined,
  mfaChallengeRequired = false,
) => {
  const browserWindow = new Window()
  previousGlobals.set("document", globalValues.document)
  previousGlobals.set("window", globalValues.window)
  globalValues.document = browserWindow.document
  globalValues.window = browserWindow

  let dispose: (() => void) | undefined
  const state = createRoot((rootDispose) => {
    dispose = rootDispose
    return loginPageStateCreate({
      adapter: {
        ...loginDemoAdapterCreate({ fixtureState: () => fixtureState, onResume }),
        ...adapterOverrides,
      },
      basePath: "/demo/login",
      initialDiscovery: initialStatus === "loading" ? undefined : () => initialDiscovery,
      initialMfaChallengeToken,
      mfaChallengeRequired: () => mfaChallengeRequired,
      initialStatus: initialStatus === undefined ? () => "ready" : () => initialStatus,
      navigate: onNavigate,
      recoveryToken,
      screen: route,
    })
  })
  cleanups.push(() => {
    dispose?.()
    for (const name of ["document", "window"] as const) {
      const previous = previousGlobals.get(name)
      if (previous === undefined) delete globalValues[name]
      else globalValues[name] = previous
    }
    previousGlobals.clear()
  })
  return state
}

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup()
})

describe("loginPageStateCreate lifecycle focus", () => {
  test("keeps an immediate screen transition while the route still reports the old screen", async () => {
    const [route, routeSet] = createSignal<LoginScreen>("chooser")
    const state = stateCreate(route)
    await flushEffects()

    state.go("password")
    flush()
    expect(state.screen()).toBe("password")

    routeSet("email-otp")
    await flushEffects()
    flush()
    expect(state.screen()).toBe("password")

    routeSet("password")
    await flushEffects()
    flush()
    expect(state.screen()).toBe("password")
  })

  test("focuses each email OTP screen once from the active screen", async () => {
    const [route] = createSignal<LoginScreen>("chooser")
    const state = stateCreate(route)
    const emailInput = document.createElement("input")
    const codeInput = document.createElement("input")
    document.body.append(emailInput, codeInput)
    let emailFocusCount = 0
    let codeFocusCount = 0
    const emailFocus = emailInput.focus.bind(emailInput)
    const codeFocus = codeInput.focus.bind(codeInput)
    emailInput.focus = () => {
      emailFocusCount += 1
      emailFocus()
    }
    codeInput.focus = () => {
      codeFocusCount += 1
      codeFocus()
    }
    state.emailOtpEmailInputRegister(emailInput)
    state.emailOtpCodeInputRegister(codeInput)
    await flushEffects()

    state.go("email-otp")
    await flushEffects()
    flush()
    expect(emailFocusCount).toBe(1)
    state.go("email-otp")
    await flushEffects()
    flush()
    expect(emailFocusCount).toBe(1)

    state.go("email-otp-code")
    await flushEffects()
    flush()
    expect(codeFocusCount).toBe(1)
    state.go("email-otp-code")
    await flushEffects()
    flush()
    expect(codeFocusCount).toBe(1)
  })

  test("focuses the lifecycle heading once for a loading status", async () => {
    const [route] = createSignal<LoginScreen>("chooser")
    const state = stateCreate(route, "loading")
    const heading = document.createElement("h1")
    document.body.append(heading)
    let focusCount = 0
    const focus = heading.focus.bind(heading)
    heading.focus = () => {
      focusCount += 1
      focus()
    }
    state.lifecycleHeadingRegister(heading)

    await flushEffects()
    flush()
    expect(focusCount).toBe(1)
    state.go("password")
    await flushEffects()
    flush()
    expect(focusCount).toBe(1)
  })

  test("renders signed-in after a pending password submission navigates synchronously", async () => {
    const [route, routeSet] = createSignal<LoginScreen>("password")
    const state = stateCreate(route, "ready", () => routeSet("signed-in"))
    flush()
    state.identifier.set("alex@acme.example")
    flush()
    state.password.set("demo-password")

    flush()
    const submission = state.passwordSubmit({ preventDefault: () => {} } as SubmitEvent)
    flush()
    expect(state.pending()).toBe(true)
    expect(state.screen()).toBe("password")

    await submission
    await flushEffects()

    flush()
    expect(route()).toBe("signed-in")
    expect(state.screen()).toBe("signed-in")
    expect(state.pending()).toBe(false)
  })

  test("resumes a selected recent account and completes the current flow", async () => {
    const [route, routeSet] = createSignal<LoginScreen>("chooser")
    const state = stateCreate(route, "ready", () => routeSet("signed-in"))
    await flushEffects()

    flush()
    const selecting = state.recentAccountSelect({
      authenticationMethod: "password",
      identifier: "alex@acme.example",
      label: "Alex Morgan",
      lastUsedAt: 10,
      sessionId: "session-alex",
    })
    flush()
    expect(state.pending()).toBe(true)
    await selecting
    await flushEffects()

    flush()
    expect(state.identifier.get()).toBe("alex@acme.example")
    expect(route()).toBe("signed-in")
    expect(state.screen()).toBe("signed-in")
  })

  test("keeps the selected identifier and falls back to password when resume fails", async () => {
    const [route] = createSignal<LoginScreen>("chooser")
    const state = stateCreate(route, "ready", undefined, "error")
    await flushEffects()

    flush()
    const selecting = state.recentAccountSelect({
      authenticationMethod: "password",
      identifier: "alex@acme.example",
      label: "Alex Morgan",
      lastUsedAt: 10,
      sessionId: "session-alex",
    })
    await selecting

    flush()
    expect(state.identifier.get()).toBe("alex@acme.example")
    expect(state.screen()).toBe("password")
    expect(state.pending()).toBe(false)
  })

  test("renders actual passkey permission denial with localized retry guidance", async () => {
    const [route] = createSignal<LoginScreen>("passkey")
    const state = stateCreate(route, "ready", undefined, "passkey-permission-denied")
    await flushEffects()

    await state.passkeyAuthenticate()

    flush()
    expect(state.passkeyStatus()).toBe("permission-denied")
    expect(state.errorMessage()).toBe(englishCatalog["login.passkey.permissionDenied"])
    expect(state.pending()).toBe(false)
  })

  test("returns a direct MFA email code route to the send step without verifying", async () => {
    const [route, routeSet] = createSignal<LoginScreen>("mfa-email-otp-code")
    const navigated: string[] = []
    let verifyCount = 0
    const state = stateCreate(
      route,
      "ready",
      undefined,
      "success",
      {
        mfaEmailOtpVerify: async () => {
          verifyCount += 1
          return resultCreate({ userId: "mfa-user" })
        },
      },
      demoLoginBootstrap,
      (path) => {
        navigated.push(path)
        routeSet("mfa-email-otp")
      },
    )
    await flushEffects()

    flush()
    state.mfaCodeSet("123456")
    flush()
    await state.mfaSubmit({ preventDefault: () => {} } as SubmitEvent)

    flush()
    expect(verifyCount).toBe(0)
    expect(route()).toBe("mfa-email-otp")
    expect(state.screen()).toBe("mfa-email-otp")
    expect(state.mfaEmailOtpStage()).toBe("send")
    expect(navigated).toEqual(["/demo/login/mfa/email-otp"])
  })

  test("forwards the active MFA email challenge ID during normal verification", async () => {
    const [route, routeSet] = createSignal<LoginScreen>("mfa-email-otp")
    let verifiedChallengeId = ""
    let resumed = 0
    const state = stateCreate(
      route,
      "ready",
      () => {
        resumed += 1
      },
      "success",
      {
        mfaEmailOtpStart: async () =>
          resultCreate({ accepted: true, challengeId: "mfa-email-challenge-1", expiresAt: 0, retryAt: 0 }),
        mfaEmailOtpVerify: async (challengeId, submittedCode) => {
          verifiedChallengeId = challengeId
          expect(submittedCode).toBe("123456")
          return resultCreate({ userId: "mfa-user" })
        },
      },
    )
    await flushEffects()

    await state.mfaEmailOtpSend()
    flush()
    routeSet("mfa-email-otp-code")
    await flushEffects()
    flush()
    state.mfaCodeSet("123456")
    flush()
    await state.mfaSubmit({ preventDefault: () => {} } as SubmitEvent)

    flush()
    expect(verifiedChallengeId).toBe("mfa-email-challenge-1")
    expect(resumed).toBe(1)
  })

  test("uses the replacement challenge ID after resending an MFA email code", async () => {
    const [route, routeSet] = createSignal<LoginScreen>("mfa-email-otp")
    let resentChallengeId = ""
    let verifiedChallengeId = ""
    const state = stateCreate(route, "ready", undefined, "success", {
      mfaEmailOtpResend: async (challengeId) => {
        resentChallengeId = challengeId
        return resultCreate({ accepted: true, challengeId: "mfa-email-challenge-2", expiresAt: 0, retryAt: 0 })
      },
      mfaEmailOtpStart: async () =>
        resultCreate({ accepted: true, challengeId: "mfa-email-challenge-1", expiresAt: 0, retryAt: 0 }),
      mfaEmailOtpVerify: async (challengeId) => {
        verifiedChallengeId = challengeId
        return resultCreate({ userId: "mfa-user" })
      },
    })
    await flushEffects()

    await state.mfaEmailOtpSend()
    flush()
    routeSet("mfa-email-otp-code")
    await flushEffects()
    await state.mfaEmailOtpResend()
    flush()
    state.mfaCodeSet("654321")
    flush()
    await state.mfaSubmit({ preventDefault: () => {} } as SubmitEvent)

    flush()
    expect(resentChallengeId).toBe("mfa-email-challenge-1")
    expect(verifiedChallengeId).toBe("mfa-email-challenge-2")
  })

  test("forwards a redirect-seeded MFA challenge token during TOTP verification", async () => {
    const [route] = createSignal<LoginScreen>("mfa-totp")
    const seededToken = `s${"e".repeat(42)}`
    let completedToken = ""
    let resumed = 0
    const state = stateCreate(
      route,
      "ready",
      () => {
        resumed += 1
      },
      "success",
      {
        mfaComplete: async (token, submittedCode) => {
          completedToken = token
          expect(submittedCode).toBe("123456")
          return resultCreate({ userId: "mfa-user" })
        },
      },
      demoLoginBootstrap,
      () => {},
      () => "recovery-token",
      () => seededToken,
    )
    await flushEffects()

    flush()
    state.mfaCodeSet("123456")
    flush()
    await state.mfaSubmit({ preventDefault: () => {} } as SubmitEvent)

    flush()
    expect(completedToken).toBe(seededToken)
    expect(resumed).toBe(1)
  })

  test("starts, resends, validates, and verifies a WhatsApp code through the adapter", async () => {
    const [route, routeSet] = createSignal<LoginScreen>("whatsapp-otp")
    let startedPhoneNumber = ""
    let resentChallengeId = ""
    let verifiedCode = ""
    let resumed = 0
    const state = stateCreate(
      route,
      "ready",
      () => {
        resumed += 1
      },
      "success",
      {
        whatsappOtpAvailable: () => true,
        whatsappOtpResend: async (challengeId) => {
          resentChallengeId = challengeId
          return resultCreate({ accepted: true, challengeId: "wa-challenge-2", expiresAt: 0, retryAt: 0 })
        },
        whatsappOtpStart: async (phoneNumber) => {
          startedPhoneNumber = phoneNumber
          return resultCreate({ accepted: true, challengeId: "wa-challenge-1", expiresAt: 0, retryAt: 0 })
        },
        whatsappOtpVerify: async (challengeId, code) => {
          expect(challengeId).toBe("wa-challenge-2")
          verifiedCode = code
          return resultCreate({ userId: "wa-user" })
        },
      },
    )
    await flushEffects()

    flush()
    state.phoneNumber.set("14155552671")
    flush()
    await state.whatsappOtpSubmit({ preventDefault: () => {} } as SubmitEvent)
    flush()
    expect(state.whatsappOtpPhoneNumberValid()).toBe(false)
    expect(state.validationMessage()).toBe("Enter a valid phone number in E.164 format.")
    expect(startedPhoneNumber).toBe("")

    state.phoneNumber.set(" +14155552671 ")
    flush()
    expect(state.whatsappOtpPhoneNumberValid()).toBe(true)
    await state.whatsappOtpSubmit({ preventDefault: () => {} } as SubmitEvent)
    flush()
    expect(startedPhoneNumber).toBe("+14155552671")
    expect(state.screen()).toBe("whatsapp-otp-code")
    routeSet("whatsapp-otp-code")

    flush()
    state.whatsappOtpCodeSet("654321")
    await state.whatsappOtpResend()
    flush()
    expect(resentChallengeId).toBe("wa-challenge-1")
    expect(state.code.get()).toBe("")
    state.whatsappOtpCodeSet("12x3456")
    flush()
    expect(state.code.get()).toBe("123456")
    expect(state.whatsappOtpCodeValid()).toBe(true)
    await state.whatsappOtpSubmit({ preventDefault: () => {} } as SubmitEvent)
    flush()
    expect(verifiedCode).toBe("123456")
    expect(resumed).toBe(1)
  })

  test("starts a WhatsApp resend cooldown from a rate-limit retry header", async () => {
    const [route] = createSignal<LoginScreen>("whatsapp-otp")
    const rateLimited = resultErrorCodedCreate("whatsappOtpResend", "Too many requests.", "platform.rate-limited", {
      retryAfter: "23",
    })
    rateLimited.statusCode = 429
    const state = stateCreate(route, "ready", undefined, "success", {
      whatsappOtpResend: async () => rateLimited,
      whatsappOtpStart: async () =>
        resultCreate({ accepted: true, challengeId: "wa-challenge-1", expiresAt: 0, retryAt: 0 }),
    })
    await flushEffects()

    flush()
    state.phoneNumber.set("+14155552671")
    flush()
    await state.whatsappOtpSubmit({ preventDefault: () => {} } as SubmitEvent)
    flush()
    state.whatsappOtpCodeSet("654321")
    await state.whatsappOtpResend()

    flush()
    expect(state.whatsappOtpResendCountdown()).toBeGreaterThan(0)
    expect(state.whatsappOtpResendAllowed()).toBe(false)
    expect(state.code.get()).toBe("654321")
    expect(state.errorMessage()).toBe("Too many requests.")
  })

  test("keeps the phone and blocks WhatsApp start while rate-limited", async () => {
    let startCount = 0
    const rateLimited = resultErrorCodedCreate("whatsappOtpStart", "Too many requests.", "platform.rate-limited", {
      retryAfterSeconds: "23",
    })
    rateLimited.statusCode = 429
    const state = stateCreate(createSignal<LoginScreen>("whatsapp-otp")[0], "ready", undefined, "success", {
      whatsappOtpStart: async () => {
        startCount += 1
        return rateLimited
      },
    })
    await flushEffects()

    flush()
    state.phoneNumber.set(" +14155552671 ")
    flush()
    await state.whatsappOtpSubmit({ preventDefault: () => {} } as SubmitEvent)
    flush()
    await state.whatsappOtpSubmit({ preventDefault: () => {} } as SubmitEvent)

    flush()
    expect(startCount).toBe(1)
    expect(state.phoneNumber.get()).toBe("+14155552671")
    expect(state.whatsappOtpStartRetryCountdown()).toBeGreaterThan(0)
    expect(state.whatsappOtpStartAllowed()).toBe(false)
    expect(state.errorMessage()).toBe("Too many requests.")
  })

  test("keeps the code and blocks WhatsApp verify while rate-limited", async () => {
    let verifyCount = 0
    const rateLimited = resultErrorCodedCreate("whatsappOtpVerify", "Too many requests.", "whatsapp-otp.rate-limited", {
      retryAfter: "19",
    })
    rateLimited.statusCode = 429
    const [route, routeSet] = createSignal<LoginScreen>("whatsapp-otp")
    const state = stateCreate(route, "ready", undefined, "success", {
      whatsappOtpStart: async () =>
        resultCreate({ accepted: true, challengeId: "wa-challenge-1", expiresAt: 0, retryAt: 0 }),
      whatsappOtpVerify: async () => {
        verifyCount += 1
        return rateLimited
      },
    })
    await flushEffects()

    flush()
    state.phoneNumber.set("+14155552671")
    flush()
    await state.whatsappOtpSubmit({ preventDefault: () => {} } as SubmitEvent)
    flush()
    routeSet("whatsapp-otp-code")
    await flushEffects()
    flush()
    state.whatsappOtpCodeSet("654321")
    flush()
    await state.whatsappOtpSubmit({ preventDefault: () => {} } as SubmitEvent)
    flush()
    await state.whatsappOtpSubmit({ preventDefault: () => {} } as SubmitEvent)

    flush()
    expect(verifyCount).toBe(1)
    expect(state.code.get()).toBe("654321")
    expect(state.whatsappOtpVerifyRetryCountdown()).toBeGreaterThan(0)
    expect(state.whatsappOtpVerifyAllowed()).toBe(false)
    expect(state.errorMessage()).toBe("Too many attempts. Try again in a moment.")
  })

  test("moves the dedicated invalid recovery-token error to the invalid-link screen", async () => {
    const [route] = createSignal<LoginScreen>("recovery-reset")
    const state = stateCreate(route, "ready", undefined, "success", {
      recoveryComplete: async () =>
        resultErrorCodedCreate("loginRecoveryComplete", "The recovery token is invalid.", "passwords.invalid"),
    })
    await flushEffects()

    flush()
    state.newPassword.set("Recovered Horse 12")
    flush()
    state.confirmPassword.set("Recovered Horse 12")
    flush()
    await state.recoveryResetSubmit({ preventDefault: () => {} } as SubmitEvent)

    flush()
    expect(state.recoveryResetStep()).toBe("invalid-link")
    expect(state.errorMessage()).toBe("This password reset link is invalid or has expired.")
    expect(state.newPassword.get()).toBe("")
    expect(state.confirmPassword.get()).toBe("")
  })

  test("keeps password policy rejection on the reset form with its actionable error", async () => {
    const [route] = createSignal<LoginScreen>("recovery-reset")
    const state = stateCreate(route, "ready", undefined, "success", {
      recoveryComplete: async () =>
        resultErrorCodedCreate(
          "loginRecoveryComplete",
          "Backend policy rejection detail.",
          "passwords.policy-rejected",
        ),
    })
    await flushEffects()

    flush()
    state.newPassword.set("short password")
    flush()
    state.confirmPassword.set("short password")
    flush()
    await state.recoveryResetSubmit({ preventDefault: () => {} } as SubmitEvent)

    flush()
    expect(state.recoveryResetStep()).toBe("ready")
    expect(state.errorMessage()).toBe(englishCatalog["login.recovery.policyRejected"])
    expect(state.newPassword.get()).toBe("short password")
    expect(state.confirmPassword.get()).toBe("short password")
  })

  test("keeps unrelated HTTP 409 errors on the reset form with their actionable error", async () => {
    const conflict = resultErrorCodedCreate(
      "loginRecoveryComplete",
      "This recovery request cannot be completed right now.",
      "platform.conflict",
    )
    conflict.statusCode = 409
    const [route] = createSignal<LoginScreen>("recovery-reset")
    const state = stateCreate(route, "ready", undefined, "success", {
      recoveryComplete: async () => conflict,
    })
    await flushEffects()

    flush()
    state.newPassword.set("Recovered Horse 12")
    flush()
    state.confirmPassword.set("Recovered Horse 12")
    flush()
    await state.recoveryResetSubmit({ preventDefault: () => {} } as SubmitEvent)

    flush()
    expect(state.recoveryResetStep()).toBe("ready")
    expect(state.errorMessage()).toBe("This recovery request cannot be completed right now.")
    expect(state.newPassword.get()).toBe("Recovered Horse 12")
    expect(state.confirmPassword.get()).toBe("Recovered Horse 12")
  })

  test("refreshes WhatsApp availability when returning to the method chooser", async () => {
    const [route] = createSignal<LoginScreen>("password")
    let available = true
    let discoveryCount = 0
    const state = stateCreate(route, "ready", undefined, "success", {
      discover: async () => {
        discoveryCount += 1
        available = discoveryCount !== 1
        return resultCreate(demoLoginBootstrap)
      },
      whatsappOtpAvailable: () => available,
    })
    await flushEffects()

    flush()
    expect(state.methods()).toContain("whatsapp-otp")
    state.go("chooser")
    await flushEffects()
    flush()
    expect(state.methods()).not.toContain("whatsapp-otp")
    state.go("password")
    state.go("chooser")
    await flushEffects()
    flush()
    expect(state.methods()).toContain("whatsapp-otp")
  })

  test("returns direct WhatsApp routes to the chooser when policy disables an available method", async () => {
    for (const routeScreen of ["whatsapp-otp", "whatsapp-otp-code"] as const) {
      const [route] = createSignal<LoginScreen>(routeScreen)
      const navigated: string[] = []
      const state = stateCreate(
        route,
        "ready",
        undefined,
        "success",
        { whatsappOtpAvailable: () => true },
        { ...demoLoginBootstrap, policy: { ...demoLoginBootstrap.policy, allowWhatsappOtp: false } },
        (path) => navigated.push(path),
      )
      await flushEffects()

      expect(state.screen()).toBe("chooser")
      expect(navigated).toEqual(["/demo/login/chooser"])
    }
  })

  test("keeps direct WhatsApp routes usable when policy and availability allow them", async () => {
    for (const routeScreen of ["whatsapp-otp", "whatsapp-otp-code"] as const) {
      const [route] = createSignal<LoginScreen>(routeScreen)
      const navigated: string[] = []
      const state = stateCreate(
        route,
        "ready",
        undefined,
        "success",
        { whatsappOtpAvailable: () => true },
        demoLoginBootstrap,
        (path) => navigated.push(path),
      )
      await flushEffects()

      expect(state.screen()).toBe(routeScreen)
      expect(navigated).toEqual([])
    }
  })

  test("refreshes WhatsApp availability before gating a browser-history transition", async () => {
    const [route, routeSet] = createSignal<LoginScreen>("chooser")
    const navigated: string[] = []
    let available = true
    let discoveryCount = 0
    const state = stateCreate(
      route,
      "ready",
      undefined,
      "success",
      {
        discover: async () => {
          discoveryCount += 1
          available = discoveryCount !== 1
          return resultCreate(demoLoginBootstrap)
        },
        whatsappOtpAvailable: () => available,
      },
      demoLoginBootstrap,
      (path) => navigated.push(path),
    )
    await flushEffects()

    flush()
    routeSet("whatsapp-otp")
    await flushEffects()
    flush()
    expect(discoveryCount).toBe(1)
    expect(state.screen()).toBe("chooser")
    expect(navigated).toEqual(["/demo/login/chooser"])

    routeSet("chooser")
    await flushEffects()
    flush()
    routeSet("whatsapp-otp")
    await flushEffects()
    flush()
    expect(discoveryCount).toBe(2)
    expect(state.screen()).toBe("whatsapp-otp")
    expect(navigated).toEqual(["/demo/login/chooser"])
  })
})

type SignInResult = Awaited<ReturnType<LoginAdapter["passwordLogin"]>>

// Each call returns the next scripted outcome; the last one repeats. Models a forced rotation that is
// followed by a normal sign-in with the new password.
const signInSequence = (...results: readonly SignInResult[]): LoginAdapter["passwordLogin"] => {
  let call = 0
  return async () => {
    const result = results[Math.min(call, results.length - 1)]
    call += 1
    if (result === undefined) throw new Error("signInSequence requires at least one outcome")
    return result
  }
}

const submitForcedChange = async (state: ReturnType<typeof stateCreate>, newPassword: string) => {
  flush()
  state.identifier.set("alex@acme.example")
  flush()
  state.password.set("old-password")
  flush()
  await state.passwordSubmit({ preventDefault: () => {} } as SubmitEvent)
  flush()
  state.password.set("old-password")
  state.newPassword.set(newPassword)
  state.confirmPassword.set(newPassword)
  flush()
  await state.passwordChangeSubmit({ preventDefault: () => {} } as SubmitEvent)
  flush()
}

describe("loginPageStateCreate item-26 polish", () => {
  test("routes a forced password change to the change-required screen instead of resuming", async () => {
    const [route] = createSignal<LoginScreen>("password")
    const navigated: string[] = []
    const resumed: string[] = []
    const state = stateCreate(
      route,
      "ready",
      () => resumed.push("resumed"),
      "success",
      {
        passwordLogin: async () => resultCreate({ passwordChangeRequired: true as const, userId: "user-1" }),
      },
      demoLoginBootstrap,
      (path) => navigated.push(path),
    )
    await flushEffects()

    flush()
    state.identifier.set("alex@acme.example")
    flush()
    state.password.set("old-password")
    flush()
    await state.passwordSubmit({ preventDefault: () => {} } as SubmitEvent)

    flush()
    expect(state.screen()).toBe("password-change-required")
    expect(navigated).toEqual(["/demo/login/password/change-required"])
    expect(resumed).toEqual([])
  })

  test("continues to the pending MFA challenge after completing a forced password change", async () => {
    const [route] = createSignal<LoginScreen>("password")
    const navigated: string[] = []
    const resumed: string[] = []
    const loginChallengeToken = `c${"h".repeat(42)}`
    const state = stateCreate(
      route,
      "ready",
      () => resumed.push("resumed"),
      "success",
      {
        passwordLogin: signInSequence(
          resultCreate({ passwordChangeRequired: true as const, userId: "user-1" }),
          resultCreate({
            challenge: {
              challenge: {
                expiresAt: 2,
                id: "challenge-1",
                purpose: "login" as const,
                requiredAssurance: "multi_factor" as const,
              },
              token: loginChallengeToken,
            },
            userId: "user-1",
          }),
        ),
      },
      demoLoginBootstrap,
      (path) => navigated.push(path),
    )
    await flushEffects()

    flush()
    state.identifier.set("alex@acme.example")
    flush()
    state.password.set("old-password")
    flush()
    await state.passwordSubmit({ preventDefault: () => {} } as SubmitEvent)
    flush()
    expect(state.screen()).toBe("password-change-required")

    state.password.set("old-password")
    flush()
    state.newPassword.set("new-password-1")
    flush()
    state.confirmPassword.set("new-password-1")
    flush()
    await state.passwordChangeSubmit({ preventDefault: () => {} } as SubmitEvent)

    flush()
    expect(state.screen()).toBe("mfa")
    expect(navigated.at(-1)).toBe("/demo/login/mfa")
    expect(resumed).toEqual([])
  })

  test("resumes the interaction after a forced password change with no pending challenge", async () => {
    const [route] = createSignal<LoginScreen>("password")
    const resumed: string[] = []
    const state = stateCreate(
      route,
      "ready",
      () => resumed.push("resumed"),
      "success",
      {
        passwordLogin: signInSequence(
          resultCreate({ passwordChangeRequired: true as const, userId: "user-1" }),
          resultCreate({ userId: "user-1" }),
        ),
      },
      demoLoginBootstrap,
    )
    await flushEffects()

    flush()
    state.identifier.set("alex@acme.example")
    flush()
    state.password.set("old-password")
    flush()
    await state.passwordSubmit({ preventDefault: () => {} } as SubmitEvent)
    flush()
    expect(state.screen()).toBe("password-change-required")

    state.password.set("old-password")
    flush()
    state.newPassword.set("new-password-1")
    flush()
    state.confirmPassword.set("new-password-1")
    flush()
    await state.passwordChangeSubmit({ preventDefault: () => {} } as SubmitEvent)

    flush()
    expect(resumed).toEqual(["resumed"])
  })

  test("rotates the password for the outcome's user, then signs in again with the new password", async () => {
    const [route] = createSignal<LoginScreen>("password")
    const resumed: string[] = []
    const rotations: string[][] = []
    const logins: string[][] = []
    const state = stateCreate(
      route,
      "ready",
      () => resumed.push("resumed"),
      "success",
      {
        passwordChange: async (userId, currentPassword, newPassword) => {
          rotations.push([userId, currentPassword, newPassword])
          return resultCreate({ changed: true as const })
        },
        passwordLogin: async (identifier, password) => {
          logins.push([identifier, password])
          return logins.length === 1
            ? resultCreate({ passwordChangeRequired: true as const, userId: "user-1" })
            : resultCreate({ userId: "user-1" })
        },
      },
      demoLoginBootstrap,
    )
    await flushEffects()

    await submitForcedChange(state, "new-password-1")

    expect(rotations).toEqual([["user-1", "old-password", "new-password-1"]])
    expect(logins).toEqual([
      ["alex@acme.example", "old-password"],
      ["alex@acme.example", "new-password-1"],
    ])
    expect(resumed).toEqual(["resumed"])
  })

  test("keeps the typed password after a failed sign-in attempt", async () => {
    const [route] = createSignal<LoginScreen>("password")
    const state = stateCreate(route, "ready", undefined, "success", {
      passwordLogin: async () => resultErrorCodedCreate("loginPasswordLogin", "Incorrect", "passwords.unauthorized"),
    })
    await flushEffects()

    flush()
    state.identifier.set("alex@acme.example")
    state.password.set("wrong-password")
    flush()
    await state.passwordSubmit({ preventDefault: () => {} } as SubmitEvent)
    flush()

    expect(state.password.get()).toBe("wrong-password")
    expect(state.errorMessage()).toBe(englishCatalog["login.error.credentialsInvalid"])
  })

  test("validates a rotated password against the fetched realm minimum length", async () => {
    const [route] = createSignal<LoginScreen>("password")
    const rotations: string[][] = []
    const state = stateCreate(
      route,
      "ready",
      undefined,
      "success",
      {
        passwordChange: async (...args) => {
          rotations.push([...args])
          return resultCreate({ changed: true as const })
        },
        passwordLogin: signInSequence(resultCreate({ passwordChangeRequired: true as const, userId: "user-1" })),
        passwordPolicy: async () => resultCreate({ ...passwordPolicyDefaults, minimumLength: 16 }),
      },
      demoLoginBootstrap,
    )
    await flushEffects()

    await submitForcedChange(state, "fourteen-chars")

    expect(state.validationMessage()).toBe("The password must contain at least 16 characters.")
    expect(rotations).toEqual([])
  })

  test("falls back to the server default minimum length when the policy cannot be fetched", async () => {
    const [route] = createSignal<LoginScreen>("password")
    const rotations: string[][] = []
    const state = stateCreate(
      route,
      "ready",
      undefined,
      "success",
      {
        passwordChange: async (...args) => {
          rotations.push([...args])
          return resultCreate({ changed: true as const })
        },
        passwordLogin: signInSequence(resultCreate({ passwordChangeRequired: true as const, userId: "user-1" })),
        passwordPolicy: async () => resultErrorCodedCreate("loginPasswordPolicy", "unavailable", "platform.internal"),
      },
      demoLoginBootstrap,
    )
    await flushEffects()

    await submitForcedChange(state, "eleven-char")

    expect(state.validationMessage()).toBe("The password must contain at least 12 characters.")
    expect(rotations).toEqual([])
  })

  test("returns a direct register route to the chooser when the policy forbids registration", async () => {
    const [route] = createSignal<LoginScreen>("register")
    const navigated: string[] = []
    const state = stateCreate(
      route,
      "ready",
      undefined,
      "success",
      {},
      { ...demoLoginBootstrap, policy: { ...demoLoginBootstrap.policy, allowRegistration: false } },
      (path) => navigated.push(path),
    )
    await flushEffects()

    flush()
    expect(state.screen()).toBe("chooser")
    expect(navigated).toEqual(["/demo/login/chooser"])
  })

  test("keeps the direct register route usable when the policy allows registration", async () => {
    const [route] = createSignal<LoginScreen>("register")
    const navigated: string[] = []
    const state = stateCreate(route, "ready", undefined, "success", {}, demoLoginBootstrap, (path) =>
      navigated.push(path),
    )
    await flushEffects()

    flush()
    expect(state.screen()).toBe("register")
    expect(navigated).toEqual([])
  })

  test("drives the MFA roster and order from the discovery policy", async () => {
    const [route] = createSignal<LoginScreen>("mfa")
    const reordered = {
      ...demoLoginBootstrap,
      policy: {
        ...demoLoginBootstrap.policy,
        allowedFactors: ["passkey", "totp"] as unknown as typeof demoLoginBootstrap.policy.allowedFactors,
        preferredFactorOrder: ["passkey", "totp"] as unknown as typeof demoLoginBootstrap.policy.preferredFactorOrder,
      },
    }
    const state = stateCreate(route, "ready", undefined, "success", {}, reordered)
    await flushEffects()

    flush()
    expect(state.mfaFactors()).toEqual(["passkey", "totp", "recovery_code"])
  })

  test("drops policy-disallowed factors while keeping the recovery-code fallback", async () => {
    const [route] = createSignal<LoginScreen>("mfa")
    const restricted = {
      ...demoLoginBootstrap,
      policy: {
        ...demoLoginBootstrap.policy,
        allowedFactors: ["totp"] as unknown as typeof demoLoginBootstrap.policy.allowedFactors,
        preferredFactorOrder: ["totp", "email_otp"] as unknown as typeof demoLoginBootstrap.policy.preferredFactorOrder,
      },
    }
    const state = stateCreate(route, "ready", undefined, "success", {}, restricted)
    await flushEffects()

    flush()
    expect(state.mfaFactors()).toEqual(["totp", "recovery_code"])
  })

  test("keeps the default policy roster with the recovery-code fallback", async () => {
    const [route] = createSignal<LoginScreen>("mfa")
    const state = stateCreate(route)
    await flushEffects()

    flush()
    expect(state.mfaFactors()).toEqual(["passkey", "totp", "email_otp", "recovery_code"])
  })

  test("navigates to the enrollment screen on an enrollment challenge and lists only enrollable factors", async () => {
    const [route] = createSignal<LoginScreen>("password")
    const navigated: string[] = []
    const resumed: string[] = []
    const state = stateCreate(
      route,
      "ready",
      () => resumed.push("resumed"),
      "success",
      {
        passwordLogin: async () =>
          resultCreate({
            challenge: {
              challenge: {
                availableFactors: ["totp" as const, "passkey" as const],
                expiresAt: 2,
                factor: "totp" as const,
                id: "challenge-1",
                purpose: "enroll" as const,
                requiredAssurance: "multi_factor" as const,
              },
              token: "e".repeat(43),
            },
            userId: "user-1",
          }),
      },
      demoLoginBootstrap,
      (path) => navigated.push(path),
    )
    await flushEffects()

    flush()
    state.identifier.set("alex@acme.example")
    flush()
    state.password.set("correct-horse")
    flush()
    await state.passwordSubmit({ preventDefault: () => {} } as SubmitEvent)

    flush()
    expect(state.screen()).toBe("mfa-enroll")
    expect(navigated).toEqual(["/demo/login/mfa/enroll"])
    expect(resumed).toEqual([])
    expect(state.mfaEnrollmentForced()).toBe(true)
    // Passkey setup has no challenge-token transport and recovery codes are not a setup method.
    expect(state.mfaFactors()).toEqual(["totp"])
  })

  test("a regular MFA challenge keeps the verification screen and the full roster", async () => {
    const [route] = createSignal<LoginScreen>("password")
    const navigated: string[] = []
    const state = stateCreate(
      route,
      "ready",
      undefined,
      "success",
      {
        passwordLogin: async () =>
          resultCreate({
            challenge: {
              challenge: {
                expiresAt: 2,
                factor: "totp" as const,
                id: "challenge-1",
                purpose: "login" as const,
                requiredAssurance: "multi_factor" as const,
              },
              token: "l".repeat(43),
            },
            userId: "user-1",
          }),
      },
      demoLoginBootstrap,
      (path) => navigated.push(path),
    )
    await flushEffects()

    flush()
    state.identifier.set("alex@acme.example")
    flush()
    state.password.set("correct-horse")
    flush()
    await state.passwordSubmit({ preventDefault: () => {} } as SubmitEvent)

    flush()
    expect(navigated).toEqual(["/demo/login/mfa"])
    expect(state.mfaEnrollmentForced()).toBe(false)
    expect(state.mfaFactors()).toContain("recovery_code")
  })

  test("a redirect-seeded enrollment route lists only authenticator setup", async () => {
    const [route] = createSignal<LoginScreen>("mfa-enroll")
    const state = stateCreate(route, "ready", undefined, "success", {}, demoLoginBootstrap, undefined, undefined, () =>
      "s".repeat(43),
    )
    await flushEffects()

    flush()
    expect(state.mfaEnrollmentForced()).toBe(true)
    expect(state.mfaFactors()).toEqual(["totp"])
  })

  test("renders the localized enrollment-required message when the server still refuses", async () => {
    const [route] = createSignal<LoginScreen>("password")
    const state = stateCreate(route, "ready", undefined, "success", {
      passwordLogin: async () =>
        resultErrorCodedCreate(
          "loginPasswordLogin",
          "No permitted MFA factor is currently enrolled.",
          "mfa.enrollment-required",
        ),
    })
    await flushEffects()

    flush()
    state.identifier.set("alex@acme.example")
    flush()
    state.password.set("correct-horse")
    flush()
    await state.passwordSubmit({ preventDefault: () => {} } as SubmitEvent)

    flush()
    expect(state.errorMessage()).toBe(
      "Your organization requires 2-step verification, but no method you can use is available. Contact your administrator.",
    )
  })

  test("renders a mapped catalog message for a stable server error code", async () => {
    const [route] = createSignal<LoginScreen>("password")
    const state = stateCreate(route, "ready", undefined, "success", {
      passwordLogin: async () =>
        resultErrorCodedCreate("loginPasswordLogin", "The server refused the password.", "passwords.policy-rejected"),
    })
    await flushEffects()

    flush()
    state.identifier.set("alex@acme.example")
    flush()
    state.password.set("weak")
    flush()
    await state.passwordSubmit({ preventDefault: () => {} } as SubmitEvent)

    flush()
    expect(state.errorMessage()).toBe("Choose a password that meets the requirements.")
  })

  test("renders the localized invalid-code message when email code verification is refused", async () => {
    const [route, routeSet] = createSignal<LoginScreen>("email-otp")
    const state = stateCreate(route, "ready", undefined, "success", {
      emailOtpVerify: async () =>
        resultErrorCodedCreate("loginEmailOtpVerify", "The email OTP code is invalid.", "email-otp.invalid"),
    })
    await flushEffects()

    flush()
    state.email.set("alex@acme.example")
    flush()
    await state.emailOtpSubmit({ preventDefault: () => {} } as SubmitEvent)
    flush()
    routeSet("email-otp-code")
    flush()
    state.code.set("123456")
    flush()
    await state.emailOtpSubmit({ preventDefault: () => {} } as SubmitEvent)

    flush()
    expect(state.errorMessage()).toBe("The code is incorrect or has expired.")
  })

  test("keeps the raw server message for error codes without a catalog mapping", async () => {
    const [route] = createSignal<LoginScreen>("password")
    const state = stateCreate(route, "ready", undefined, "success", {
      passwordLogin: async () =>
        resultErrorCodedCreate("loginPasswordLogin", "The session request failed.", "sessions.invalid"),
    })
    await flushEffects()

    flush()
    state.identifier.set("alex@acme.example")
    flush()
    state.password.set("demo-password")
    flush()
    await state.passwordSubmit({ preventDefault: () => {} } as SubmitEvent)

    flush()
    expect(state.errorMessage()).toBe("The session request failed.")
  })
})

describe("loginPageStateCreate second-factor choices", () => {
  const rememberedAccount = (authenticationMethod: LoginRecentAccount["authenticationMethod"]): LoginRecentAccount => ({
    authenticationMethod,
    identifier: "alex@acme.example",
    lastUsedAt: 10,
    sessionId: `session-${authenticationMethod}`,
  })

  test("offers no remembered accounts when the request needs a fresh sign-in", async () => {
    const [route] = createSignal<LoginScreen>("chooser")
    const state = stateCreate(route, "ready", undefined, "success", {
      interactionSignInRequired: async () => resultCreate(true),
      recentAccounts: async () => resultCreate([rememberedAccount("password")]),
    })
    await flushEffects()
    await flushEffects()

    expect(state.recentAccounts()).toEqual([])
  })

  test("offers no remembered accounts while the answer about a fresh sign-in is open", async () => {
    const [route] = createSignal<LoginScreen>("chooser")
    const answer = Promise.withResolvers<Result<boolean>>()
    const state = stateCreate(route, "ready", undefined, "success", {
      interactionSignInRequired: () => answer.promise,
      recentAccounts: async () => resultCreate([rememberedAccount("password")]),
    })
    await flushEffects()
    await flushEffects()
    expect(state.recentAccounts()).toEqual([])

    answer.resolve(resultCreate(false))
    await flushEffects()
    expect(state.recentAccounts()).toHaveLength(1)
  })

  test("offers no remembered accounts when the answer about a fresh sign-in fails", async () => {
    const [route] = createSignal<LoginScreen>("chooser")
    const state = stateCreate(route, "ready", undefined, "success", {
      interactionSignInRequired: async () =>
        resultErrorCodedCreate("loginInteractionSignInRequired", "The request failed.", "platform.unreachable"),
      recentAccounts: async () => resultCreate([rememberedAccount("password")]),
    })
    await flushEffects()
    await flushEffects()

    expect(state.recentAccounts()).toEqual([])
  })

  test("ignores an outdated answer about a fresh sign-in", async () => {
    const [route] = createSignal<LoginScreen>("chooser")
    const outdated = Promise.withResolvers<Result<boolean>>()
    let asked = 0
    const state = stateCreate(route, "ready", undefined, "success", {
      interactionSignInRequired: () => (++asked === 1 ? outdated.promise : Promise.resolve(resultCreate(true))),
      recentAccounts: async () => resultCreate([rememberedAccount("password")]),
    })
    await flushEffects()
    await flushEffects()
    state.load()
    await settle()
    expect(asked).toBe(2)

    outdated.resolve(resultCreate(false))
    await flushEffects()
    expect(state.recentAccounts()).toEqual([])
  })

  test("going back to the chooser forgets the typed password before another account is chosen", async () => {
    const [route, setRoute] = createSignal<LoginScreen>("password")
    const state = stateCreate(route, "ready", undefined, "success", {
      recentAccountResume: async () =>
        resultErrorCodedCreate("loginRecentResume", "The session ended.", "sessions.invalid"),
    })
    await flushEffects()
    state.identifier.set("first@acme.example")
    state.password.set("first password")
    flush()

    state.go("chooser")
    flush()
    setRoute("chooser")
    await state.recentAccountSelect(rememberedAccount("password"))
    flush()

    expect(state.screen()).toBe("password")
    expect(state.identifier.get()).toBe("alex@acme.example")
    expect(state.password.get()).toBe("")
  })

  test("history leaving a second factor forgets its password, code and challenge", async () => {
    for (const left of ["password", "chooser"] as const) {
      const [route, setRoute] = createSignal<LoginScreen>("mfa-totp")
      const state = seeded("mfa-totp", {}, [], "c".repeat(43), route)
      await flushEffects()
      state.password.set("first password")
      state.code.set("123456")
      flush()

      setRoute(left)
      await flushEffects()

      expect([state.password.get(), state.code.get(), state.challengeToken.get()]).toEqual(["", "", ""])
      setRoute("mfa-totp")
      await flushEffects()
      expect(state.mfaChallengeLost()).toBe(true)
      for (const cleanup of cleanups.splice(0)) cleanup()
    }
  })

  test("history within the second factor keeps its challenge", async () => {
    const [route, setRoute] = createSignal<LoginScreen>("mfa-totp")
    const state = seeded("mfa-totp", {}, [], "c".repeat(43), route)
    await flushEffects()

    setRoute("mfa")
    await flushEffects()

    expect(state.challengeToken.get()).toBe("c".repeat(43))
  })

  const seeded = (
    route: LoginScreen,
    adapter: Partial<LoginAdapter>,
    navigated: string[] = [],
    token: string | undefined = "s".repeat(43),
    screen: () => LoginScreen = createSignal<LoginScreen>(route)[0],
  ) => {
    return stateCreate(
      screen,
      "ready",
      undefined,
      "success",
      adapter,
      demoLoginBootstrap,
      (path) => navigated.push(path),
      undefined,
      () => token,
      true,
    )
  }
  const settle = async () => {
    await flushEffects()
    await flushEffects()
  }

  test("lists exactly the factors the server reports for a redirect-seeded challenge", async () => {
    const state = seeded("mfa", {
      mfaChallengeFactors: async () => resultCreate(["passkey", "totp", "recovery_code"] as const),
    })
    await settle()

    expect(state.mfaMode()).toBe("select")
    expect(state.mfaFactors()).toEqual(["passkey", "totp", "recovery_code"])
    expect(state.screen()).toBe("mfa")
  })

  test("goes straight to the only factor and restarts sign-in when going back from it", async () => {
    const navigated: string[] = []
    const state = seeded("mfa", { mfaChallengeFactors: async () => resultCreate(["totp"] as const) }, navigated)
    await settle()

    expect(state.screen()).toBe("mfa-totp")
    expect(state.mfaSingleFactor()).toBe(true)
    state.mfaBack()
    flush()
    expect(state.screen()).toBe("chooser")
    expect(navigated).toEqual(["/demo/login/mfa/totp", "/demo/login/chooser"])
  })

  test("explains that no factor is usable", async () => {
    const state = seeded("mfa", { mfaChallengeFactors: async () => resultCreate([] as const) })
    await settle()

    expect(state.mfaMode()).toBe("none")
    state.mfaRestart()
    flush()
    expect(state.screen()).toBe("chooser")
  })

  test("does not offer a passkey the browser cannot use", async () => {
    const state = seeded("mfa", {
      mfaChallengeFactors: async () => resultCreate(["passkey", "totp", "recovery_code"] as const),
      passkeySupported: () => false,
    })
    await settle()

    expect(state.mfaFactors()).toEqual(["totp", "recovery_code"])
    expect(state.screen()).toBe("mfa")
  })

  test("goes to the other factor when the passkey beside it cannot be used", async () => {
    const state = seeded("mfa", {
      mfaChallengeFactors: async () => resultCreate(["passkey", "totp"] as const),
      passkeySupported: () => false,
    })
    await settle()

    expect(state.screen()).toBe("mfa-totp")
  })

  test("explains that the only factor is a passkey this browser cannot use", async () => {
    const state = seeded("mfa", {
      mfaChallengeFactors: async () => resultCreate(["passkey"] as const),
      passkeySupported: () => false,
    })
    await settle()

    expect(state.screen()).toBe("mfa")
    expect(state.mfaMode()).toBe("passkey-unsupported")
    state.mfaRestart()
    flush()
    expect(state.screen()).toBe("chooser")
  })

  test("reports an expired challenge", async () => {
    const state = seeded("mfa", {
      mfaChallengeFactors: async () =>
        resultErrorCodedCreate("loginMfaChallengeFactors", "The MFA challenge is invalid.", "mfa.invalid"),
    })
    await settle()

    expect(state.mfaMode()).toBe("expired")
  })

  test("offers a retry when the factors cannot be read", async () => {
    let reads = 0
    const state = seeded("mfa", {
      mfaChallengeFactors: async () =>
        ++reads === 1
          ? resultErrorCodedCreate("loginMfaChallengeFactors", "The request failed.", "mfa.read-failed")
          : resultCreate(["totp", "recovery_code"] as const),
    })
    await settle()

    expect(state.mfaMode()).toBe("unavailable")
    state.mfaOptionsRetry()
    await settle()
    expect(state.mfaMode()).toBe("select")
    expect(state.mfaFactors()).toEqual(["totp", "recovery_code"])
  })

  test("a reload that lost the challenge token offers to start sign-in again", async () => {
    for (const route of ["mfa", "mfa-totp", "mfa-recovery-code", "mfa-email-otp-code", "mfa-passkey"] as const) {
      const state = seeded(route, {}, [], "")
      await settle()

      expect(state.mfaChallengeLost()).toBe(true)
      state.mfaRestart()
      flush()
      expect(state.screen()).toBe("chooser")
      expect(state.mfaChallengeLost()).toBe(false)
      for (const cleanup of cleanups.splice(0)) cleanup()
    }
  })
})
