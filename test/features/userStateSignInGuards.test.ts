import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { eq } from "drizzle-orm"
import { externalIdentityUnlink } from "../../src/features/externalIdentities/actions/externalIdentityUnlink.js"
import { mfaChallengeComplete } from "../../src/features/mfa/actions/mfaChallengeComplete.js"
import { mfaEnrollmentChallengeTotpConfirm } from "../../src/features/mfa/actions/mfaEnrollmentChallengeTotpConfirm.js"
import { mfaEnrollmentChallengeTotpStart } from "../../src/features/mfa/actions/mfaEnrollmentChallengeTotpStart.js"
import { mfaLoginChallengeStart } from "../../src/features/mfa/actions/mfaLoginChallengeStart.js"
import { mfaPolicySet } from "../../src/features/mfa/actions/mfaPolicySet.js"
import { mfaRecoveryCodesGenerate } from "../../src/features/mfa/actions/mfaRecoveryCodesGenerate.js"
import { mfaRecoveryCodeVerify } from "../../src/features/mfa/actions/mfaRecoveryCodeVerify.js"
import { mfaStepUpComplete } from "../../src/features/mfa/actions/mfaStepUpComplete.js"
import { mfaStepUpStart } from "../../src/features/mfa/actions/mfaStepUpStart.js"
import { mfaTotpEnrollmentConfirm } from "../../src/features/mfa/actions/mfaTotpEnrollmentConfirm.js"
import { mfaTotpEnrollmentRemove } from "../../src/features/mfa/actions/mfaTotpEnrollmentRemove.js"
import { mfaTotpEnrollmentStart } from "../../src/features/mfa/actions/mfaTotpEnrollmentStart.js"
import { mfaTotpVerify } from "../../src/features/mfa/actions/mfaTotpVerify.js"
import { mfaTotpCodeCreate } from "../../src/features/mfa/domain/mfaTotpCodeCreate.js"
import { mfaRecoveryCodeTable } from "../../src/features/mfa/persistence/mfaRecoveryCodeTable.js"
import { passwordEmailVerify } from "../../src/features/passwords/actions/passwordEmailVerify.js"
import { passwordLogin } from "../../src/features/passwords/actions/passwordLogin.js"
import { passwordRegister } from "../../src/features/passwords/actions/passwordRegister.js"
import { realmCreate } from "../../src/features/realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../../src/features/realms/domain/realmSystemContextCreate.js"
import { realmTenantContextCreate } from "../../src/features/realms/domain/realmTenantContextCreate.js"
import { sessionAuthenticate } from "../../src/features/sessions/actions/sessionAuthenticate.js"
import { sessionPasswordCreate } from "../../src/features/sessions/actions/sessionPasswordCreate.js"
import { sessionTable } from "../../src/features/sessions/persistence/sessionTable.js"
import { userEmailAddressAddVerify } from "../../src/features/users/actions/userEmailAddressAddVerify.js"
import { userLifecycleSet } from "../../src/features/users/actions/userLifecycleSet.js"
import { userTable } from "../../src/features/users/persistence/userTable.js"
import { type StorageDatabase, storageDatabaseOpen } from "../../src/platform/storage/storageDatabaseOpen.js"
import { platformTestkitCreate } from "../../src/platform/testkit/platformTestkitCreate.js"

const password = "Correct Horse 12"
const encryptionSecret = "user-state-mfa-secret"

async function withScenario(operation: (scenario: ReturnType<typeof scenarioCreate>) => void) {
  const directory = await mkdtemp(join(tmpdir(), "authworks-user-state-mfa-"))
  const testkit = platformTestkitCreate()
  const opened = storageDatabaseOpen(join(directory, "authworks.sqlite"), testkit.runtime)
  if (!opened.success) throw new Error(opened.errorMessage)
  try {
    operation(scenarioCreate(opened.data, testkit))
  } finally {
    opened.data.close()
    await rm(directory, { force: true, recursive: true })
  }
}

function resultData<T>(result: { success: true; data: T } | { success: false; errorMessage: string }): T {
  if (!result.success) throw new Error(result.errorMessage)
  return result.data
}

