import { describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import * as v from "valibot"
import { externalIdentityProviderCreate } from "../../src/features/externalIdentities/actions/externalIdentityProviderCreate.js"
import type { ExternalIdentityProviderPort } from "../../src/features/externalIdentities/domain/externalIdentityProviderPort.js"
import { externalIdentityServerAppCreate } from "../../src/features/externalIdentities/server/externalIdentityServerAppCreate.js"
import { mfaChallengeComplete } from "../../src/features/mfa/actions/mfaChallengeComplete.js"
import { mfaChallengeRead } from "../../src/features/mfa/actions/mfaChallengeRead.js"
import { mfaTotpEnrollmentConfirm } from "../../src/features/mfa/actions/mfaTotpEnrollmentConfirm.js"
import { mfaTotpEnrollmentStart } from "../../src/features/mfa/actions/mfaTotpEnrollmentStart.js"
import { mfaTotpCodeCreate } from "../../src/features/mfa/domain/mfaTotpCodeCreate.js"
import { oidcClientCreate } from "../../src/features/oidc/actions/oidcClientCreate.js"
import { oidcSigningKeyCreate } from "../../src/features/oidc/actions/oidcSigningKeyCreate.js"
import { oidcJwtVerify } from "../../src/features/oidc/domain/oidcJwtVerify.js"
import { oidcTokenResponseSchema } from "../../src/features/oidc/public/oidcTokenResponseSchema.js"
import { oidcServerAppCreate } from "../../src/features/oidc/server/oidcServerAppCreate.js"
import { passwordEmailVerify } from "../../src/features/passwords/actions/passwordEmailVerify.js"
import { passwordLogin } from "../../src/features/passwords/actions/passwordLogin.js"
import { passwordRegister } from "../../src/features/passwords/actions/passwordRegister.js"
import { realmCreate } from "../../src/features/realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../../src/features/realms/domain/realmSystemContextCreate.js"
import { realmTenantContextCreate } from "../../src/features/realms/domain/realmTenantContextCreate.js"
import { sessionPasswordCreate } from "../../src/features/sessions/actions/sessionPasswordCreate.js"
import { sessionBrowserModeHeaderName } from "../../src/features/sessions/public/sessionBrowserModeHeaderName.js"
import { resultCreate } from "../../src/platform/errors/resultCreate.js"
import { storageDatabaseOpen } from "../../src/platform/storage/storageDatabaseOpen.js"
import { platformTestkitCreate } from "../../src/platform/testkit/platformTestkitCreate.js"

const domain = "fresh-login.example.com"
const origin = `https://${domain}`
const redirectUri = "https://client.example/callback"
const systemSecret = "fresh-login-secret"
const password = "Correct Horse 12"
const verifier = "verifier-abcdefghijklmnopqrstuvwxyz-0123456789._~"

async function withSetup(operation: (setup: Awaited<ReturnType<typeof setupCreate>>) => Promise<void>) {
  const directory = await mkdtemp(join(tmpdir(), "authworks-oidc-fresh-"))
  const testkit = platformTestkitCreate()
  const opened = storageDatabaseOpen(join(directory, "authworks.sqlite"), testkit.runtime)
  if (!opened.success) throw new Error(opened.errorMessage)
  try {
    await operation(await setupCreate(opened.data, testkit))
  } finally {
    opened.data.close()
    await rm(directory, { force: true, recursive: true })
  }
}

async function setupCreate(
  database: Extract<ReturnType<typeof storageDatabaseOpen>, { success: true }>["data"],
  testkit: ReturnType<typeof platformTestkitCreate>,
) {
  const realm = realmCreate({
    context: realmSystemContextCreate(),
    database,
    input: { domain, name: "Fresh login" },
  })
  if (!realm.success) throw new Error(realm.errorMessage)
  const realmId = realm.data.realm.id
  const context = realmTenantContextCreate(realmId, "anonymous")
  let verificationToken = ""
  const registered = passwordRegister({
    context,
    database,
    input: { email: "fresh@example.com", password, profile: {}, userName: "fresh-user" },
    onVerificationToken: (delivery) => {
      verificationToken = delivery.token
    },
    realmId,
  })
  if (!registered.success) throw new Error(registered.errorMessage)
  passwordEmailVerify({ context, database, input: { token: verificationToken }, realmId })
  const client = oidcClientCreate({
    context: realmSystemContextCreate(),
    database,
    input: { clientType: "confidential", name: "Fresh client", redirectUris: [redirectUri], trusted: true },
    realmId,
  })
  if (!client.success || client.data.clientSecret === undefined) throw new Error("The client could not be created.")
  const key = oidcSigningKeyCreate({
    context: realmSystemContextCreate(),
    database,
    encryptionSecret: systemSecret,
    realmId,
  })
  if (!key.success) throw new Error(key.errorMessage)
  const clientId = client.data.client.id
  const clientSecret = client.data.clientSecret
  const app = oidcServerAppCreate({ database, publicOrigin: origin, systemSecret })
  let totpSecret: string | undefined
  let userId = ""

  const passwordAttempt = () =>
    passwordLogin({
      context,
      database,
      input: { identifier: "fresh-user", password },
      realmId,
      sessionCreate: sessionPasswordCreate(),
    })

  /** A real sign-in as the hosted login performs it, including the second factor once enrolled. */
  const signIn = (): string => {
    testkit.advance(60_000)
    const login = passwordAttempt()
    if (!login.success) throw new Error(login.errorMessage)
    userId = login.data.authentication.userId
    if (login.data.session !== undefined) return login.data.session.token
    if (login.data.challenge === undefined || totpSecret === undefined) throw new Error("No session and no challenge.")
    // The second-factor page reads its choices with the challenge token before it asks for a code.
    const read = mfaChallengeRead({ database, realmId, token: login.data.challenge.token })
    expect(read.success && read.data.challenge.availableFactors).toEqual(["totp", "email_otp"])
    const code = mfaTotpCodeCreate(totpSecret, Math.floor(testkit.runtime.now() / 30_000))
    if (!code.success) throw new Error(code.errorMessage)
    const completed = mfaChallengeComplete({
      database,
      encryptionSecret: systemSecret,
      input: { code: code.data, token: login.data.challenge.token },
      realmId,
    })
    if (!completed.success || completed.data.session === undefined) throw new Error("The MFA sign-in failed.")
    return completed.data.session.token
  }

  const totpEnroll = () => {
    const enrolled = mfaTotpEnrollmentStart({ database, encryptionSecret: systemSecret, realmId, userId })
    if (!enrolled.success) throw new Error(enrolled.errorMessage)
    const code = mfaTotpCodeCreate(enrolled.data.secret, Math.floor(testkit.runtime.now() / 30_000))
    if (!code.success) throw new Error(code.errorMessage)
    const confirmed = mfaTotpEnrollmentConfirm({
      database,
      encryptionSecret: systemSecret,
      input: { code: code.data, enrollmentId: enrolled.data.enrollment.id },
      realmId,
      userId,
    })
    if (!confirmed.success) throw new Error(confirmed.errorMessage)
    totpSecret = enrolled.data.secret
  }

  const queryCreate = (extra: Record<string, string>) =>
    new URLSearchParams({
      client_id: clientId,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "openid",
      state: "fresh-state",
      ...extra,
    })

  const authorize = (extra: Record<string, string>, session?: string, accept = "text/html") =>
    app.request(`${origin}/oauth2/authorize?${queryCreate(extra)}`, {
      headers: { accept, ...(session === undefined ? {} : { cookie: `session=${session}` }) },
    })

  const resume = (interaction: Interaction, session: string) =>
    app.request(`${origin}/oauth2/authorize?interaction=${interaction.handle}`, {
      headers: { accept: "text/html", cookie: `oidc-interaction=${interaction.binding}; session=${session}` },
    })

  const idTokenClaims = async (code: string) => {
    const response = await app.request(`${origin}/oauth2/token`, {
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        code_verifier: verifier,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
      }).toString(),
      headers: { "content-type": "application/x-www-form-urlencoded" },
      method: "POST",
    })
    const token = v.parse(oidcTokenResponseSchema, await response.json())
    const claims = oidcJwtVerify(token.id_token, key.data.signingKey.publicJwk)
    if (!claims.success) throw new Error(claims.errorMessage)
    return claims.data as { acr: string; amr: string[]; auth_time: number }
  }

  return {
    app,
    authorize,
    database,
    idTokenClaims,
    realmId,
    resume,
    signIn,
    testkit,
    totpEnroll,
  }
}

