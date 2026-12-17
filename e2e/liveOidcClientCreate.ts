import { createHash, randomBytes } from "node:crypto"
import { oidcApiClientCreate } from "../src/features/oidc/client/oidcApiClientCreate.js"
import { liveDevSystemSecretRead } from "./liveDevSystemSecretRead.js"

export type LiveOidcClient = {
  readonly clientId: string
  readonly postLogoutRedirectUri: string
  readonly redirectUri: string
}

/**
 * Registers a public PKCE web client for the dev realm through the system management API (the
 * way an operator would) and makes sure the realm has an active signing key.
 */
export async function liveOidcClientCreate(input: {
  readonly baseUrl: string
  readonly name: string
  readonly realmId: string
  readonly rpOrigin: string
  readonly requireConsent: boolean
}): Promise<LiveOidcClient> {
  const oidc = oidcApiClientCreate({ baseUrl: input.baseUrl, systemToken: liveDevSystemSecretRead() })
  const key = await oidc.oidcSigningKeyEnsureActive(input.realmId)
  if (!key.success) throw new Error(`liveOidcClientCreate.signingKey: ${key.errorMessage}`)
  const redirectUri = `${input.rpOrigin}/callback`
  const postLogoutRedirectUri = `${input.rpOrigin}/signed-out`
  const created = await oidc.oidcClientCreate(input.realmId, {
    allowedScopes: ["openid", "profile", "email", "offline_access"],
    clientType: "public",
    name: input.name,
    postLogoutRedirectUris: [postLogoutRedirectUri],
    redirectUris: [redirectUri],
    requireConsent: input.requireConsent,
  })
  if (!created.success) throw new Error(`liveOidcClientCreate.clientCreate: ${created.errorMessage}`)
  return { clientId: created.data.client.id, postLogoutRedirectUri, redirectUri }
}

export type LiveOidcPkce = { readonly challenge: string; readonly verifier: string }

export function liveOidcPkceCreate(): LiveOidcPkce {
  const verifier = randomBytes(48).toString("base64url")
  return { challenge: createHash("sha256").update(verifier, "utf8").digest("base64url"), verifier }
}
