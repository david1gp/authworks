import { createHash, randomBytes } from "node:crypto"

export type LiveRealmAdminAuthorizeResult = {
  readonly body: Record<string, unknown>
  readonly status: number
}

export type LiveRealmAdminTokenResult = {
  readonly body: Record<string, unknown>
  readonly status: number
}

type LiveRealmAdminAuthorizeInput = {
  readonly baseUrl: string
  readonly challenge: string
  readonly clientId: string
  readonly cookie: string
  readonly redirectUri: string
  readonly scope?: string
}

type LiveRealmAdminCodeExchangeInput = {
  readonly baseUrl: string
  readonly clientId: string
  readonly clientSecret: string
  readonly code: string
  readonly redirectUri: string
  readonly verifier: string
}

/** A fresh PKCE verifier and its S256 challenge. */
export function liveRealmAdminPkceCreate(): { readonly challenge: string; readonly verifier: string } {
  const verifier = randomBytes(48).toString("base64url")
  return { challenge: createHash("sha256").update(verifier, "utf8").digest("base64url"), verifier }
}

/**
 * Calls `/oauth2/authorize` with the signed-in session cookie and a JSON `Accept`, so the server answers with the
 * authorization code (or the protocol error) instead of redirecting a browser; the same shape the conformance tests use.
 */
export async function liveRealmAdminAuthorize(
  input: LiveRealmAdminAuthorizeInput,
): Promise<LiveRealmAdminAuthorizeResult> {
  const params = new URLSearchParams({
    client_id: input.clientId,
    code_challenge: input.challenge,
    code_challenge_method: "S256",
    redirect_uri: input.redirectUri,
    response_type: "code",
    scope: input.scope ?? "openid profile email",
    state: "live-realm-admin-state",
  })
  const response = await fetch(`${input.baseUrl}/oauth2/authorize?${params}`, {
    headers: { accept: "application/json", cookie: input.cookie },
    redirect: "manual",
  })
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>
  return { body, status: response.status }
}

/** Redeems an authorization code with client_secret_post and the PKCE verifier. */
export async function liveRealmAdminCodeExchange(
  input: LiveRealmAdminCodeExchangeInput,
): Promise<LiveRealmAdminTokenResult> {
  const response = await fetch(`${input.baseUrl}/oauth2/token`, {
    body: new URLSearchParams({
      client_id: input.clientId,
      client_secret: input.clientSecret,
      code: input.code,
      code_verifier: input.verifier,
      grant_type: "authorization_code",
      redirect_uri: input.redirectUri,
    }).toString(),
    headers: { "content-type": "application/x-www-form-urlencoded" },
    method: "POST",
  })
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>
  return { body, status: response.status }
}

/** Decodes the payload of a compact JWT (no signature check: the server signed it moments ago in the same test). */
export function liveRealmAdminJwtPayloadDecode(token: string): Record<string, unknown> {
  const payload = token.split(".")[1]
  if (payload === undefined) throw new Error("liveRealmAdminJwtPayloadDecode: the token is not a compact JWT.")
  return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Record<string, unknown>
}
