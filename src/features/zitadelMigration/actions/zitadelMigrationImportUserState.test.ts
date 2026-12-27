import { expect, test } from "bun:test"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { eq } from "drizzle-orm"
import { Secret } from "../../../platform/secrets/Secret.js"
import { type StorageDatabase, storageDatabaseOpen } from "../../../platform/storage/storageDatabaseOpen.js"
import { platformTestkitCreate } from "../../../platform/testkit/platformTestkitCreate.js"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { emailOtpStart } from "../../emailOtp/actions/emailOtpStart.js"
import { emailOtpVerify } from "../../emailOtp/actions/emailOtpVerify.js"
import { externalIdentityCallback } from "../../externalIdentities/actions/externalIdentityCallback.js"
import { externalIdentityProviderCreate } from "../../externalIdentities/actions/externalIdentityProviderCreate.js"
import { externalIdentityStart } from "../../externalIdentities/actions/externalIdentityStart.js"
import type { ExternalIdentityProviderPort } from "../../externalIdentities/domain/externalIdentityProviderPort.js"
import { passwordCredentialReplace } from "../../passwords/actions/passwordCredentialReplace.js"
import { passwordLogin } from "../../passwords/actions/passwordLogin.js"
import { passwordRecoveryComplete } from "../../passwords/actions/passwordRecoveryComplete.js"
import { passwordRecoveryRequest } from "../../passwords/actions/passwordRecoveryRequest.js"
import { realmCreate } from "../../realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../../realms/domain/realmSystemContextCreate.js"
import { realmTenantContextCreate } from "../../realms/domain/realmTenantContextCreate.js"
import { sessionAuthenticate } from "../../sessions/actions/sessionAuthenticate.js"
import { sessionIssue } from "../../sessions/actions/sessionIssue.js"
import { sessionTable } from "../../sessions/persistence/sessionTable.js"
import { userLifecycleSet } from "../../users/actions/userLifecycleSet.js"
import { userTable } from "../../users/persistence/userTable.js"
import { whatsappOtpStart } from "../../whatsappOtp/actions/whatsappOtpStart.js"
import { whatsappOtpVerify } from "../../whatsappOtp/actions/whatsappOtpVerify.js"
import { zitadelMigrationImport } from "./zitadelMigrationImport.js"

type Snapshot = { users: Array<Record<string, unknown>> }

const password = "Correct Horse 12"

async function withImportedUser(operation: (scenario: ReturnType<typeof scenarioCreate>) => unknown) {
  const directory = await mkdtemp(join(tmpdir(), "authworks-import-state-"))
  const testkit = platformTestkitCreate()
  const opened = storageDatabaseOpen(join(directory, "authworks.sqlite"), testkit.runtime)
  if (!opened.success) throw new Error(opened.errorMessage)
  try {
    const fixture = join(import.meta.dir, "../../../../test/fixtures/zitadel-migration-snapshot.json")
    const snapshot = JSON.parse(await readFile(fixture, "utf8")) as Snapshot
    await operation(scenarioCreate(opened.data, testkit, snapshot))
  } finally {
    opened.data.close()
    await rm(directory, { force: true, recursive: true })
  }
}

function scenarioCreate(
  database: StorageDatabase,
  testkit: ReturnType<typeof platformTestkitCreate>,
  snapshot: Snapshot,
) {
  const created = realmCreate({
    context: realmSystemContextCreate(),
    database,
    input: { domain: "import-state.example.com", name: "Import" },
  })
  if (!created.success) throw new Error(created.errorMessage)
  const realmId = created.data.realm.id
  const importState = (state: "active" | "inactive" | "locked" | "suspended") => {
    Object.assign(snapshot.users[0]!, { state })
    const imported = zitadelMigrationImport({ database, realmId, snapshot })
    if (!imported.success) throw new Error(imported.errorMessage)
    return imported.data.counts.users!
  }
  importState("active")
  const row = () =>
    database.sqlite.query("SELECT id, state FROM users WHERE user_name = 'alice'").get() as {
      id: string
      state: string
    }
  const replaced = passwordCredentialReplace({
    context: realmSystemContextCreate(),
    database,
    password: new Secret(password),
    realmId,
    userId: row().id,
  })
  if (!replaced.success) throw new Error(replaced.errorMessage)
  const signIn = (value: string) =>
    passwordLogin({
      context: realmTenantContextCreate(realmId, "anonymous"),
      database,
      input: { identifier: "alice", password: value },
      realmId,
      runtime: testkit.runtime,
    }).success

  const sessionCreate = () => {
    const issued = sessionIssue({
      assurance: "authenticated",
      authenticationMethod: "password",
      database,
      realmId,
      runtime: testkit.runtime,
      userId: row().id,
    })
    if (!issued.success) throw new Error(issued.errorMessage)
    const token = issued.data.token
    return () => sessionAuthenticate({ database, realmId, runtime: testkit.runtime, token }).success
  }

  const context = realmTenantContextCreate(realmId, "anonymous")
  const runtime = testkit.runtime

  return {
    context,
    database,
    realmId,
    runtime,
    userId: () => row().id,
    liveSessionCount: () =>
      database.db
        .select()
        .from(sessionTable)
        .all()
        .filter((session) => session.revokedAt === null).length,
    lockByAdministrator() {
      const locked = userLifecycleSet({
        context: realmSystemContextCreate(),
        database,
        input: { state: "locked" },
        realmId,
        runtime,
        userId: row().id,
      })
      expect(locked.success).toBe(true)
    },
    importState,
    sessionCreate,
    signIn,
    state: () => row().state,
    stateEvents: () =>
      database.sqlite
        .query("SELECT payload, metadata FROM events WHERE event_type = 'user.state_changed' ORDER BY position")
        .all()
        .map((event) => {
          const { metadata, payload } = event as { metadata: string; payload: string }
          return { ...JSON.parse(payload), source: JSON.parse(metadata).source }
        }),
    lockByFailures() {
      for (let attempt = 0; attempt < 5; attempt += 1) signIn("Wrong Horse 12")
      expect(row().state).toBe("locked")
    },
    lockoutExpire: () => testkit.advance(16 * 60 * 1_000),
  }
}

