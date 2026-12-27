import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { eq } from "drizzle-orm"
import { organizationCreate } from "../../src/features/organizations/actions/organizationCreate.js"
import { passwordEmailVerify } from "../../src/features/passwords/actions/passwordEmailVerify.js"
import { passwordLogin } from "../../src/features/passwords/actions/passwordLogin.js"
import { passwordRecoveryComplete } from "../../src/features/passwords/actions/passwordRecoveryComplete.js"
import { passwordRecoveryRequest } from "../../src/features/passwords/actions/passwordRecoveryRequest.js"
import { passwordRegister } from "../../src/features/passwords/actions/passwordRegister.js"
import { passwordWhatsappVerify } from "../../src/features/passwords/actions/passwordWhatsappVerify.js"
import { passwordServerAppCreate } from "../../src/features/passwords/server/passwordServerAppCreate.js"
import { realmCreate } from "../../src/features/realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../../src/features/realms/domain/realmSystemContextCreate.js"
import { realmTenantContextCreate } from "../../src/features/realms/domain/realmTenantContextCreate.js"
import { userDelete } from "../../src/features/users/actions/userDelete.js"
import { userLifecycleSet } from "../../src/features/users/actions/userLifecycleSet.js"
import { userTable } from "../../src/features/users/persistence/userTable.js"
import { type StorageDatabase, storageDatabaseOpen } from "../../src/platform/storage/storageDatabaseOpen.js"
import { platformTestkitCreate } from "../../src/platform/testkit/platformTestkitCreate.js"

const email = "guard@example.com"
const password = "Correct Horse 12"
const newPassword = "Battery Staple 34"

async function withRealm(operation: (realm: ReturnType<typeof realmScenarioCreate>) => unknown) {
  const directory = await mkdtemp(join(tmpdir(), "authworks-account-state-"))
  const testkit = platformTestkitCreate()
  const opened = storageDatabaseOpen(join(directory, "authworks.sqlite"), testkit.runtime)
  if (!opened.success) throw new Error(opened.errorMessage)
  try {
    await operation(realmScenarioCreate(opened.data, testkit))
  } finally {
    opened.data.close()
    await rm(directory, { force: true, recursive: true })
  }
}

function realmScenarioCreate(database: StorageDatabase, testkit: ReturnType<typeof platformTestkitCreate>) {
  const realm = realmCreate({
    context: realmSystemContextCreate("system"),
    database,
    input: { domain: "guard.example.com", name: "Guard" },
  })
  if (!realm.success) throw new Error(realm.errorMessage)
  const realmId = realm.data.realm.id
  const context = realmTenantContextCreate(realmId, "anonymous")
  const runtime = testkit.runtime
  const userRead = () => database.db.select().from(userTable).where(eq(userTable.realmId, realmId)).get()
  const userId = () => {
    const user = userRead()
    if (user === undefined) throw new Error("No user was registered")
    return user.id
  }
  return {
    context,
    database,
    realmId,
    runtime,
    testkit,
    userRead,
    stateSet(value: "active" | "inactive" | "locked" | "suspended") {
      const changed = userLifecycleSet({
        context: realmSystemContextCreate(),
        database,
        input: { state: value },
        realmId,
        runtime,
        userId: userId(),
      })
      expect(changed.success).toBe(true)
    },
    stateWriteWithoutHistory: () =>
      database.db.update(userTable).set({ state: "locked" }).where(eq(userTable.id, userId())).run(),
    async delete() {
      const deleted = await userDelete({
        context: realmSystemContextCreate(),
        database,
        realmId,
        runtime,
        userId: userId(),
      })
      expect(deleted.success).toBe(true)
    },
  }
}