type Interaction = { readonly binding: string; readonly handle: string }

function interactionRead(response: Response): Interaction {
  expect(response.status).toBe(302)
  const location = response.headers.get("location") ?? ""
  expect(location).toStartWith("/login?")
  return {
    binding: /oidc-interaction=([^;]+)/.exec(response.headers.get("set-cookie") ?? "")?.[1] ?? "",
    handle: new URL(location, origin).searchParams.get("interaction") ?? "",
  }
}

function callbackRead(response: Response): URL {
  expect(response.status).toBe(302)
  const location = response.headers.get("location") ?? ""
  expect(location).toStartWith(`${redirectUri}?`)
  const url = new URL(location)
  expect(url.searchParams.get("state")).toBe("fresh-state")
  return url
}

const freshRequests: readonly (readonly [string, Record<string, string>])[] = [
  ["prompt=login", { prompt: "login" }],
  ["prompt=select_account", { prompt: "select_account" }],
  ["max_age=0", { max_age: "0" }],
  ["a max_age the session has outlived", { max_age: "30" }],
]

describe("authorization requests that need a fresh sign-in", () => {
  for (const [name, params] of freshRequests) {
    test(`${name} with a session opens the login page and only a new sign-in completes it, once`, async () => {
      await withSetup(async (setup) => {
        const old = setup.signIn()
        setup.testkit.advance(60_000)
        const interaction = interactionRead(await setup.authorize(params, old))

        // Going back or replaying with the old session leads to the login page again, never to a code.
        for (let attempt = 0; attempt < 2; attempt += 1)
          expect(interactionRead(await setup.resume(interaction, old)).handle).toBe(interaction.handle)

        const fresh = setup.signIn()
        const callback = callbackRead(await setup.resume(interaction, fresh))
        const claims = await setup.idTokenClaims(callback.searchParams.get("code") ?? "")
        expect(claims.auth_time).toBe(Math.floor(setup.testkit.runtime.now() / 1_000))
        expect((await setup.resume(interaction, fresh)).status).toBe(400)
      })
    })

    test(`${name} without a session completes after signing in`, async () => {
      await withSetup(async (setup) => {
        const interaction = interactionRead(await setup.authorize(params))
        const callback = callbackRead(await setup.resume(interaction, setup.signIn()))
        expect(callback.searchParams.get("code")).toBeString()
      })
    })
  }

  test("a max_age the session still satisfies issues the code directly", async () => {
    await withSetup(async (setup) => {
      const session = setup.signIn()
      setup.testkit.advance(60_000)
      expect(callbackRead(await setup.authorize({ max_age: "3600" }, session)).searchParams.get("code")).toBeString()
    })
  })

  test("a session signed in before the request never satisfies the interaction", async () => {
    await withSetup(async (setup) => {
      const interaction = interactionRead(await setup.authorize({ prompt: "login" }))
      // Same instant as the request: not after it.
      const login = passwordSessionAt(setup)
      expect(interactionRead(await setup.resume(interaction, login)).handle).toBe(interaction.handle)
    })
  })

  test("a fresh sign-in with a second factor completes and is named in the ID token", async () => {
    await withSetup(async (setup) => {
      const old = setup.signIn()
      setup.totpEnroll()
      const interaction = interactionRead(await setup.authorize({ prompt: "login" }, old))
      const callback = callbackRead(await setup.resume(interaction, setup.signIn()))
      const claims = await setup.idTokenClaims(callback.searchParams.get("code") ?? "")
      expect(claims.acr).toBe("multi_factor")
      expect(claims.amr).toEqual(["password", "totp"])
    })
  })

  for (const existing of [true, false]) {
    test(`a sign-in at an external provider ${existing ? "with" : "without"} a session is a fresh sign-in`, async () => {
      await withSetup(async (setup) => {
        const external = externalSignInCreate(setup)
        const old = existing ? await external(undefined) : undefined
        setup.testkit.advance(60_000)
        const interaction = interactionRead(await setup.authorize({ prompt: "login" }, old))
        if (old !== undefined) interactionRead(await setup.resume(interaction, old))
        setup.testkit.advance(60_000)
        const callback = callbackRead(await setup.resume(interaction, await external(interaction.handle)))
        const claims = await setup.idTokenClaims(callback.searchParams.get("code") ?? "")
        expect(claims.amr).toEqual(["external_identity"])
      })
    })

    test(`an expired interaction ${existing ? "with" : "without"} a session issues nothing`, async () => {
      await withSetup(async (setup) => {
        const old = existing ? setup.signIn() : undefined
        const interaction = interactionRead(await setup.authorize({ prompt: "login" }, old))
        setup.testkit.advance(11 * 60_000)
        const response = await setup.resume(interaction, setup.signIn())
        expect(response.status).toBe(400)
        expect(response.headers.get("location")).toBeNull()
      })
    })
  }

  test("a fresh sign-in comes before consent, and the consent endpoint cannot skip it", async () => {
    await withSetup(async (setup) => {
      const old = setup.signIn()
      const params = { prompt: "login consent" }
      const interaction = interactionRead(await setup.authorize(params, old))
      const skipped = await setup.app.request(`${origin}/oauth2/consent`, {
        body: JSON.stringify({ decision: "approve", interaction: interaction.handle }),
        headers: {
          accept: "application/json",
          authorization: `Bearer ${old}`,
          "content-type": "application/json",
          cookie: `oidc-interaction=${interaction.binding}`,
        },
        method: "POST",
      })
      expect(skipped.status).toBe(400)
      const resumed = await setup.resume(interaction, setup.signIn())
      expect(resumed.headers.get("location")).toStartWith("/consent?")
    })
  })

  test("an API request with a session is still answered interaction_required", async () => {
    await withSetup(async (setup) => {
      const response = await setup.authorize({ prompt: "login" }, setup.signIn(), "application/json")
      expect(response.status).toBe(400)
      expect(await response.json()).toMatchObject({ error: "interaction_required" })
    })
  })
})

