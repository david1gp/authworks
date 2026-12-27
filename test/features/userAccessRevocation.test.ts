import { expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { eq } from "drizzle-orm"
import { emailOtpStart } from "../../src/features/emailOtp/actions/emailOtpStart.js"
import { emailOtpVerify } from "../../src/features/emailOtp/actions/emailOtpVerify.js"
import { impersonationStart } from "../../src/features/impersonation/actions/impersonationStart.js"
import { mfaChallengeTable } from "../../src/features/mfa/persistence/mfaChallengeTable.js"
import { oidcAuthorizationRequestAuthorize } from "../../src/features/oidc/actions/oidcAuthorizationRequestAuthorize.js"
import { oidcClientCreate } from "../../src/features/oidc/actions/oidcClientCreate.js"
import { oidcSigningKeyCreate } from "../../src/features/oidc/actions/oidcSigningKeyCreate.js"
import { oidcTokenIssue } from "../../src/features/oidc/actions/oidcTokenIssue.js"
import { oidcAccessTokenTable } from "../../src/features/oidc/persistence/oidcAccessTokenTable.js"
import { oidcAuthorizationCodeTable } from "../../src/features/oidc/persistence/oidcAuthorizationCodeTable.js"
import { oidcRefreshTokenTable } from "../../src/features/oidc/persistence/oidcRefreshTokenTable.js"
import { passwordEmailVerify } from "../../src/features/passwords/actions/passwordEmailVerify.js"
import { passwordLogin } from "../../src/features/passwords/actions/passwordLogin.js"
import { passwordRegister } from "../../src/features/passwords/actions/passwordRegister.js"
import { realmAdministratorGrant } from "../../src/features/realms/actions/realmAdministratorGrant.js"
import { realmCreate } from "../../src/features/realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../../src/features/realms/domain/realmSystemContextCreate.js"
import { realmTenantContextCreate } from "../../src/features/realms/domain/realmTenantContextCreate.js"
import { sessionAuthenticate } from "../../src/features/sessions/actions/sessionAuthenticate.js"
import { sessionPasswordCreate } from "../../src/features/sessions/actions/sessionPasswordCreate.js"
import { sessionTable } from "../../src/features/sessions/persistence/sessionTable.js"
import { userDelete } from "../../src/features/users/actions/userDelete.js"
import { userLifecycleSet } from "../../src/features/users/actions/userLifecycleSet.js"
import { userTable } from "../../src/features/users/persistence/userTable.js"
import type { UserState } from "../../src/features/users/public/userStateSchema.js"
import { type StorageDatabase, storageDatabaseOpen } from "../../src/platform/storage/storageDatabaseOpen.js"
import { platformTestkitCreate } from "../../src/platform/testkit/platformTestkitCreate.js"

const password = "Correct Horse 12"
const redirectUri = "https://client.example/callback"
const verifier = "verifier-abcdefghijklmnopqrstuvwxyz-0123456789._~"
const encryptionSecret = "access-revocation-secret"

async function withScenario(
  operation: (scenario: ReturnType<typeof scenarioCreate>) => void | Promise<void>,
): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "authworks-access-revocation-"))
  const testkit = platformTestkitCreate()
  const opened = storageDatabaseOpen(join(directory, "authworks.sqlite"), testkit.runtime)
  if (!opened.success) throw new Error(opened.errorMessage)
  try {
    await operation(scenarioCreate(opened.data, testkit))
  } finally {
    opened.data.close()
    await rm(directory, { force: true, recursive: true })
  }
}