function recoveryScenarioCreate(realm: ReturnType<typeof realmScenarioCreate>) {
  const { context, database, realmId, runtime } = realm
  let verificationToken = ""
  const registered = passwordRegister({
    context,
    database,
    input: { email, password, profile: {}, userName: "guard-user" },
    realmId,
    onVerificationToken: (delivery) => {
      verificationToken = delivery.token
    },
  })
  if (!registered.success) throw new Error(registered.errorMessage)
  const verified = passwordEmailVerify({ context, database, input: { token: verificationToken }, realmId })
  if (!verified.success) throw new Error(verified.errorMessage)

  const signIn = (value: string) =>
    passwordLogin({ context, database, input: { identifier: email, password: value }, realmId, runtime })

  return {
    signIn,
    lockByFailures() {
      for (let attempt = 0; attempt < 5; attempt += 1) signIn("Wrong Horse 12")
      expect(realm.userRead()?.state).toBe("locked")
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
      return () => passwordRecoveryComplete({ context, database, input: { newPassword, token }, realmId, runtime })
    },
  }
}

for (const lockout of ["running", "expired"] as const) {
  test(`password recovery lifts a ${lockout} automatic lockout`, async () => {
    await withRealm((realm) => {
      const scenario = recoveryScenarioCreate(realm)
      scenario.lockByFailures()
      if (lockout === "expired") realm.testkit.advance(16 * 60 * 1_000)
      expect(scenario.recoveryStart()().success).toBe(true)
      expect(realm.userRead()?.state).toBe("active")
      expect(scenario.signIn(newPassword).success).toBe(true)
    })
  })
}

const blockedStates = {
  "an administrator lock": (realm: ReturnType<typeof realmScenarioCreate>) => realm.stateSet("locked"),
  "an administrator lock set after an automatic lockout": (realm: ReturnType<typeof realmScenarioCreate>) => {
    realm.testkit.advance(16 * 60 * 1_000)
    realm.stateSet("active")
    realm.stateSet("locked")
  },
  "a lock without a recorded cause": (realm: ReturnType<typeof realmScenarioCreate>) =>
    realm.stateWriteWithoutHistory(),
  "a suspension": (realm: ReturnType<typeof realmScenarioCreate>) => realm.stateSet("suspended"),
  "a deactivation": (realm: ReturnType<typeof realmScenarioCreate>) => realm.stateSet("inactive"),
}

for (const [name, block] of Object.entries(blockedStates)) {
  test(`password recovery changes the password but does not lift ${name}`, async () => {
    await withRealm((realm) => {
      const scenario = recoveryScenarioCreate(realm)
      if (name.includes("after an automatic lockout")) scenario.lockByFailures()
      const complete = scenario.recoveryStart()
      block(realm)
      const before = realm.userRead()?.state
      const completed = complete()
      expect(completed.success && completed.data).toEqual({ changed: true })
      expect(realm.userRead()?.state).toBe(before)
      expect(scenario.signIn(newPassword).success).toBe(false)
      if (before === undefined) throw new Error("The user is missing")
      realm.stateSet("active")
      expect(scenario.signIn(newPassword).success).toBe(true)
    })
  })
}

test("password recovery is refused for a deleted user", async () => {
  await withRealm(async (realm) => {
    const scenario = recoveryScenarioCreate(realm)
    const complete = scenario.recoveryStart()
    await realm.delete()
    expect(complete().success).toBe(false)
    expect(realm.userRead()?.state).toBe("deleted")
  })
})

function whatsappScenarioCreate(realm: ReturnType<typeof realmScenarioCreate>) {
  const { context, database, realmId, runtime } = realm
  let code = ""
  const registered = passwordRegister({
    context,
    database,
    input: {
      email,
      password,
      phoneNumber: "+491701234567",
      profile: {},
      userName: "guard-user",
      verificationMethod: "whatsapp",
    },
    rateLimitSecret: "test-rate-secret",
    realmId,
    whatsappAvailability: { whatsappOtpAvailabilityGet: () => ({ data: { available: true }, success: true }) },
    whatsappDelivery: {
      async sendText(delivery) {
        code = delivery.code ?? ""
        return { data: undefined, success: true }
      },
    },
  })
  if (!registered.success || !("challengeId" in registered.data) || registered.data.challengeId === undefined)
    throw new Error("WhatsApp registration failed")
  const { challengeId } = registered.data
  return {
    verify: () =>
      passwordWhatsappVerify({
        context,
        database,
        input: { challengeId, code },
        rateLimitSecret: "test-rate-secret",
        realmId,
        runtime,
      }),
  }
}

