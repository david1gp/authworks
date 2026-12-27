import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { eq } from "drizzle-orm"
import { emailOtpStart } from "../../src/features/emailOtp/actions/emailOtpStart.js"
import { emailOtpVerify } from "../../src/features/emailOtp/actions/emailOtpVerify.js"
import { passwordEmailVerify } from "../../src/features/passwords/actions/passwordEmailVerify.js"
import { passwordLogin } from "../../src/features/passwords/actions/passwordLogin.js"
import { passwordRecoveryComplete } from "../../src/features/passwords/actions/passwordRecoveryComplete.js"
import { passwordRecoveryRequest } from "../../src/features/passwords/actions/passwordRecoveryRequest.js"
import { passwordRegister } from "../../src/features/passwords/actions/passwordRegister.js"
import { realmCreate } from "../../src/features/realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../../src/features/realms/domain/realmSystemContextCreate.js"
import { realmTenantContextCreate } from "../../src/features/realms/domain/realmTenantContextCreate.js"
import { userLifecycleSet } from "../../src/features/users/actions/userLifecycleSet.js"
import { userTable } from "../../src/features/users/persistence/userTable.js"
import { whatsappOtpStart } from "../../src/features/whatsappOtp/actions/whatsappOtpStart.js"
import { whatsappOtpVerify } from "../../src/features/whatsappOtp/actions/whatsappOtpVerify.js"
import { type StorageDatabase, storageDatabaseOpen } from "../../src/platform/storage/storageDatabaseOpen.js"
import { storageUserRegistrationVerificationBackfill } from "../../src/platform/storage/storageUserRegistrationVerificationBackfill.js"
import { platformTestkitCreate } from "../../src/platform/testkit/platformTestkitCreate.js"

const methods = ["password", "email code", "WhatsApp code"] as const
type Method = (typeof methods)[number]

const email = "lockout@example.com"
const phoneNumber = "+491701234567"
const password = "Correct Horse 12"
const rateLimitSecret = "test-rate-secret"
const availability = { whatsappOtpAvailabilityGet: () => ({ data: { available: true }, success: true as const }) }

