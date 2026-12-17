import { createHash, randomBytes } from "node:crypto"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { oidcApiClientCreate } from "../src/features/oidc/client/oidcApiClientCreate.js"
import { e2eStateDirResolve } from "./harness/e2eStateDirResolve.js"

export type LiveConsentClient = {
  readonly authorizeUrl: string
  readonly clientId: string
  readonly redirectUri: string
}

/** Relying-party callback that only exists in the test: the spec serves it so the browser can land on it. */
export const liveConsentRedirectUri = "https://rp.live-account.example.test/callback"

/**
 * Creates a public PKCE OIDC client that always asks for consent, through the system API (the same way the
 * conformance tests do), and returns the authorize URL a browser must open to reach the consent screen.
 */
export async function liveAccountConsentClientCreate(input: {
  readonly baseUrl: string
  readonly label: string
  readonly realmId: string
}): Promise<LiveConsentClient> {
  const oidc = oidcApiClientCreate({ baseUrl: input.baseUrl, systemToken: systemTokenRead() })
  const key = await oidc.oidcSigningKeyEnsureActive(input.realmId)
  if (!key.success) throw new Error(`Ensuring the OIDC signing key failed: ${key.errorMessage}`)
  const created = await oidc.oidcClientCreate(input.realmId, {
    allowedScopes: ["openid", "profile", "email"],
    clientType: "public",
    name: `Live account ${input.label}`,
    redirectUris: [liveConsentRedirectUri],
    requireConsent: true,
  })
  if (!created.success) throw new Error(`Creating the OIDC client failed: ${created.errorMessage}`)
  const clientId = created.data.client.id
  const verifier = randomBytes(32).toString("base64url")
  const params = new URLSearchParams({
    client_id: clientId,
    code_challenge: createHash("sha256").update(verifier, "utf8").digest("base64url"),
    code_challenge_method: "S256",
    redirect_uri: liveConsentRedirectUri,
    response_type: "code",
    scope: "openid profile",
    state: `live-account-${randomBytes(4).toString("hex")}`,
  })
  return {
    authorizeUrl: `${input.baseUrl.replace(/\/+$/, "")}/oauth2/authorize?${params.toString()}`,
    clientId,
    redirectUri: liveConsentRedirectUri,
  }
}

/** The system secret the E2E dev harness wrote for this run; it never leaves the test process. */
function systemTokenRead(): string {
  const stateDir = e2eStateDirResolve()
  if (!stateDir.success) throw new Error(stateDir.errorMessage)
  const token = readFileSync(join(stateDir.data, "dev", "system-secret"), "utf8").trim()
  if (token.length === 0) throw new Error("liveAccountConsentClientCreate: the dev system secret is empty.")
  return token
}
