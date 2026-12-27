import { expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { eq } from "drizzle-orm"
import { authorizationActorContextCreate } from "../../src/features/authorization/domain/authorizationActorContextCreate.js"
import { impersonationStart } from "../../src/features/impersonation/actions/impersonationStart.js"
import { oidcAuthorizationCodeRedeem } from "../../src/features/oidc/actions/oidcAuthorizationCodeRedeem.js"
import { oidcAuthorizationRequestAuthorize } from "../../src/features/oidc/actions/oidcAuthorizationRequestAuthorize.js"
import { oidcClientCreate } from "../../src/features/oidc/actions/oidcClientCreate.js"
import { oidcSigningKeyCreate } from "../../src/features/oidc/actions/oidcSigningKeyCreate.js"
import { oidcTokenIntrospect } from "../../src/features/oidc/actions/oidcTokenIntrospect.js"
import { oidcTokenIssue } from "../../src/features/oidc/actions/oidcTokenIssue.js"
import { oidcUserInfoGet } from "../../src/features/oidc/actions/oidcUserInfoGet.js"
import { organizationCreate } from "../../src/features/organizations/actions/organizationCreate.js"
import { organizationMembershipCreate } from "../../src/features/organizations/actions/organizationMembershipCreate.js"
import { passwordEmailVerify } from "../../src/features/passwords/actions/passwordEmailVerify.js"
import { passwordLogin } from "../../src/features/passwords/actions/passwordLogin.js"
import { passwordRegister } from "../../src/features/passwords/actions/passwordRegister.js"
import { passwordLockoutTable } from "../../src/features/passwords/persistence/passwordLockoutTable.js"
import { projectCreate } from "../../src/features/projects/actions/projectCreate.js"
import { projectRoleCreate } from "../../src/features/projects/actions/projectRoleCreate.js"
import { projectUserAssignmentCreate } from "../../src/features/projects/actions/projectUserAssignmentCreate.js"
import { realmBootstrapAdminCreate } from "../../src/features/realms/actions/realmBootstrapAdminCreate.js"
import { realmCreate } from "../../src/features/realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../../src/features/realms/domain/realmSystemContextCreate.js"
import { realmTenantContextCreate } from "../../src/features/realms/domain/realmTenantContextCreate.js"
import { sessionAuthenticate } from "../../src/features/sessions/actions/sessionAuthenticate.js"
import { sessionIssue } from "../../src/features/sessions/actions/sessionIssue.js"
import { sessionPasswordCreate } from "../../src/features/sessions/actions/sessionPasswordCreate.js"
import { sessionRecentResume } from "../../src/features/sessions/actions/sessionRecentResume.js"
import { sessionRotate } from "../../src/features/sessions/actions/sessionRotate.js"
import { userLifecycleSet } from "../../src/features/users/actions/userLifecycleSet.js"
import { userTable } from "../../src/features/users/persistence/userTable.js"
import { type StorageDatabase, storageDatabaseOpen } from "../../src/platform/storage/storageDatabaseOpen.js"
import { platformTestkitCreate } from "../../src/platform/testkit/platformTestkitCreate.js"

const password = "Correct Horse 12"
const encryptionSecret = "user-state-token-secret"
const redirectUri = "https://client.example/callback"
const verifier = "verifier-abcdefghijklmnopqrstuvwxyz-0123456789._~"

async function withScenario(operation: (scenario: ReturnType<typeof scenarioCreate>) => void) {
  const directory = await mkdtemp(join(tmpdir(), "authworks-user-state-token-"))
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

/** A realm with a signed-in user, a signed-in administrator and an OIDC client of a project with a role. */
function scenarioCreate(database: StorageDatabase, testkit: ReturnType<typeof platformTestkitCreate>) {
  const runtime = testkit.runtime
  const system = realmSystemContextCreate()
  const realmId = resultData(
    realmCreate({ context: system, database, input: { domain: "state.example.com", name: "State" } }),
  ).realm.id
  const anonymous = realmTenantContextCreate(realmId, "anonymous")

  function userSignUp(userName: string) {
    let verification = ""
    resultData(
      passwordRegister({
        context: anonymous,
        database,
        input: { email: `${userName}@example.com`, password, profile: {}, userName },
        realmId,
        onVerificationToken: (delivery) => {
          verification = delivery.token
        },
      }),
    )
    resultData(passwordEmailVerify({ context: anonymous, database, input: { token: verification }, realmId }))
    const login = resultData(passwordSignIn(userName, password))
    if (login.session === undefined) throw new Error("No session")
    return { userId: login.authentication.userId, sessionId: login.session.session.id, token: login.session.token }
  }

  function passwordSignIn(identifier: string, value: string) {
    return passwordLogin({
      context: anonymous,
      database,
      input: { identifier, password: value },
      realmId,
      runtime,
      sessionCreate: sessionPasswordCreate(),
    })
  }

  const user = userSignUp("member")
  const admin = userSignUp("administrator")
  const organizationId = resultData(
    organizationCreate({
      context: system,
      database,
      input: { name: "Operations", ownerUserId: admin.userId },
      realmId,
    }),
  ).organization.id
  resultData(
    organizationMembershipCreate({
      context: system,
      database,
      input: { roles: ["member"], userId: user.userId },
      organizationId,
      realmId,
    }),
  )
  const projectId = resultData(
    projectCreate({ context: system, database, input: { name: "Roles", organizationId }, realmId }),
  ).project.id
  resultData(
    projectRoleCreate({
      context: system,
      database,
      input: { displayName: "Reader", key: "reader" },
      projectId,
      realmId,
    }),
  )
  resultData(
    projectUserAssignmentCreate({
      context: system,
      database,
      input: { roleKeys: ["reader"], userId: user.userId },
      projectId,
      realmId,
    }),
  )
  const client = resultData(
    oidcClientCreate({
      context: system,
      database,
      input: {
        allowedScopes: ["openid", "offline_access"],
        clientType: "public",
        name: "State client",
        redirectUris: [redirectUri],
        trusted: true,
      },
      realmId,
    }),
  ).client
  const roleClient = resultData(
    oidcClientCreate({
      context: system,
      database,
      input: {
        accessTokenRoleAssertion: true,
        allowedScopes: ["openid", "offline_access"],
        clientType: "public",
        name: "Role client",
        projectId,
        redirectUris: [redirectUri],
        trusted: true,
      },
      realmId,
    }),
  ).client
  resultData(oidcSigningKeyCreate({ context: system, database, encryptionSecret, realmId }))

  function codeCreate(sessionToken: string, clientId = client.id) {
    return resultData(
      oidcAuthorizationRequestAuthorize({
        database,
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
      }),
    ).code
  }
  const codeExchange = (code: string, clientId = client.id) =>
    oidcTokenIssue({
      database,
      encryptionSecret,
      input: {
        client_id: clientId,
        code,
        code_verifier: verifier,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
      },
      realmId,
      runtime,
    })
  const codeRedeem = (code: string) =>
    oidcAuthorizationCodeRedeem({
      database,
      encryptionSecret,
      input: { client_id: client.id, code, code_verifier: verifier, redirect_uri: redirectUri },
      realmId,
      runtime,
    })
  const refresh = (refreshToken: string, clientId = client.id) =>
    oidcTokenIssue({
      database,
      encryptionSecret,
      input: { client_id: clientId, grant_type: "refresh_token", refresh_token: refreshToken },
      realmId,
      runtime,
    })
  const userInfo = (token: string) => oidcUserInfoGet({ database, realmId, runtime, token })
  const introspectionActive = (token: string, clientId = client.id) =>
    resultData(oidcTokenIntrospect({ database, input: { client_id: clientId, token }, realmId, runtime })).active
  const authenticates = (token: string) => sessionAuthenticate({ database, realmId, runtime, token }).success

  /** Everything an already signed-in session holds: the session, two unused codes and a token pair. */
  function grantCreate(sessionToken: string, clientId = client.id) {
    const tokens = resultData(codeExchange(codeCreate(sessionToken, clientId), clientId))
    if (tokens.refresh_token === undefined) throw new Error("No refresh token")
    return {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      exchangeCode: codeCreate(sessionToken, clientId),
      redeemCode: codeCreate(sessionToken, clientId),
    }
  }

  function userStateSet(userId: string, state: "active" | "inactive" | "locked" | "suspended") {
    resultData(userLifecycleSet({ context: system, database, input: { state }, realmId, runtime, userId }))
  }

  function lockByFailures(userName: string) {
    for (let attempt = 0; attempt < 5; attempt += 1) passwordSignIn(userName, "Wrong Horse 12")
  }

  function impersonate(impersonatorId: string) {
    const started = resultData(
      impersonationStart({
        actor: authorizationActorContextCreate({
          actorId: impersonatorId,
          assurance: "multi_factor",
          authenticationMethod: "trusted",
          realmId,
          kind: "user",
        }),
        database,
        durationMs: 10 * 60 * 1_000,
        organizationId,
        realmId,
        reason: "Support case",
        runtime,
        targetUserId: user.userId,
      }),
    )
    return started
  }

  return {
    admin,
    authenticates,
    client,
    codeExchange,
    codeRedeem,
    database,
    grantCreate,
    impersonate,
    introspectionActive,
    lockByFailures,
    organizationId,
    passwordSignIn,
    realmId,
    refresh,
    roleClient,
    runtime,
    testkit,
    user,
    userInfo,
    userStateSet,
  }
}

type Scenario = ReturnType<typeof scenarioCreate>

const blockedStates: Record<string, (scenario: Scenario, userId: string) => void> = {
  "locked by an administrator": (scenario, userId) => scenario.userStateSet(userId, "locked"),
  suspended: (scenario, userId) => scenario.userStateSet(userId, "suspended"),
  inactive: (scenario, userId) => scenario.userStateSet(userId, "inactive"),
  "locked without a recorded cause": (scenario, userId) => {
    scenario.database.db.update(userTable).set({ state: "locked" }).where(eq(userTable.id, userId)).run()
  },
  deleted: (scenario, userId) => {
    scenario.database.db
      .update(userTable)
      .set({ state: "deleted", deletedAt: scenario.runtime.now() })
      .where(eq(userTable.id, userId))
      .run()
  },
}

function grantExpectRejected(scenario: Scenario, sessionToken: string, grant: ReturnType<Scenario["grantCreate"]>) {
  expect(scenario.authenticates(sessionToken)).toBe(false)
  expect(scenario.codeRedeem(grant.redeemCode)).toMatchObject({ success: false, code: "oidc.invalid-grant" })
  expect(scenario.codeExchange(grant.exchangeCode)).toMatchObject({ success: false, code: "oidc.invalid-grant" })
  expect(scenario.refresh(grant.refreshToken)).toMatchObject({ success: false, code: "oidc.invalid-grant" })
  expect(scenario.userInfo(grant.accessToken).success).toBe(false)
  expect(scenario.introspectionActive(grant.accessToken)).toBe(false)
  expect(scenario.introspectionActive(grant.refreshToken)).toBe(false)
}

function grantExpectUsable(scenario: Scenario, sessionToken: string, grant: ReturnType<Scenario["grantCreate"]>) {
  expect(scenario.authenticates(sessionToken)).toBe(true)
  expect(scenario.introspectionActive(grant.accessToken)).toBe(true)
  expect(scenario.introspectionActive(grant.refreshToken)).toBe(true)
  expect(scenario.userInfo(grant.accessToken).success).toBe(true)
  expect(scenario.codeRedeem(grant.redeemCode).success).toBe(true)
  expect(scenario.codeExchange(grant.exchangeCode).success).toBe(true)
  expect(scenario.refresh(grant.refreshToken).success).toBe(true)
}

test("an active user can use the session, codes, tokens and an impersonation", async () => {
  await withScenario((scenario) => {
    grantExpectUsable(scenario, scenario.user.token, scenario.grantCreate(scenario.user.token))
    const impersonation = scenario.impersonate(scenario.admin.userId)
    grantExpectUsable(scenario, impersonation.token, scenario.grantCreate(impersonation.token))
  })
})

for (const [name, block] of Object.entries(blockedStates)) {
  test(`a user who is ${name} cannot use the session, codes or tokens`, async () => {
    await withScenario((scenario) => {
      const grant = scenario.grantCreate(scenario.user.token)
      block(scenario, scenario.user.userId)
      grantExpectRejected(scenario, scenario.user.token, grant)
    })
  })

  test(`an impersonation stops when the impersonating administrator is ${name}`, async () => {
    await withScenario((scenario) => {
      const impersonation = scenario.impersonate(scenario.admin.userId)
      const grant = scenario.grantCreate(impersonation.token)
      block(scenario, scenario.admin.userId)
      grantExpectRejected(scenario, impersonation.token, grant)
    })
  })
}

test("an impersonation by the bootstrap administrator keeps working", async () => {
  await withScenario((scenario) => {
    const bootstrap = resultData(
      realmBootstrapAdminCreate({
        context: realmSystemContextCreate(),
        database: scenario.database,
        realmId: scenario.realmId,
      }),
    )
    const session = resultData(
      sessionIssue({
        assurance: "multi_factor",
        authenticationMethod: "impersonation",
        database: scenario.database,
        impersonationPermissions: [],
        impersonationReason: "Bootstrap support",
        impersonatorId: bootstrap.bootstrapAdmin.adminId,
        realmId: scenario.realmId,
        runtime: scenario.runtime,
        userId: scenario.user.userId,
      }),
    )
    grantExpectUsable(scenario, session.token, scenario.grantCreate(session.token))
  })
})

for (const expired of [false, true]) {
  const when = expired ? "after it has expired" : "while it runs"

  test(`an automatic lockout keeps existing sessions and tokens usable ${when}`, async () => {
    await withScenario((scenario) => {
      const grant = scenario.grantCreate(scenario.user.token)
      scenario.lockByFailures("member")
      if (expired) {
        scenario.testkit.advance(16 * 60 * 1_000)
        // The access token and codes have expired; the refresh token and session have not.
        expect(scenario.authenticates(scenario.user.token)).toBe(true)
        expect(scenario.refresh(grant.refreshToken).success).toBe(true)
        return
      }
      grantExpectUsable(scenario, scenario.user.token, grant)
      expect(scenario.passwordSignIn("member", password).success).toBe(false)
    })
  })

  test(`an administrator's automatic lockout keeps the impersonation usable ${when}`, async () => {
    await withScenario((scenario) => {
      const impersonation = scenario.impersonate(scenario.admin.userId)
      const grant = scenario.grantCreate(impersonation.token)
      scenario.lockByFailures("administrator")
      // An impersonation lasts at most 15 minutes, so "expired" means a shorter lockout has passed.
      if (expired) {
        scenario.database.db
          .update(passwordLockoutTable)
          .set({ lockedUntil: scenario.runtime.now() - 1 })
          .run()
      }
      grantExpectUsable(scenario, impersonation.token, grant)
    })
  })
}

test("a new session is refused while an automatic lockout runs", async () => {
  await withScenario((scenario) => {
    scenario.lockByFailures("member")
    expect(
      sessionIssue({
        assurance: "authenticated",
        authenticationMethod: "password",
        database: scenario.database,
        realmId: scenario.realmId,
        runtime: scenario.runtime,
        userId: scenario.user.userId,
      }),
    ).toMatchObject({ success: false, code: "sessions.unauthorized" })
  })
})

test("a locked out administrator cannot start a new impersonation", async () => {
  await withScenario((scenario) => {
    scenario.lockByFailures("administrator")
    expect(() => scenario.impersonate(scenario.admin.userId)).toThrow()
  })
})

test("a session can still be rotated and resumed during an automatic lockout", async () => {
  await withScenario((scenario) => {
    const second = resultData(scenario.passwordSignIn("member", password)).session
    if (second === undefined) throw new Error("No session")
    scenario.lockByFailures("member")
    const rotated = resultData(
      sessionRotate({
        database: scenario.database,
        realmId: scenario.realmId,
        runtime: scenario.runtime,
        token: scenario.user.token,
      }),
    )
    expect(
      sessionRecentResume({
        database: scenario.database,
        realmId: scenario.realmId,
        runtime: scenario.runtime,
        sessionId: second.session.id,
        token: rotated.token,
      }).success,
    ).toBe(true)
  })
})

test("project roles stay in UserInfo and tokens during an automatic lockout", async () => {
  await withScenario((scenario) => {
    const session = resultData(
      sessionIssue({
        assurance: "authenticated",
        authenticationMethod: "password",
        database: scenario.database,
        organizationId: scenario.organizationId,
        realmId: scenario.realmId,
        runtime: scenario.runtime,
        userId: scenario.user.userId,
      }),
    )
    const grant = scenario.grantCreate(session.token, scenario.roleClient.id)
    scenario.lockByFailures("member")
    const claims = resultData(scenario.userInfo(grant.accessToken))
    expect(JSON.stringify(claims)).toContain("reader")
    const tokens = resultData(scenario.refresh(grant.refreshToken, scenario.roleClient.id))
    expect(Buffer.from(tokens.access_token.split(".")[1] ?? "", "base64url").toString()).toContain("reader")
    expect(scenario.codeExchange(grant.exchangeCode, scenario.roleClient.id).success).toBe(true)
  })
})

for (const state of ["suspended", "inactive", "initial", "deleted"] as const) {
  test(`a ${state} user can neither rotate nor resume a session`, async () => {
    await withScenario((scenario) => {
      const { database, realmId, runtime } = scenario
      const second = resultData(scenario.passwordSignIn("member", password)).session
      if (second === undefined) throw new Error("No session")
      // Written directly, so that the state alone has to refuse: the sessions are not revoked.
      database.db
        .update(userTable)
        .set({ state, deletedAt: state === "deleted" ? runtime.now() : null })
        .where(eq(userTable.id, scenario.user.userId))
        .run()
      const token = scenario.user.token
      expect(sessionRotate({ database, realmId, runtime, token }).success).toBe(false)
      expect(sessionRecentResume({ database, realmId, runtime, sessionId: second.session.id, token }).success).toBe(
        false,
      )
    })
  })
}
