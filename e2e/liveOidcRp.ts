import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { liveOidcPkceCreate } from "./liveOidcClientCreate.js"

export type LiveOidcTokens = {
  readonly access_token: string
  readonly id_token: string
  readonly refresh_token?: string
  readonly token_type: string
}

export type LiveOidcRp = {
  readonly close: () => Promise<void>
  readonly origin: string
  /** Every path+query the relying party received, in order. */
  readonly requests: string[]
}

/**
 * A real relying party on a loopback port: the callback and sign-out pages are served by an actual
 * HTTP server, so the API's 302 redirects reach it exactly as they would reach a deployed app.
 */
export async function liveOidcRpStart(): Promise<LiveOidcRp> {
  const requests: string[] = []
  const server = createServer((request, response) => {
    requests.push(request.url ?? "")
    response.writeHead(200, { "content-type": "text/html" })
    response.end("<!doctype html><title>RP</title><p>relying party</p>")
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const port = (server.address() as AddressInfo).port
  return {
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
    origin: `http://127.0.0.1:${port}`,
    requests,
  }
}

export function liveOidcAuthorizeUrlCreate(input: {
  readonly baseUrl: string
  readonly clientId: string
  readonly extra?: Record<string, string>
  readonly nonce?: string
  readonly pkce: { readonly challenge: string }
  readonly redirectUri: string
  readonly scope?: string
  readonly state: string
}): string {
  const params = new URLSearchParams({
    client_id: input.clientId,
    code_challenge: input.pkce.challenge,
    code_challenge_method: "S256",
    redirect_uri: input.redirectUri,
    response_type: "code",
    scope: input.scope ?? "openid profile email offline_access",
    state: input.state,
    ...(input.nonce === undefined ? {} : { nonce: input.nonce }),
    ...input.extra,
  })
  return `${input.baseUrl}/oauth2/authorize?${params}`
}

export { liveOidcPkceCreate }

export async function liveOidcTokenRequest(
  baseUrl: string,
  form: Record<string, string>,
): Promise<{ readonly body: Record<string, unknown>; readonly status: number }> {
  const response = await fetch(`${baseUrl}/oauth2/token`, {
    body: new URLSearchParams(form).toString(),
    headers: { "content-type": "application/x-www-form-urlencoded" },
    method: "POST",
  })
  return { body: (await response.json()) as Record<string, unknown>, status: response.status }
}

export function liveOidcJwtClaimsDecode(jwt: string): Record<string, unknown> {
  const payload = jwt.split(".")[1]
  if (payload === undefined) throw new Error("liveOidcJwtClaimsDecode: not a JWT.")
  return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Record<string, unknown>
}