/** A realm with a target user, a second user, and an OIDC client. */
function scenarioCreate(database: StorageDatabase, testkit: ReturnType<typeof platformTestkitCreate>) {
  const system = realmSystemContextCreate("system")
  const realm = realmCreate({ context: system, database, input: { domain: "access.example.com", name: "Access" } })
  if (!realm.success) throw new Error(realm.errorMessage)
  const realmId = realm.data.realm.id
  const anonymous = realmTenantContextCreate(realmId, "anonymous")
  const runtime = testkit.runtime

  function userRegister(userName: string): string {
    let token = ""
    const registered = passwordRegister({
      context: anonymous,
      database,
      input: { email: `${userName}@example.com`, password, profile: {}, userName },
      realmId,
      onVerificationToken: (delivery) => {
        token = delivery.token
      },
    })
    if (!registered.success) throw new Error(registered.errorMessage)
    const verified = passwordEmailVerify({ context: anonymous, database, input: { token }, realmId })
    if (!verified.success) throw new Error(verified.errorMessage)
    return verified.data.user.id
  }

  const signIn = (userName: string, value = password) =>
    passwordLogin({
      context: anonymous,
      database,
      input: { identifier: userName, password: value },
      realmId,
      runtime,
      sessionCreate: sessionPasswordCreate(),
    })

  function sessionOpen(userName: string) {
    const login = signIn(userName)
    if (!login.success || login.data.session === undefined) throw new Error("The test session could not be created.")
    return { id: login.data.session.session.id, token: login.data.session.token }
  }

  const userId = userRegister("target-user")
  const otherId = userRegister("other-user")
  const client = oidcClientCreate({
    context: system,
    database,
    input: {
      allowedScopes: ["openid", "offline_access"],
      clientType: "confidential",
      name: "Client",
      redirectUris: [redirectUri],
      trusted: true,
    },
    realmId,
  })
  if (!client.success || client.data.clientSecret === undefined) throw new Error("The test client failed.")
  const clientId = client.data.client.id
  const clientSecret = client.data.clientSecret
  const key = oidcSigningKeyCreate({ context: system, database, encryptionSecret, realmId })
  if (!key.success) throw new Error(key.errorMessage)

  function codeCreate(sessionToken: string): string {
    const authorization = oidcAuthorizationRequestAuthorize({
      database,
      encryptionSecret,
      input: {
        client_id: clientId,
        code_challenge: createHash("sha256").update(verifier, "utf8").digest("base64url"),
        code_challenge_method: "S256",
        redirect_uri: redirectUri,
        response_type: "code",
        scope: "openid offline_access",
        state: "state",
      },
      realmId,
      runtime,
      sessionToken,
    })
    if (!authorization.success) throw new Error(authorization.errorMessage)
    return authorization.data.code
  }

  const codeRedeem = (code: string) =>
    oidcTokenIssue({
      database,
      encryptionSecret,
      input: {
        client_id: clientId,
        client_secret: clientSecret,
        code,
        code_verifier: verifier,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
      },
      realmId,
      runtime,
    })

  function refreshTokenCreate(sessionToken: string): string {
    const issued = codeRedeem(codeCreate(sessionToken))
    if (!issued.success || issued.data.refresh_token === undefined) throw new Error("The test token failed.")
    return issued.data.refresh_token
  }

  /** A second-factor challenge the user has started but not finished. */
  function challengeInsert(ownerId: string): string {
    const id = `challenge-${ownerId}`
    database.db
      .insert(mfaChallengeTable)
      .values({
        attempts: 0,
        createdAt: runtime.now(),
        expiresAt: runtime.now() + 60 * 60 * 1_000,
        id,
        maxAttempts: 5,
        primaryAuthenticationMethod: "password",
        purpose: "login",
        realmId,
        requiredAssurance: "multi_factor",
        tokenHash: `${id}-hash`,
        userId: ownerId,
        version: 1,
      })
      .run()
    return id
  }

  /** The target user, as a realm administrator, impersonates the other user. */
  function impersonationOpen() {
    const granted = realmAdministratorGrant({ context: system, database, realmId, userId })
    if (!granted.success) throw new Error(granted.errorMessage)
    const started = impersonationStart({
      actor: {
        actorId: userId,
        assurance: "multi_factor",
        authenticationMethod: "trusted",
        kind: "user",
        realmId,
      },
      database,
      durationMs: 15 * 60 * 1_000,
      reason: "Support case",
      realmId,
      runtime,
      targetUserId: otherId,
    })
    if (!started.success) throw new Error(started.errorMessage)
    return { id: started.data.session.id, token: started.data.token }
  }

  /** The runtime of one request, during which `interrupt` happens when the request first reads the time. */
  function runtimeInterrupted(interrupt: () => void) {
    let interrupted = false
    return {
      interrupted: () => interrupted,
      runtime: {
        ...runtime,
        now() {
          if (!interrupted) {
            interrupted = true
            interrupt()
          }
          return runtime.now()
        },
      },
    }
  }

  /** Requests an email code and returns the step that submits it. */
  function emailCodeStart() {
    let delivery: { challengeId: string; code: string } | undefined
    const started = emailOtpStart({
      context: anonymous,
      database,
      input: { email: "target-user@example.com" },
      onDelivery: (value) => {
        delivery = value
      },
      realmId,
      runtime,
    })
    if (!started.success || delivery === undefined) throw new Error("No email code was delivered")
    const input = { challengeId: delivery.challengeId, code: delivery.code }
    return () => emailOtpVerify({ context: anonymous, database, input, realmId, runtime })
  }

  return {
    emailCodeStart,
    runtimeInterrupted,
    anonymous,
    challengeInsert,
    codeCreate,
    codeRedeem,
    database,
    impersonationOpen,
    otherId,
    realmId,
    refreshTokenCreate,
    runtime,
    sessionOpen,
    signIn,
    testkit,
    userId,
    stateSet: (state: UserState, id = userId) =>
      userLifecycleSet({ context: system, database, input: { state }, realmId, userId: id }),
    stateRead: () => database.db.select().from(userTable).where(eq(userTable.id, userId)).get()?.state,
    remove: () => userDelete({ context: system, database, realmId, userId }),
    authenticate: (token: string) => sessionAuthenticate({ database, realmId, runtime, token }),
    refresh: (refreshToken: string, requestRuntime: typeof runtime = runtime) =>
      oidcTokenIssue({
        database,
        encryptionSecret,
        input: {
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: "refresh_token",
          refresh_token: refreshToken,
        },
        realmId,
        runtime: requestRuntime,
      }),
    lockByFailures() {
      for (let attempt = 0; attempt < 5; attempt += 1) signIn("target-user", "Wrong Horse 12")
    },
    /** Every row that still grants or can grant access for the user, including impersonation by the user. */
    liveAccess(ownerId = userId) {
      const sessions = database.db.select().from(sessionTable).all()
      const own = new Set(
        sessions.filter((row) => row.subjectId === ownerId || row.impersonatorId === ownerId).map((row) => row.id),
      )
      return {
        accessTokens: database.db
          .select()
          .from(oidcAccessTokenTable)
          .all()
          .filter((row) => own.has(row.sessionId) && row.revokedAt === null).length,
        codes: database.db
          .select()
          .from(oidcAuthorizationCodeTable)
          .all()
          .filter((row) => own.has(row.sessionId) && row.usedAt === null).length,
        challenges: database.db
          .select()
          .from(mfaChallengeTable)
          .all()
          .filter((row) => row.userId === ownerId && row.consumedAt === null).length,
        refreshTokens: database.db
          .select()
          .from(oidcRefreshTokenTable)
          .all()
          .filter((row) => own.has(row.sessionId) && row.revokedAt === null).length,
        sessions: sessions.filter((row) => own.has(row.id) && row.revokedAt === null).length,
      }
    },
  }
}

