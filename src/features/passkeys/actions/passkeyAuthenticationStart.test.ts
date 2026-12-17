import { describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { storageDatabaseOpen } from "../../../platform/storage/storageDatabaseOpen.js"
import { storageTransactionRun } from "../../../platform/storage/storageTransactionRun.js"
import { platformTestkitCreate } from "../../../platform/testkit/platformTestkitCreate.js"
import { mfaLoginChallengeStart } from "../../mfa/actions/mfaLoginChallengeStart.js"
import { organizationRealmLoginPolicySet } from "../../organizations/actions/organizationRealmLoginPolicySet.js"
import { passwordEmailVerify } from "../../passwords/actions/passwordEmailVerify.js"
import { passwordLogin } from "../../passwords/actions/passwordLogin.js"
import { passwordRegister } from "../../passwords/actions/passwordRegister.js"
import { realmCreate } from "../../realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../../realms/domain/realmSystemContextCreate.js"
import { realmTenantContextCreate } from "../../realms/domain/realmTenantContextCreate.js"
import { sessionPasswordCreate } from "../../sessions/actions/sessionPasswordCreate.js"
import { passkeyRepositoryCreate } from "../persistence/passkeyRepositoryCreate.js"
import { passkeyAuthenticationStart } from "./passkeyAuthenticationStart.js"

const rpId = "example.com"
const origins = ["https://example.com"]

async function withDatabase<T>(operation: (database: StorageDatabase) => Promise<T>) {
  const directory = await mkdtemp(join(tmpdir(), "authworks-passkey-auth-start-"))
  const opened = storageDatabaseOpen(join(directory, "authworks.sqlite"), platformTestkitCreate().runtime)
  expect(opened.success).toBe(true)
  if (!opened.success) throw new Error(opened.errorMessage)
  try {
    return await operation(opened.data)
  } finally {
    opened.data.close()
    await rm(directory, { force: true, recursive: true })
  }
}

function seedUserWithPasskey(database: StorageDatabase) {
  const domain = "passkey-auth-start.example.com"
  const realm = realmCreate({ context: realmSystemContextCreate(), database, input: { domain, name: domain } })
  if (!realm.success) throw new Error(realm.errorMessage)
  const realmId = realm.data.realm.id
  const policy = organizationRealmLoginPolicySet({
    context: realmSystemContextCreate(),
    database,
    input: { allowedFactors: ["passkey", "totp"], preferredFactorOrder: ["passkey", "totp"] },
    realmId,
  })
  if (!policy.success) throw new Error(policy.errorMessage)
  const context = realmTenantContextCreate(realmId, "anonymous")
  let verificationToken = ""
  const registered = passwordRegister({
    context,
    database,
    input: { email: `owner@${domain}`, password: "Correct Horse 12", profile: {}, userName: "owner" },
    onVerificationToken: (delivery) => {
      verificationToken = delivery.token
    },
    realmId,
  })
  expect(registered.success).toBe(true)
  const verified = passwordEmailVerify({ context, database, input: { token: verificationToken }, realmId })
  if (!verified.success) throw new Error(verified.errorMessage)
  const userId = verified.data.user.id
  // Sign in before the passkey exists: an enrolled passkey makes the default (optional) MFA policy challenge the login.
  const login = passwordLogin({
    context,
    database,
    input: { identifier: "owner", password: "Correct Horse 12" },
    realmId,
    sessionCreate: sessionPasswordCreate(),
  })
  if (!login.success || login.data.session === undefined) throw new Error("The password session was not created.")
  const seeded = storageTransactionRun(database, (transaction) =>
    passkeyRepositoryCreate(transaction).passkeyCredentialCreate({
      aaguid: "00000000-0000-0000-0000-000000000000",
      backedUp: 0,
      counter: 0,
      createdAt: database.runtime.now(),
      credentialId: "auth-start-credential",
      deviceType: "singleDevice",
      id: "auth-start-credential-row",
      lastUsedAt: null,
      nickname: null,
      publicKey: Buffer.from([1, 2, 3]),
      realmId,
      revokedAt: null,
      rpId,
      transports: "[]",
      userId,
      version: 1,
    }),
  )
  expect(seeded.success).toBe(true)
  return { realmId, sessionId: login.data.session.session.id, userId }
}

function challengeTokenCreate(
  database: StorageDatabase,
  fixture: ReturnType<typeof seedUserWithPasskey>,
  purpose: "login" | "step_up",
) {
  const started = mfaLoginChallengeStart({
    database,
    factor: "passkey",
    policyDatabase: database,
    primaryAuthenticationMethod: "password",
    purpose,
    realmId: fixture.realmId,
    // A step-up challenge is only issued to a session holder.
    ...(purpose === "step_up" ? { sessionId: fixture.sessionId } : {}),
    userId: fixture.userId,
  })
  if (!started.success) throw new Error(started.errorMessage)
  return started.data.token
}

describe("passkeyAuthenticationStart MFA challenge token", () => {
  test("starts passkey MFA from a login challenge token without a session", async () => {
    await withDatabase(async (database) => {
      const fixture = seedUserWithPasskey(database)
      const token = challengeTokenCreate(database, fixture, "login")
      const started = await passkeyAuthenticationStart({
        database,
        mfaChallengeToken: token,
        origins,
        purpose: "mfa",
        realmId: fixture.realmId,
        rpId,
        rpName: "Test RP",
      })
      if (!started.success) throw new Error(started.errorMessage)
      expect(started.data.token.length).toBeGreaterThan(0)
      expect(started.data.options.allowCredentials?.map((credential) => credential.id)).toEqual([
        "auth-start-credential",
      ])
    })
  })

  test("refuses an unknown challenge token", async () => {
    await withDatabase(async (database) => {
      const fixture = seedUserWithPasskey(database)
      const started = await passkeyAuthenticationStart({
        database,
        mfaChallengeToken: "x".repeat(43),
        origins,
        purpose: "mfa",
        realmId: fixture.realmId,
        rpId,
        rpName: "Test RP",
      })
      expect(started.success).toBe(false)
    })
  })

  test("refuses a challenge token for a different user than the requested one", async () => {
    await withDatabase(async (database) => {
      const fixture = seedUserWithPasskey(database)
      const started = await passkeyAuthenticationStart({
        database,
        mfaChallengeToken: challengeTokenCreate(database, fixture, "login"),
        origins,
        purpose: "mfa",
        realmId: fixture.realmId,
        rpId,
        rpName: "Test RP",
        userId: "someone-else",
      })
      expect(started.success).toBe(false)
      if (started.success) return
      expect(started.code).toBe("passkeys.unauthorized")
    })
  })

  test("validates a session that accompanies a login challenge token", async () => {
    await withDatabase(async (database) => {
      const fixture = seedUserWithPasskey(database)
      const started = await passkeyAuthenticationStart({
        database,
        mfaChallengeToken: challengeTokenCreate(database, fixture, "login"),
        origins,
        purpose: "mfa",
        realmId: fixture.realmId,
        rpId,
        rpName: "Test RP",
        sessionId: "missing-session",
      })
      expect(started.success).toBe(false)
      if (started.success) return
      expect(started.code).toBe("passkeys.invalid")
    })
  })

  test("a step-up challenge token alone never authorizes the ceremony without a session", async () => {
    await withDatabase(async (database) => {
      const fixture = seedUserWithPasskey(database)
      const started = await passkeyAuthenticationStart({
        database,
        mfaChallengeToken: challengeTokenCreate(database, fixture, "step_up"),
        origins,
        purpose: "mfa",
        realmId: fixture.realmId,
        rpId,
        rpName: "Test RP",
      })
      expect(started.success).toBe(false)
      if (started.success) return
      expect(started.code).toBe("passkeys.unauthorized")
    })
  })

  test("a step-up challenge token starts the ceremony only together with its session", async () => {
    await withDatabase(async (database) => {
      const fixture = seedUserWithPasskey(database)
      const withSession = await passkeyAuthenticationStart({
        database,
        mfaChallengeToken: challengeTokenCreate(database, fixture, "step_up"),
        origins,
        purpose: "mfa",
        realmId: fixture.realmId,
        rpId,
        rpName: "Test RP",
        sessionId: fixture.sessionId,
      })
      expect(withSession.success).toBe(true)
    })
  })
})

describe("passkeyAuthenticationStart session paths", () => {
  test("MFA and step-up without a challenge token still require a session", async () => {
    await withDatabase(async (database) => {
      const fixture = seedUserWithPasskey(database)
      for (const purpose of ["mfa", "step_up"] as const) {
        const withoutSession = await passkeyAuthenticationStart({
          database,
          origins,
          purpose,
          realmId: fixture.realmId,
          rpId,
          rpName: "Test RP",
          userId: fixture.userId,
        })
        expect(withoutSession.success).toBe(false)
        if (withoutSession.success) return
        expect(withoutSession.code).toBe("passkeys.unauthorized")

        const unknownSession = await passkeyAuthenticationStart({
          database,
          origins,
          purpose,
          realmId: fixture.realmId,
          rpId,
          rpName: "Test RP",
          sessionId: "missing-session",
          userId: fixture.userId,
        })
        expect(unknownSession.success).toBe(false)
        if (unknownSession.success) return
        expect(unknownSession.code).toBe("passkeys.invalid")
      }
    })
  })
})