test("an imported lock over an automatic lockout does not expire", async () => {
  await withImportedUser((scenario) => {
    scenario.lockByFailures()
    scenario.importState("locked")
    expect(scenario.stateEvents().at(-1)).toEqual({ from: "locked", to: "locked", source: "zitadel_migration" })
    scenario.lockoutExpire()
    expect(scenario.signIn(password)).toBe(false)
    expect(scenario.state()).toBe("locked")
  })
})

test("a lock imported after an import lifted an automatic lockout does not expire", async () => {
  await withImportedUser((scenario) => {
    scenario.lockByFailures()
    scenario.importState("active")
    scenario.importState("locked")
    expect(scenario.stateEvents().slice(-2)).toEqual([
      { from: "locked", to: "active", source: "zitadel_migration" },
      { from: "active", to: "locked", source: "zitadel_migration" },
    ])
    scenario.lockoutExpire()
    expect(scenario.signIn(password)).toBe(false)
    expect(scenario.state()).toBe("locked")
  })
})

test.each(["locked", "suspended", "inactive"] as const)(
  "an imported %s state ends existing sessions for good",
  async (state) => {
    await withImportedUser((scenario) => {
      const usable = scenario.sessionCreate()
      scenario.importState(state)
      expect(usable()).toBe(false)
      scenario.importState("active")
      expect(usable()).toBe(false)
    })
  },
)

test("an imported lock over an automatic lockout ends the sessions that the lockout kept", async () => {
  await withImportedUser((scenario) => {
    const usable = scenario.sessionCreate()
    scenario.lockByFailures()
    expect(usable()).toBe(true)
    scenario.importState("locked")
    scenario.importState("active")
    expect(usable()).toBe(false)
  })
})

test("repeating an unchanged import records no further state event", async () => {
  await withImportedUser((scenario) => {
    scenario.importState("locked")
    const events = scenario.stateEvents()
    expect(events).toEqual([{ from: "active", to: "locked", source: "zitadel_migration" }])
    expect(scenario.importState("locked")).toMatchObject({ unchanged: 1, updated: 0 })
    expect(scenario.stateEvents()).toEqual(events)
  })
})

type ImportScenario = ReturnType<typeof scenarioCreate>

/** Starts what can be started before the lock and returns the step that would complete the sign-in. */
type SignInPrepare = () => () => boolean | Promise<boolean>

const availability = { whatsappOtpAvailabilityGet: () => ({ data: { available: true }, success: true as const }) }
const rateLimitSecret = "import-state-rate-secret"
const phoneNumber = "+491701234567"

function externalSignInCreate(scenario: ImportScenario) {
  const { database, realmId, runtime } = scenario
  const provider = externalIdentityProviderCreate({
    allowDevelopmentFallback: true,
    context: realmSystemContextCreate(),
    database,
    input: {
      allowAccountCreation: true,
      clientId: "client-id",
      clientSecret: "client-secret",
      displayName: "Google",
      redirectUri: "https://app.test/callback",
      type: "google",
    },
    realmId,
  })
  if (!provider.success) throw new Error(provider.errorMessage)
  const providerId = provider.data.provider.id
  const providerPorts: { google: ExternalIdentityProviderPort } = {
    google: {
      authorizationUrlCreate: (_configuration, input) =>
        resultCreate(`https://provider.test/authorize?state=${encodeURIComponent(input.state)}`),
      callbackExchange: (_configuration, input) =>
        Promise.resolve(
          resultCreate({
            email: "alice@example.com",
            emailVerified: true,
            externalSubject: "alice-subject",
            ...(input.nonce === undefined ? {} : { nonce: input.nonce }),
            providerType: "google" as const,
          }),
        ),
    },
  }
  return async () => {
    const options = { allowDevelopmentFallback: true, database, providerId, providerPorts, realmId, runtime }
    const started = await externalIdentityStart({ ...options, input: {} })
    if (!started.success) throw new Error(started.errorMessage)
    const state = new URL(started.data.authorizationUrl).searchParams.get("state") ?? ""
    return (await externalIdentityCallback({ ...options, code: "provider-code", state })).success
  }
}