describe("prompt=none", () => {
  test("without a session returns login_required to the application", async () => {
    await withSetup(async (setup) => {
      const callback = callbackRead(await setup.authorize({ prompt: "none" }))
      expect(callback.searchParams.get("error")).toBe("login_required")
      expect(callback.searchParams.has("code")).toBe(false)
    })
  })

  test("with a session issues the code, or login_required once max_age is outlived", async () => {
    await withSetup(async (setup) => {
      const session = setup.signIn()
      setup.testkit.advance(60_000)
      expect(callbackRead(await setup.authorize({ prompt: "none" }, session)).searchParams.get("code")).toBeString()
      const stale = callbackRead(await setup.authorize({ max_age: "30", prompt: "none" }, session))
      expect(stale.searchParams.get("error")).toBe("login_required")
    })
  })

  for (const session of [true, false]) {
    test(`never redirects to an unregistered redirect URI ${session ? "with" : "without"} a session`, async () => {
      await withSetup(async (setup) => {
        const token = session ? setup.signIn() : undefined
        setup.testkit.advance(60_000)
        const unregistered: Record<string, string>[] = [
          { redirect_uri: "https://evil.example/callback" },
          { client_id: "unknown-client" },
        ]
        for (const extra of unregistered) {
          const response = await setup.authorize({ ...extra, max_age: "1", prompt: "none" }, token)
          expect(response.status).toBe(400)
          expect(response.headers.get("location")).toBeNull()
        }
      })
    })
  }
})