const nothing = { accessTokens: 0, challenges: 0, codes: 0, refreshTokens: 0, sessions: 0 }

/** A session, a token family, an unused code, an unfinished challenge, and an impersonation with its own tokens. */
function accessOpen(scenario: ReturnType<typeof scenarioCreate>) {
  const session = scenario.sessionOpen("target-user")
  const refreshToken = scenario.refreshTokenCreate(session.token)
  const code = scenario.codeCreate(session.token)
  scenario.challengeInsert(scenario.userId)
  const impersonation = scenario.impersonationOpen()
  const impersonationRefreshToken = scenario.refreshTokenCreate(impersonation.token)
  return { code, impersonation, impersonationRefreshToken, refreshToken, session }
}

for (const state of ["locked", "suspended", "inactive"] as const) {
  test(`an administrator moving a user to ${state} ends all access for good`, async () => {
    await withScenario((scenario) => {
      const access = accessOpen(scenario)
      const otherSession = scenario.sessionOpen("other-user")
      const otherRefreshToken = scenario.refreshTokenCreate(otherSession.token)

      expect(scenario.stateSet(state).success).toBe(true)
      expect(scenario.liveAccess()).toEqual(nothing)

      expect(scenario.stateSet("active").success).toBe(true)
      expect(scenario.authenticate(access.session.token).success).toBe(false)
      expect(scenario.authenticate(access.impersonation.token).success).toBe(false)
      expect(scenario.refresh(access.refreshToken).success).toBe(false)
      expect(scenario.refresh(access.impersonationRefreshToken).success).toBe(false)
      expect(scenario.codeRedeem(access.code).success).toBe(false)
      expect(scenario.authenticate(otherSession.token).success).toBe(true)
      expect(scenario.refresh(otherRefreshToken).success).toBe(true)
      expect(scenario.authenticate(scenario.sessionOpen("target-user").token).success).toBe(true)
    })
  })
}

