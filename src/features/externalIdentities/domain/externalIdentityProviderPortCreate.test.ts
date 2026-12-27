import { expect, setSystemTime, test } from "bun:test"
import { generateKeyPairSync, sign } from "node:crypto"
import { externalIdentityProviderFailureRead } from "./externalIdentityProviderFailureRead.js"
import { externalIdentityProviderPortCreate } from "./externalIdentityProviderPortCreate.js"

const configuration = {
  clientId: "client-id",
  clientSecret: "client-secret",
  redirectUri: "https://app.test/callback",
  scopes: ["openid"],
}

function fetchCreate(handler: (url: string) => Response): typeof fetch {
  return Object.assign(async (input: string | URL | Request) => handler(String(input)), {
    preconnect: fetch.preconnect,
  })
}

function googleSignInCreate() {
  const keys = generateKeyPairSync("rsa", { modulusLength: 2048 })
  const state = { issuer: "", keyFetches: 0 }
  const port = externalIdentityProviderPortCreate({
    fetch: fetchCreate((url) => {
      if (url.endsWith("/certs")) {
        state.keyFetches += 1
        return Response.json({ keys: [{ ...keys.publicKey.export({ format: "jwk" }), kid: "google-key" }] })
      }
      if (url.endsWith("/userinfo")) return Response.json({ sub: "subject" })
      const header = Buffer.from(JSON.stringify({ alg: "RS256", kid: "google-key" })).toString("base64url")
      const payload = Buffer.from(
        JSON.stringify({
          aud: "client-id",
          exp: Math.floor(Date.now() / 1_000) + 600,
          iss: state.issuer,
          nonce: "nonce",
          sub: "subject",
        }),
      ).toString("base64url")
      const signature = sign("RSA-SHA256", Buffer.from(`${header}.${payload}`), keys.privateKey).toString("base64url")
      return Response.json({ access_token: "access-token", id_token: `${header}.${payload}.${signature}` })
    }),
  }).google
  if (port === undefined) throw new Error("missing google port")
  const run = (issuer: string) => {
    state.issuer = issuer
    return port.callbackExchange(
      { ...configuration, type: "google" },
      { code: "code", nonce: "nonce", pkceVerifier: "verifier" },
    )
  }
  return { run, state }
}

test("Google accepts exactly its two documented issuers and fetches the signing keys once", async () => {
  const { run, state } = googleSignInCreate()
  for (const issuer of ["https://accounts.google.com", "accounts.google.com"])
    expect(await run(issuer)).toMatchObject({ data: { issuer }, success: true })
  for (const issuer of ["http://accounts.google.com", "https://accounts.google.com/", "accounts.google.com.evil.test"])
    expect((await run(issuer)).success).toBe(false)
  expect(state.keyFetches).toBe(1)
})

const signingProviders = {
  apple: { issuer: "https://appleid.apple.com", jwk: { alg: "RS256", use: "sig" } },
  google: { issuer: "https://accounts.google.com", jwk: { alg: "RS256", use: "sig" } },
  // Microsoft publishes its signing keys without `alg`.
  microsoft: { issuer: "https://login.microsoftonline.com/tenant/v2.0", jwk: { use: "sig", x5t: "thumbprint" } },
  oidc: { issuer: "https://issuer.signing-keys.test", jwk: {} },
} as const

/** A sign-in against one provider; change `provider` to change what it signs and publishes. */
function signingScenarioCreate(type: keyof typeof signingProviders) {
  const { issuer, jwk } = signingProviders[type]
  const pairCreate = () => generateKeyPairSync("rsa", { modulusLength: 2048 })
  const published = pairCreate()
  const twin: { published?: typeof published } = {}
  const provider = { keyFetches: 0, published, signer: published, broken: false, twin }
  const fetcher = fetchCreate((url) => {
    if (url.endsWith("/.well-known/openid-configuration"))
      return Response.json({
        authorization_endpoint: `${issuer}/authorize`,
        issuer,
        jwks_uri: `${issuer}/jwks`,
        token_endpoint: `${issuer}/token`,
      })
    if (url.endsWith("/certs") || url.endsWith("/keys") || url.endsWith("/jwks")) {
      provider.keyFetches += 1
      const material = provider.broken ? {} : provider.published.publicKey.export({ format: "jwk" })
      const keys = [{ ...jwk, kty: "RSA", ...material, kid: "key" }]
      const second = provider.twin.published?.publicKey.export({ format: "jwk" })
      if (second !== undefined) keys.push({ ...jwk, ...second, kty: "RSA", kid: "key" })
      return Response.json({ keys })
    }
    if (url.endsWith("/userinfo")) return Response.json({ sub: "subject" })
    const header = Buffer.from(JSON.stringify({ alg: "RS256", kid: "key" })).toString("base64url")
    const payload = Buffer.from(
      JSON.stringify({
        aud: "client-id",
        exp: Math.floor(Date.now() / 1_000) + 600,
        iss: issuer,
        nonce: "nonce",
        sub: "subject",
      }),
    ).toString("base64url")
    const signature = sign("RSA-SHA256", Buffer.from(`${header}.${payload}`), provider.signer.privateKey)
    return Response.json({
      access_token: "access-token",
      id_token: `${header}.${payload}.${signature.toString("base64url")}`,
    })
  })
  const port = externalIdentityProviderPortCreate({ fetch: fetcher })[type]
  if (port === undefined) throw new Error("missing port")
  const applePrivateKey = generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey
  const signIn = async () => {
    const result = await port.callbackExchange(
      {
        ...configuration,
        ...(type === "apple"
          ? {
              appleKeyId: "apple-key",
              appleTeamId: "team",
              clientSecret: applePrivateKey.export({ format: "pem", type: "pkcs8" }).toString(),
            }
          : {}),
        ...(type === "oidc" ? { issuer } : {}),
        type,
      },
      { code: "code", nonce: "nonce", pkceVerifier: "verifier" },
    )
    return result.success ? "signed-in" : externalIdentityProviderFailureRead(result)
  }
  return { pairCreate, provider, signIn }
}