/** One registered user with a verified email who can sign in with a password. */
function scenarioCreate(database: StorageDatabase, testkit: ReturnType<typeof platformTestkitCreate>) {
  const runtime = testkit.runtime
  const system = realmSystemContextCreate()
  const realmId = resultData(
    realmCreate({ context: system, database, input: { domain: "mfa-state.example.com", name: "State" } }),
  ).realm.id
  const context = realmTenantContextCreate(realmId, "anonymous")
  let verification = ""
  resultData(
    passwordRegister({
      context,
      database,
      input: { email: "member@example.com", password, profile: {}, userName: "member" },
      realmId,
      onVerificationToken: (delivery) => {
        verification = delivery.token
      },
    }),
  )
  const userId = resultData(passwordEmailVerify({ context, database, input: { token: verification }, realmId })).user.id

  const passwordSignIn = (value = password) =>
    passwordLogin({
      context,
      database,
      input: { identifier: "member", password: value },
      realmId,
      runtime,
      sessionCreate: sessionPasswordCreate(),
    })

  function totpCodeCreate(secret: string) {
    testkit.advance(30_000)
    return resultData(mfaTotpCodeCreate(secret, Math.floor(runtime.now() / 30_000)))
  }

  function totpEnroll() {
    const started = resultData(mfaTotpEnrollmentStart({ database, encryptionSecret, realmId, runtime, userId }))
    resultData(
      mfaTotpEnrollmentConfirm({
        database,
        encryptionSecret,
        input: { code: totpCodeCreate(started.secret), enrollmentId: started.enrollment.id },
        realmId,
        runtime,
        userId,
      }),
    )
    const codes = resultData(mfaRecoveryCodesGenerate({ database, realmId, runtime, userId })).codes
    return { codes, enrollmentId: started.enrollment.id, secret: started.secret }
  }

  return {
    database,
    passwordSignIn,
    realmId,
    runtime,
    testkit,
    totpCodeCreate,
    totpEnroll,
    userId,
    lockByFailures() {
      for (let attempt = 0; attempt < 5; attempt += 1) passwordSignIn("Wrong Horse 12")
    },
    stateSet(state: "active" | "inactive" | "locked" | "suspended") {
      resultData(userLifecycleSet({ context: system, database, input: { state }, realmId, runtime, userId }))
    },
    challengeGet() {
      const challenge = resultData(passwordSignIn()).challenge
      if (challenge === undefined) throw new Error("No MFA challenge")
      return challenge.token
    },
    challengeComplete: (token: string, code: string) =>
      mfaChallengeComplete({ database, encryptionSecret, input: { code, token }, realmId, runtime }),
    recoveryCodesUsed: () =>
      database.db
        .select()
        .from(mfaRecoveryCodeTable)
        .all()
        .filter((code) => code.consumedAt !== null).length,
    sessionCount: () => database.db.select().from(sessionTable).all().length,
  }
}

type Scenario = ReturnType<typeof scenarioCreate>

const blockedStates: Record<string, (scenario: Scenario) => void> = {
  "locked by an administrator": (scenario) => scenario.stateSet("locked"),
  "locked out automatically": (scenario) => scenario.lockByFailures(),
  suspended: (scenario) => scenario.stateSet("suspended"),
  inactive: (scenario) => scenario.stateSet("inactive"),
  deleted: (scenario) => {
    scenario.database.db
      .update(userTable)
      .set({ state: "deleted", deletedAt: scenario.runtime.now() })
      .where(eq(userTable.id, scenario.userId))
      .run()
  },
}

// A block set by an administrator also consumes the open challenges, so they are gone before the state is read.
const administratorBlocks = new Set(["locked by an administrator", "suspended", "inactive"])

for (const [name, block] of Object.entries(blockedStates)) {
  const refusal = { success: false, code: administratorBlocks.has(name) ? "mfa.invalid" : "mfa.unauthorized" }
  test(`a user who becomes ${name} during sign-in gets no session and keeps the recovery code`, async () => {
    await withScenario((scenario) => {
      const enrolled = scenario.totpEnroll()
      const challenge = scenario.challengeGet()
      block(scenario)
      for (const code of [enrolled.codes[0] ?? "", scenario.totpCodeCreate(enrolled.secret)]) {
        expect(scenario.challengeComplete(challenge, code)).toMatchObject(refusal)
      }
      expect(scenario.recoveryCodesUsed()).toBe(0)
      expect(scenario.sessionCount()).toBe(0)
    })
  })

  test(`a user who becomes ${name} during required enrollment cannot finish it`, async () => {
    await withScenario((scenario) => {
      resultData(
        mfaPolicySet({
          context: realmSystemContextCreate(),
          database: scenario.database,
          input: { lockoutDurationMs: 900_000, maxAttempts: 5, mode: "required", totpWindow: 1 },
          realmId: scenario.realmId,
          runtime: scenario.runtime,
        }),
      )
      // A sign-in by email code leaves no usable second factor, so it has to set one up.
      const { token } = resultData(
        mfaLoginChallengeStart({
          database: scenario.database,
          enrollmentAllowed: true,
          primaryAuthenticationMethod: "email_otp",
          purpose: "login",
          realmId: scenario.realmId,
          runtime: scenario.runtime,
          userId: scenario.userId,
        }),
      )
      const options = {
        database: scenario.database,
        encryptionSecret,
        realmId: scenario.realmId,
        runtime: scenario.runtime,
      }
      const started = resultData(mfaEnrollmentChallengeTotpStart({ ...options, input: { token } }))
      block(scenario)
      const confirmed = mfaEnrollmentChallengeTotpConfirm({
        ...options,
        input: { code: scenario.totpCodeCreate(started.secret), enrollmentId: started.enrollment.id, token },
      })
      expect(confirmed).toMatchObject(refusal)
      expect(scenario.sessionCount()).toBe(0)
    })
  })
}