describe("acr_values=multi_factor", () => {
  const params = { acr_values: "multi_factor" }

  test("with a single-factor session and a TOTP factor leads through the second factor", async () => {
    await withSetup(async (setup) => {
      const old = setup.signIn()
      setup.totpEnroll()
      const interaction = interactionRead(await setup.authorize(params, old))
      interactionRead(await setup.resume(interaction, old))
      const callback = callbackRead(await setup.resume(interaction, setup.signIn()))
      const claims = await setup.idTokenClaims(callback.searchParams.get("code") ?? "")
      expect(claims.acr).toBe("multi_factor")
      expect(claims.amr).toEqual(["password", "totp"])
    })
  })

  test("without a session and with a TOTP factor completes after both factors", async () => {
    await withSetup(async (setup) => {
      setup.signIn()
      setup.totpEnroll()
      const interaction = interactionRead(await setup.authorize(params))
      const callback = callbackRead(await setup.resume(interaction, setup.signIn()))
      expect((await setup.idTokenClaims(callback.searchParams.get("code") ?? "")).acr).toBe("multi_factor")
    })
  })

  test("with a multi-factor session issues the code directly", async () => {
    await withSetup(async (setup) => {
      setup.signIn()
      setup.totpEnroll()
      expect(callbackRead(await setup.authorize(params, setup.signIn())).searchParams.get("code")).toBeString()
    })
  })

  test("with a session and no second factor returns a protocol error to the application", async () => {
    await withSetup(async (setup) => {
      const session = setup.signIn()
      const callback = callbackRead(await setup.authorize(params, session))
      expect(callback.searchParams.get("error")).toBe("unmet_authentication_requirements")
      const silent = callbackRead(await setup.authorize({ ...params, prompt: "none" }, session))
      expect(silent.searchParams.get("error")).toBe("unmet_authentication_requirements")
      const api = await setup.authorize(params, session, "application/json")
      expect(api.status).toBe(400)
      expect(await api.json()).toMatchObject({ error: "unmet_authentication_requirements" })
    })
  })

  test("without a session and no second factor ends with a protocol error after one sign-in", async () => {
    await withSetup(async (setup) => {
      const interaction = interactionRead(await setup.authorize(params))
      const session = setup.signIn()
      const callback = callbackRead(await setup.resume(interaction, session))
      expect(callback.searchParams.get("error")).toBe("unmet_authentication_requirements")
      expect((await setup.resume(interaction, session)).status).toBe(400)
    })
  })

  test("with prompt=none and an enrolled factor returns interaction_required", async () => {
    await withSetup(async (setup) => {
      const session = setup.signIn()
      setup.totpEnroll()
      const callback = callbackRead(await setup.authorize({ ...params, prompt: "none" }, session))
      expect(callback.searchParams.get("error")).toBe("interaction_required")
    })
  })

  for (const [name, padding] of [
    ["below the 256 character limit", 10],
    ["above the 256 character limit", 300],
  ] as const) {
    const unknown = `urn:example:${"x".repeat(padding)}`

    test(`a list ${name} keeps the accepted single-factor alternative`, async () => {
      await withSetup(async (setup) => {
        const session = setup.signIn()
        for (const acr of [`multi_factor authenticated ${unknown}`, `${unknown} authenticated multi_factor`]) {
          const callback = callbackRead(await setup.authorize({ acr_values: acr }, session))
          expect(callback.searchParams.get("code")).toBeString()
        }
      })
    })

    test(`a list ${name} without the alternative still enforces multi_factor`, async () => {
      await withSetup(async (setup) => {
        const session = setup.signIn()
        const callback = callbackRead(await setup.authorize({ acr_values: `${unknown} multi_factor` }, session))
        expect(callback.searchParams.get("error")).toBe("unmet_authentication_requirements")
      })
    })
  }

  test("a list longer than 4096 characters is refused instead of being silently weakened", async () => {
    await withSetup(async (setup) => {
      const session = setup.signIn()
      const listCreate = (length: number) => "multi_factor authenticated ".padEnd(length, "x")
      expect(
        callbackRead(await setup.authorize({ acr_values: listCreate(4096) }, session)).searchParams.get("code"),
      ).toBeString()
      const refused = await setup.authorize({ acr_values: listCreate(4097) }, session)
      expect(refused.status).toBe(400)
      expect(refused.headers.get("location")).toBeNull()
    })
  })

  test("voluntary values this server cannot enforce do not change the request", async () => {
    await withSetup(async (setup) => {
      const session = setup.signIn()
      for (const acr of ["urn:example:gold", "x".repeat(300), "", "multi_factor authenticated"]) {
        const callback = callbackRead(await setup.authorize({ acr_values: acr }, session))
        expect(callback.searchParams.get("code")).toBeString()
      }
    })
  })
})