test("WhatsApp verification activates a pending registration", async () => {
  await withRealm((realm) => {
    const scenario = whatsappScenarioCreate(realm)
    expect(realm.userRead()?.state).toBe("initial")
    expect(scenario.verify().success).toBe(true)
    expect(realm.userRead()).toMatchObject({ registrationVerificationMethod: "whatsapp", state: "active" })
  })
})

test("WhatsApp verification records the phone number of a user an administrator already activated", async () => {
  await withRealm((realm) => {
    const scenario = whatsappScenarioCreate(realm)
    realm.stateSet("active")
    expect(scenario.verify().success).toBe(true)
    expect(realm.userRead()).toMatchObject({ registrationVerificationMethod: "whatsapp", state: "active" })
  })
})

const blockedRegistrations = {
  "an administrator-locked": (realm: ReturnType<typeof realmScenarioCreate>) => {
    realm.stateSet("active")
    realm.stateSet("locked")
  },
  "a locked (no recorded cause)": (realm: ReturnType<typeof realmScenarioCreate>) => realm.stateWriteWithoutHistory(),
  "a suspended": (realm: ReturnType<typeof realmScenarioCreate>) => {
    realm.stateSet("active")
    realm.stateSet("suspended")
  },
  "a deactivated": (realm: ReturnType<typeof realmScenarioCreate>) => realm.stateSet("inactive"),
  "a deleted": (realm: ReturnType<typeof realmScenarioCreate>) => realm.delete(),
}

for (const [name, block] of Object.entries(blockedRegistrations)) {
  test(`WhatsApp verification does not change ${name} user`, async () => {
    await withRealm(async (realm) => {
      const scenario = whatsappScenarioCreate(realm)
      await block(realm)
      const before = realm.userRead()
      const verified = scenario.verify()
      expect(verified.success).toBe(false)
      if (!verified.success) expect(verified.errorMessage).toBe("The WhatsApp verification code is invalid.")
      expect(realm.userRead()).toEqual(before)
    })
  })
}

test("only the correct password learns that the user has no access to the organization", async () => {
  await withRealm(async (realm) => {
    recoveryScenarioCreate(realm)
    const { database, realmId } = realm
    const system = realmSystemContextCreate()
    let token = ""
    const owner = passwordRegister({
      context: realm.context,
      database,
      input: { email: "owner@example.com", password, profile: {}, userName: "owner" },
      realmId,
      onVerificationToken: (delivery) => {
        token = delivery.token
      },
    })
    if (!owner.success) throw new Error(owner.errorMessage)
    const verified = passwordEmailVerify({ context: realm.context, database, input: { token }, realmId })
    if (!verified.success) throw new Error(verified.errorMessage)
    const organization = organizationCreate({
      context: system,
      database,
      input: { name: "Elsewhere", ownerUserId: verified.data.user.id },
      realmId,
    })
    if (!organization.success) throw new Error(organization.errorMessage)
    const app = passwordServerAppCreate({ database })
    const login = async (value: string) => {
      const response = await app.request(`https://guard.example.com/realms/${realmId}/password/login`, {
        body: JSON.stringify({
          identifier: email,
          organizationId: organization.data.organization.id,
          password: value,
        }),
        headers: { "content-type": "application/json" },
        method: "POST",
      })
      const body = (await response.json()) as { error?: { code?: string } }
      return { code: body.error?.code, status: response.status }
    }
    expect(await login(password)).toEqual({ code: "sessions.organization-forbidden", status: 403 })
    expect(await login("Wrong Horse 12")).toEqual({ code: "passwords.unauthorized", status: 401 })
  })
})
