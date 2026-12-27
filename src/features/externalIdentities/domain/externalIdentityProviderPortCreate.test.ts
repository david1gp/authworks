import { expect, test } from "bun:test"
import { generateKeyPairSync, sign } from "node:crypto"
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