function passwordSessionAt(setup: Awaited<ReturnType<typeof setupCreate>>): string {
  const login = passwordLogin({
    context: realmTenantContextCreate(setup.realmId, "anonymous"),
    database: setup.database,
    input: { identifier: "fresh-user", password },
    realmId: setup.realmId,
    sessionCreate: sessionPasswordCreate(),
  })
  if (!login.success || login.data.session === undefined) throw new Error("The session could not be created.")
  return login.data.session.token
}

function externalSignInCreate(setup: Awaited<ReturnType<typeof setupCreate>>) {
  const port: ExternalIdentityProviderPort = {
    authorizationUrlCreate(_configuration, input) {
      return resultCreate(`https://provider.example/authorize?state=${encodeURIComponent(input.state)}`)
    },
    callbackExchange(_configuration, input) {
      return Promise.resolve(
        resultCreate({
          displayName: "External user",
          email: "external@example.com",
          emailVerified: true,
          externalSubject: "external-subject",
          ...(input.nonce === undefined ? {} : { nonce: input.nonce }),
          providerType: "google" as const,
          username: "external-user",
        }),
      )
    },
  }
  const provider = externalIdentityProviderCreate({
    allowDevelopmentFallback: true,
    context: realmSystemContextCreate(),
    database: setup.database,
    input: {
      allowAccountCreation: true,
      clientId: "external-client",
      clientSecret: "external-secret",
      displayName: "Google",
      redirectUri: `${origin}/callback`,
      type: "google",
    },
    realmId: setup.realmId,
  })
  if (!provider.success) throw new Error(provider.errorMessage)
  const app = externalIdentityServerAppCreate({
    allowDevelopmentFallback: true,
    browserMode: true,
    database: setup.database,
    providerPorts: { google: port },
    publicOrigin: origin,
  })
  const base = `${origin}/realms/${setup.realmId}/external-identity/${provider.data.provider.id}`
  return async (interaction: string | undefined): Promise<string> => {
    const start = await app.request(`${base}/start`, {
      body: JSON.stringify(interaction === undefined ? {} : { interaction }),
      headers: { "content-type": "application/json" },
      method: "POST",
    })
    const { authorizationUrl } = (await start.json()) as { authorizationUrl: string }
    const state = new URL(authorizationUrl).searchParams.get("state") ?? ""
    const callback = await app.request(`${base}/callback?code=provider-code&state=${encodeURIComponent(state)}`, {
      headers: { [sessionBrowserModeHeaderName]: "true" },
    })
    return /session=([^;]+)/.exec(callback.headers.get("set-cookie") ?? "")?.[1] ?? ""
  }
}