test("deleting a user ends all access", async () => {
  await withScenario(async (scenario) => {
    accessOpen(scenario)
    expect((await scenario.remove()).success).toBe(true)
    expect(scenario.liveAccess()).toEqual(nothing)
  })
})

test("an automatic lockout revokes nothing", async () => {
  await withScenario((scenario) => {
    accessOpen(scenario)
    const before = scenario.liveAccess()
    scenario.lockByFailures()
    expect(scenario.stateRead()).toBe("locked")
    expect(scenario.liveAccess()).toEqual(before)
  })
})

for (const state of ["locked", "suspended", "inactive"] as const) {
  test(`an administrator turns an automatic lockout into ${state}, which does not expire`, async () => {
    await withScenario((scenario) => {
      const session = scenario.sessionOpen("target-user")
      const refreshToken = scenario.refreshTokenCreate(session.token)
      scenario.lockByFailures()

      expect(scenario.stateSet(state).success).toBe(true)
      expect(scenario.liveAccess()).toEqual(nothing)

      scenario.testkit.advance(60 * 60 * 1_000)
      expect(scenario.signIn("target-user").success).toBe(false)
      expect(scenario.stateRead()).toBe(state)

      expect(scenario.stateSet("active").success).toBe(true)
      expect(scenario.authenticate(session.token).success).toBe(false)
      expect(scenario.refresh(refreshToken).success).toBe(false)
      expect(scenario.signIn("target-user").success).toBe(true)
    })
  })
}

test("an administrator lock cannot be set a second time", async () => {
  await withScenario((scenario) => {
    expect(scenario.stateSet("locked").success).toBe(true)
    expect(scenario.stateSet("locked").success).toBe(false)
  })
})

for (const state of ["locked", "suspended", "inactive"] as const) {
  test(`a user moved to ${state} while a password sign-in runs gets no session, also not later`, async () => {
    await withScenario((scenario) => {
      const request = scenario.runtimeInterrupted(() => expect(scenario.stateSet(state).success).toBe(true))
      const login = passwordLogin({
        context: scenario.anonymous,
        database: scenario.database,
        input: { identifier: "target-user", password },
        realmId: scenario.realmId,
        runtime: request.runtime,
        sessionCreate: sessionPasswordCreate(),
      })
      expect(request.interrupted()).toBe(true)
      expect(login).toMatchObject({ success: false, code: "passwords.unauthorized" })
      expect(scenario.stateSet("active").success).toBe(true)
      expect(scenario.liveAccess()).toEqual(nothing)
    })
  })

  test(`a user moved to ${state} between an email code request and its use gets no session, also not later`, async () => {
    await withScenario((scenario) => {
      const submit = scenario.emailCodeStart()
      expect(scenario.stateSet(state).success).toBe(true)
      expect(submit().success).toBe(false)
      expect(scenario.stateSet("active").success).toBe(true)
      expect(submit().success).toBe(false)
      expect(scenario.liveAccess()).toEqual(nothing)
    })
  })

  test(`a user moved to ${state} while a token refresh runs gets no token, also not later`, async () => {
    await withScenario((scenario) => {
      const refreshToken = scenario.refreshTokenCreate(scenario.sessionOpen("target-user").token)
      const request = scenario.runtimeInterrupted(() => expect(scenario.stateSet(state).success).toBe(true))
      const refreshed = scenario.refresh(refreshToken, request.runtime)
      expect(request.interrupted()).toBe(true)
      expect(refreshed).toMatchObject({ success: false, code: "oidc.invalid-grant" })
      expect(scenario.stateSet("active").success).toBe(true)
      expect(scenario.refresh(refreshToken).success).toBe(false)
      expect(scenario.liveAccess()).toEqual(nothing)
    })
  })
}