async function withScenario(operation: (scenario: ReturnType<typeof scenarioCreate>) => void) {
  const directory = await mkdtemp(join(tmpdir(), "authworks-sign-in-lockout-"))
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

/** One user with a verified email and phone number who can use all three methods. */
function scenarioCreate(database: StorageDatabase, testkit: ReturnType<typeof platformTestkitCreate>) {
  const realm = realmCreate({
    context: realmSystemContextCreate("system"),
    database,
    input: { domain: "lockout.example.com", name: "Lockout" },
  })
  if (!realm.success) throw new Error(realm.errorMessage)
  const realmId = realm.data.realm.id
  const context = realmTenantContextCreate(realmId, "anonymous")
  const runtime = testkit.runtime
  let token = ""
  const registered = passwordRegister({
    context,
    database,
    input: { email, password, profile: {}, userName: "lockout-user" },
    realmId,
    onVerificationToken: (delivery) => {
      token = delivery.token
    },
  })
  if (!registered.success) throw new Error(registered.errorMessage)
  const verified = passwordEmailVerify({ context, database, input: { token }, realmId })
  if (!verified.success) throw new Error(verified.errorMessage)
  const userId = verified.data.user.id
  database.db
    .update(userTable)
    .set({ phoneNumber, phoneNumberVerifiedAt: runtime.now() })
    .where(eq(userTable.id, userId))
    .run()

  const passwordSignIn = (value: string) =>
    passwordLogin({ context, database, input: { identifier: email, password: value }, realmId, runtime })

  /** Requests a fresh code and returns a function that submits it, or a wrong one. */
  function codeStart(method: Exclude<Method, "password">) {
    testkit.advance(61 * 1_000)
    let delivery: { challengeId: string; code: string } | undefined
    const onDelivery = (value: { challengeId: string; code: string }) => {
      delivery = value
    }
    const started =
      method === "email code"
        ? emailOtpStart({ context, database, input: { email }, onDelivery, realmId, runtime })
        : whatsappOtpStart({
            availability,
            context,
            database,
            input: { phoneNumber },
            onDelivery,
            rateLimitSecret,
            realmId,
            runtime,
          })
    if (!started.success || delivery === undefined) throw new Error(`No ${method} was delivered`)
    const { challengeId, code } = delivery
    return (correct: boolean) => {
      const input = { challengeId, code: correct ? code : code === "000000" ? "111111" : "000000" }
      return method === "email code"
        ? emailOtpVerify({ context, database, input, realmId, runtime })
        : whatsappOtpVerify({ availability, context, database, input, rateLimitSecret, realmId, runtime })
    }
  }

  const state = () => database.db.select().from(userTable).where(eq(userTable.id, userId)).get()?.state

  return {
    state,
    testkit,
    codeStart,
    passwordSignIn,
    signIn: (method: Method) => (method === "password" ? passwordSignIn(password) : codeStart(method)(true)),
    lockByFailures(method: Method) {
      if (method === "password") {
        for (let attempt = 0; attempt < 5; attempt += 1) passwordSignIn("Wrong Horse 12")
      } else {
        const submit = codeStart(method)
        for (let attempt = 0; attempt < 5; attempt += 1) submit(false)
      }
      expect(state()).toBe("locked")
    },
    lockoutExpire: () => testkit.advance(16 * 60 * 1_000),
    stateSet(value: "active" | "locked" | "suspended") {
      const changed = userLifecycleSet({
        context: realmSystemContextCreate(),
        database,
        input: { state: value },
        realmId,
        runtime,
        userId,
      })
      expect(changed.success).toBe(true)
    },
    /** The data of a user who registered before registration verification was tracked, then the upgrade. */
    registrationBackfillRun() {
      database.db
        .update(userTable)
        .set({ registrationVerificationMethod: null, registrationVerifiedAt: null })
        .where(eq(userTable.id, userId))
        .run()
      database.sqlite
        .query("DELETE FROM storage_data_migrations WHERE name = 'users_registration_verification_backfill_v1'")
        .run()
      storageUserRegistrationVerificationBackfill(database.db)
      const user = database.db.select().from(userTable).where(eq(userTable.id, userId)).get()
      expect(user?.registrationVerificationMethod).toBe("email")
    },
    recoveryStart() {
      let token = ""
      const requested = passwordRecoveryRequest({
        context,
        database,
        input: { email },
        realmId,
        runtime,
        onRecoveryToken: (delivery) => {
          token = delivery.token
        },
      })
      expect(requested.success).toBe(true)
      const input = { newPassword: "Battery Staple 34", token }
      return () => passwordRecoveryComplete({ context, database, input, realmId, runtime })
    },
    /** Writes the state directly, so that the state alone has to refuse: nothing is revoked or consumed. */
    stateWrite: (value: "deleted" | "inactive" | "initial" | "suspended") =>
      database.db
        .update(userTable)
        .set({ state: value, deletedAt: value === "deleted" ? runtime.now() : null })
        .where(eq(userTable.id, userId))
        .run(),
    stateWriteWithoutHistory: () =>
      database.db.update(userTable).set({ state: "locked" }).where(eq(userTable.id, userId)).run(),
  }
}

for (const method of methods) {
  for (const cause of methods) {
    test(`${method} sign-in works after a lockout from failed ${cause} attempts has expired`, async () => {
      await withScenario((scenario) => {
        scenario.lockByFailures(cause)
        scenario.lockoutExpire()
        expect(scenario.signIn(method).success).toBe(true)
        expect(scenario.state()).toBe("active")
        expect(scenario.signIn("password").success).toBe(true)
      })
    })

    test(`${method} sign-in is blocked while a lockout from failed ${cause} attempts is running`, async () => {
      await withScenario((scenario) => {
        scenario.lockByFailures(cause)
        expect(scenario.signIn(method).success).toBe(false)
        expect(scenario.state()).toBe("locked")
      })
    })

    test(`${method} sign-in cannot lift an administrator lock over an expired ${cause} lockout`, async () => {
      await withScenario((scenario) => {
        scenario.lockByFailures(cause)
        scenario.lockoutExpire()
        scenario.stateSet("active")
        scenario.stateSet("locked")
        expect(scenario.signIn(method).success).toBe(false)
        expect(scenario.state()).toBe("locked")
      })
    })
  }

  test(`${method} sign-in cannot lift an administrator lock`, async () => {
    await withScenario((scenario) => {
      scenario.stateSet("locked")
      expect(scenario.signIn(method).success).toBe(false)
      expect(scenario.state()).toBe("locked")
    })
  })

  test(`${method} sign-in cannot lift a lock that has no recorded cause`, async () => {
    await withScenario((scenario) => {
      scenario.stateWriteWithoutHistory()
      expect(scenario.signIn(method).success).toBe(false)
      expect(scenario.state()).toBe("locked")
    })
  })
}

test("a wrong password does not lift an administrator lock over an expired password lockout", async () => {
  await withScenario((scenario) => {
    scenario.lockByFailures("password")
    scenario.lockoutExpire()
    scenario.stateSet("active")
    scenario.stateSet("locked")
    expect(scenario.passwordSignIn("Wrong Horse 12").success).toBe(false)
    expect(scenario.state()).toBe("locked")
    scenario.lockoutExpire()
    expect(scenario.signIn("password").success).toBe(false)
  })
})

test("wrong passwords after an expired code lockout are counted and lock the user again", async () => {
  await withScenario((scenario) => {
    scenario.lockByFailures("email code")
    scenario.lockoutExpire()
    for (let attempt = 0; attempt < 5; attempt += 1) scenario.passwordSignIn("Wrong Horse 12")
    expect(scenario.state()).toBe("locked")
    expect(scenario.signIn("email code").success).toBe(false)
  })
})

const attemptsAfterBackfill = {
  "a correct password": (scenario: ReturnType<typeof scenarioCreate>) => scenario.signIn("password"),
  "a wrong password": (scenario: ReturnType<typeof scenarioCreate>) => scenario.passwordSignIn("Wrong Horse 12"),
  "an email code": (scenario: ReturnType<typeof scenarioCreate>) => scenario.signIn("email code"),
  "a WhatsApp code": (scenario: ReturnType<typeof scenarioCreate>) => scenario.signIn("WhatsApp code"),
}

for (const [name, attempt] of Object.entries(attemptsAfterBackfill)) {
  test(`${name} cannot lift an administrator lock over an expired lockout after the backfill`, async () => {
    await withScenario((scenario) => {
      scenario.lockByFailures("password")
      scenario.lockoutExpire()
      scenario.stateSet("active")
      scenario.stateSet("locked")
      scenario.registrationBackfillRun()
      expect(attempt(scenario).success).toBe(false)
      expect(scenario.state()).toBe("locked")
    })
  })
}

test("password recovery cannot lift an administrator lock over an expired lockout after the backfill", async () => {
  await withScenario((scenario) => {
    scenario.lockByFailures("password")
    scenario.lockoutExpire()
    scenario.stateSet("active")
    const complete = scenario.recoveryStart()
    scenario.stateSet("locked")
    scenario.registrationBackfillRun()
    expect(complete().success).toBe(true)
    expect(scenario.state()).toBe("locked")
  })
})

for (const method of ["email code", "WhatsApp code"] as const) {
  test(`failed ${method} attempts do not turn a suspension into an expiring lockout`, async () => {
    await withScenario((scenario) => {
      const submit = scenario.codeStart(method)
      scenario.stateSet("suspended")
      for (let attempt = 0; attempt < 5; attempt += 1) submit(false)
      expect(scenario.state()).toBe("suspended")
      scenario.lockoutExpire()
      expect(scenario.signIn("password").success).toBe(false)
      expect(scenario.state()).toBe("suspended")
    })
  })
}

for (const method of ["email code", "WhatsApp code"] as const) {
  for (const state of ["suspended", "inactive", "initial", "deleted"] as const) {
    test(`a ${state} user cannot sign in with a requested ${method}`, async () => {
      await withScenario((scenario) => {
        const submit = scenario.codeStart(method)
        scenario.stateWrite(state)
        expect(submit(true).success).toBe(false)
        expect(scenario.state()).toBe(state)
      })
    })
  }
}