for (const type of ["apple", "google", "microsoft", "oidc"] as const) {
  test(`${type}: new key material under the same key ID is picked up once, forged tokens stay rejected`, async () => {
    const { pairCreate, provider, signIn } = signingScenarioCreate(type)
    const start = Date.now()
    try {
      setSystemTime(start)
      expect(await signIn()).toBe("signed-in")
      provider.published = pairCreate()
      provider.signer = provider.published
      setSystemTime(start + 30_000)
      expect(await signIn()).toBe("signed-in")
      expect(provider.keyFetches).toBe(2)
      provider.signer = pairCreate()
      for (let index = 0; index < 3; index += 1)
        expect(await signIn()).toEqual({ reason: "id_token_invalid", step: "id_token" })
      expect(provider.keyFetches).toBe(2)
      setSystemTime(start + 60_000)
      for (let index = 0; index < 3; index += 1)
        expect(await signIn()).toEqual({ reason: "id_token_invalid", step: "id_token" })
      expect(provider.keyFetches).toBe(3)
    } finally {
      setSystemTime()
    }
  })

  test(`${type}: sign-in works five seconds after the provider stops sending keys without material`, async () => {
    const { provider, signIn } = signingScenarioCreate(type)
    const start = Date.now()
    try {
      setSystemTime(start)
      provider.broken = true
      expect(await signIn()).toEqual({ providerStatus: 200, reason: "jwks_unavailable", step: "id_token" })
      provider.broken = false
      setSystemTime(start + 5_000)
      expect(await signIn()).toBe("signed-in")
    } finally {
      setSystemTime()
    }
  })
}

test("two keys under one key ID: a token signed by either is accepted and a third key stays rejected", async () => {
  const { pairCreate, provider, signIn } = signingScenarioCreate("google")
  const second = pairCreate()
  provider.twin.published = second
  for (const signer of [provider.published, second]) {
    provider.signer = signer
    expect(await signIn()).toBe("signed-in")
  }
  provider.signer = pairCreate()
  expect(await signIn()).toEqual({ reason: "id_token_invalid", step: "id_token" })
  expect(provider.keyFetches).toBe(1)
})

async function githubEmailGet(emails: readonly Record<string, unknown>[]) {
  const port = externalIdentityProviderPortCreate({
    fetch: fetchCreate((url) => {
      if (url === "https://api.github.com/user") return Response.json({ id: 1, email: null })
      if (url === "https://api.github.com/user/emails") return Response.json(emails)
      return Response.json({ access_token: "access-token" })
    }),
  }).github
  if (port === undefined) throw new Error("missing github port")
  const result = await port.callbackExchange(
    { ...configuration, type: "github" },
    { code: "code", pkceVerifier: "verifier" },
  )
  if (!result.success) throw new Error(result.errorMessage)
  return { email: result.data.email, emailVerified: result.data.emailVerified }
}

test("GitHub prefers the primary verified email over an earlier verified one", async () => {
  expect(
    await githubEmailGet([
      { email: "old@example.com", primary: false, verified: true },
      { email: "primary@example.com", primary: true, verified: true },
    ]),
  ).toEqual({ email: "primary@example.com", emailVerified: true })
})

test("GitHub uses the first verified email in its order when the primary is unverified", async () => {
  expect(
    await githubEmailGet([
      { email: "primary@example.com", primary: true, verified: false },
      { email: "first@example.com", primary: false, verified: true },
      { email: "second@example.com", primary: false, verified: true },
    ]),
  ).toEqual({ email: "first@example.com", emailVerified: true })
})

test("GitHub never uses an unverified primary email", async () => {
  expect(await githubEmailGet([{ email: "primary@example.com", primary: true, verified: false }])).toEqual({
    email: undefined,
    emailVerified: false,
  })
})