/** A requested code; no delivery already means that the sign-in is refused. */
function codeSignInPrepare(scenario: ImportScenario, method: "email" | "WhatsApp"): ReturnType<SignInPrepare> {
  const { context, database, realmId, runtime } = scenario
  let delivery: { challengeId: string; code: string } | undefined
  const onDelivery = (value: { challengeId: string; code: string }) => {
    delivery = value
  }
  if (method === "email")
    emailOtpStart({ context, database, input: { email: "alice@example.com" }, onDelivery, realmId, runtime })
  else
    whatsappOtpStart({
      availability,
      context,
      database,
      input: { phoneNumber },
      onDelivery,
      rateLimitSecret,
      realmId,
      runtime,
    })
  return () => {
    if (delivery === undefined) return false
    const input = { challengeId: delivery.challengeId, code: delivery.code }
    return method === "email"
      ? emailOtpVerify({ context, database, input, realmId, runtime }).success
      : whatsappOtpVerify({ availability, context, database, input, rateLimitSecret, realmId, runtime }).success
  }
}

const signInMethods: Record<string, (scenario: ImportScenario) => Promise<SignInPrepare>> = {
  "external sign-in through a linked identity": async (scenario) => {
    const signIn = externalSignInCreate(scenario)
    expect(await signIn()).toBe(true)
    return () => signIn
  },
  "external sign-in by auto-linking the email": async (scenario) => {
    const signIn = externalSignInCreate(scenario)
    return () => signIn
  },
  "email code sign-in": async (scenario) => () => codeSignInPrepare(scenario, "email"),
  "WhatsApp code sign-in": async (scenario) => {
    scenario.database.db
      .update(userTable)
      .set({ phoneNumber, phoneNumberVerifiedAt: scenario.runtime.now() })
      .where(eq(userTable.id, scenario.userId()))
      .run()
    return () => codeSignInPrepare(scenario, "WhatsApp")
  },
  "password recovery": async (scenario) => () => {
    const { context, database, realmId, runtime } = scenario
    let token = ""
    passwordRecoveryRequest({
      context,
      database,
      input: { email: "alice@example.com" },
      realmId,
      runtime,
      onRecoveryToken: (delivery) => {
        token = delivery.token
      },
    })
    const newPassword = "Battery Staple 34"
    return () => {
      passwordRecoveryComplete({ context, database, input: { newPassword, token }, realmId, runtime })
      return scenario.signIn(newPassword)
    }
  },
}

for (const [method, setup] of Object.entries(signInMethods)) {
  test(`${method} works after an automatic lockout has expired when nothing is imported`, async () => {
    await withImportedUser(async (scenario) => {
      const prepare = await setup(scenario)
      scenario.lockByFailures()
      scenario.lockoutExpire()
      expect(await prepare()()).toBe(true)
      expect(scenario.state()).toBe("active")
    })
  })

  test(`${method} is refused by a lock imported after an automatic lockout expired`, async () => {
    await withImportedUser(async (scenario) => {
      const prepare = await setup(scenario)
      scenario.lockByFailures()
      scenario.lockoutExpire()
      const finish = prepare()
      scenario.importState("locked")
      expect(await finish()).toBe(false)
      expect(await prepare()()).toBe(false)
      expect(scenario.state()).toBe("locked")
      expect(scenario.liveSessionCount()).toBe(0)
    })
  })

  test(`${method} is refused by a lock imported while an automatic lockout runs, also after its end`, async () => {
    await withImportedUser(async (scenario) => {
      const prepare = await setup(scenario)
      const finish = prepare()
      scenario.lockByFailures()
      scenario.importState("locked")
      expect(await finish()).toBe(false)
      scenario.lockoutExpire()
      expect(await prepare()()).toBe(false)
      expect(scenario.state()).toBe("locked")
      expect(scenario.liveSessionCount()).toBe(0)
    })
  })

  test(`${method} is refused when an imported lock meets a user who is already locked here`, async () => {
    await withImportedUser(async (scenario) => {
      const prepare = await setup(scenario)
      scenario.lockByFailures()
      scenario.lockoutExpire()
      const finish = prepare()
      scenario.lockByAdministrator()
      scenario.importState("locked")
      expect(await finish()).toBe(false)
      expect(await prepare()()).toBe(false)
      expect(scenario.state()).toBe("locked")
      expect(scenario.liveSessionCount()).toBe(0)
    })
  })
}