test("a sign-in that lifts an expired automatic lockout can finish multi-factor authentication", async () => {
  await withScenario((scenario) => {
    const enrolled = scenario.totpEnroll()
    scenario.lockByFailures()
    scenario.testkit.advance(16 * 60 * 1_000)
    const completed = scenario.challengeComplete(scenario.challengeGet(), enrolled.codes[0] ?? "")
    expect(completed.success).toBe(true)
    expect(scenario.recoveryCodesUsed()).toBe(1)
  })
})

test("second-factor and recent-authentication actions are refused while an automatic lockout runs", async () => {
  await withScenario((scenario) => {
    const { database, realmId, runtime, userId } = scenario
    const signedIn = resultData(scenario.passwordSignIn()).session
    if (signedIn === undefined) throw new Error("No session")
    const enrolled = scenario.totpEnroll()
    const stepUp = resultData(mfaStepUpStart({ database, realmId, runtime, sessionId: signedIn.session.id, userId }))
    scenario.lockByFailures()
    const authenticated = resultData(sessionAuthenticate({ database, realmId, runtime, token: signedIn.token }))
    const upgraded = mfaStepUpComplete({
      database,
      encryptionSecret,
      input: { code: enrolled.codes[0] ?? "", token: stepUp.token },
      realmId,
      runtime,
      sessionToken: signedIn.token,
    })
    expect(upgraded).toMatchObject({ success: false, code: "mfa.unauthorized" })
    expect(mfaRecoveryCodeVerify({ code: enrolled.codes[1] ?? "", database, realmId, runtime, userId })).toMatchObject({
      success: false,
      code: "mfa.unauthorized",
    })
    expect(
      mfaTotpVerify({
        code: scenario.totpCodeCreate(enrolled.secret),
        database,
        encryptionSecret,
        realmId,
        runtime,
        userId,
      }),
    ).toMatchObject({ success: false, code: "mfa.unauthorized" })
    expect(mfaRecoveryCodesGenerate({ database, realmId, runtime, userId })).toMatchObject({
      success: false,
      code: "mfa.unauthorized",
    })
    expect(
      mfaTotpEnrollmentRemove({
        database,
        enrollmentId: enrolled.enrollmentId,
        realmId,
        runtime,
        sessionToken: signedIn.token,
        userId,
      }),
    ).toMatchObject({ success: false, code: "mfa.unauthorized" })
    expect(
      externalIdentityUnlink({
        database,
        externalSubject: "subject",
        providerId: "provider",
        realmId,
        runtime,
        session: authenticated.session,
        userId,
      }),
    ).toMatchObject({ success: false, code: "external-identities.unauthorized" })
    expect(
      userEmailAddressAddVerify({
        context: realmTenantContextCreate(realmId, userId),
        database,
        input: { challengeId: "challenge", token: "a".repeat(43) },
        realmId,
        runtime,
        session: authenticated.session,
        userId,
      }),
    ).toMatchObject({ success: false, code: "users.unauthorized" })
    expect(scenario.recoveryCodesUsed()).toBe(0)
  })
})

test("a TOTP enrollment started before an automatic lockout cannot be confirmed while it runs", async () => {
  await withScenario((scenario) => {
    const { database, realmId, runtime, userId } = scenario
    const started = resultData(mfaTotpEnrollmentStart({ database, encryptionSecret, realmId, runtime, userId }))
    scenario.lockByFailures()
    expect(
      mfaTotpEnrollmentConfirm({
        database,
        encryptionSecret,
        input: { code: scenario.totpCodeCreate(started.secret), enrollmentId: started.enrollment.id },
        realmId,
        runtime,
        userId,
      }),
    ).toMatchObject({ success: false, code: "mfa.unauthorized" })
  })
})
