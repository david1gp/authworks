import { expect, type Page } from "@playwright/test"
import { e2eTest as test } from "./harness/e2eTest.js"
import { liveE2ePasswordCreate } from "./liveE2ePasswordCreate.js"
import { liveLoginScreen } from "./liveLoginScreen.js"
import { type LiveOidcClient, liveOidcClientCreate, liveOidcPkceCreate } from "./liveOidcClientCreate.js"
import {
  type LiveOidcRp,
  liveOidcAuthorizeUrlCreate,
  liveOidcJwtClaimsDecode,
  liveOidcRpStart,
  liveOidcTokenRequest,
} from "./liveOidcRp.js"
import { liveUserFixtureCreate } from "./liveUserFixtureCreate.js"
import { e2eWorkflowContextCreate } from "./workflows/shared/e2eWorkflowContextCreate.js"

type Setup = {
  readonly authorizeUrl: (state: string, pkce: { readonly challenge: string }, nonce?: string) => string
  readonly baseUrl: string
  readonly client: LiveOidcClient
  readonly rp: LiveOidcRp
  readonly user: Awaited<ReturnType<typeof liveUserFixtureCreate>>
}

const relyingParties: LiveOidcRp[] = []

test.afterEach(async () => {
  await Promise.all(relyingParties.splice(0).map((rp) => rp.close()))
})

async function setupCreate(page: Page, label: string, requireConsent: boolean): Promise<Setup> {
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, `oidc-${label}`)
  const user = await liveUserFixtureCreate(page, { label: `oidc-${label}`, password })
  const discovered = await context.api.discovery(context.organizationDomain)
  const rp = await liveOidcRpStart()
  relyingParties.push(rp)
  const client = await liveOidcClientCreate({
    baseUrl: context.baseUrl,
    name: `E2E OIDC ${label}`,
    realmId: discovered.realmId,
    requireConsent,
    rpOrigin: rp.origin,
  })
  return {
    authorizeUrl: (state, pkce, nonce) =>
      liveOidcAuthorizeUrlCreate({
        baseUrl: context.baseUrl,
        clientId: client.clientId,
        ...(nonce === undefined ? {} : { nonce }),
        pkce,
        redirectUri: client.redirectUri,
        state,
      }),
    baseUrl: context.baseUrl,
    client,
    rp,
    user,
  }
}

function rpUrlWaitFor(page: Page, setup: Setup, pathname: string) {
  return page.waitForURL((url) => url.origin === setup.rp.origin && url.pathname === pathname)
}

/** The interaction login offers a method chooser first; the password method then shows the usual form. */
async function interactionSignIn(page: Page, user: Setup["user"]): Promise<void> {
  await expect(page).toHaveURL(/\/login\?interaction=/)
  await page.getByRole("button", { name: /^Password\b/ }).click()
  await liveLoginScreen(page).signIn(user.userName, user.password)
}

function callbackParams(page: Page): URLSearchParams {
  return new URL(page.url()).searchParams
}

async function codeRedeem(setup: Setup, code: string, verifier: string) {
  return liveOidcTokenRequest(setup.baseUrl, {
    client_id: setup.client.clientId,
    code,
    code_verifier: verifier,
    grant_type: "authorization_code",
    redirect_uri: setup.client.redirectUri,
  })
}

async function userinfoGet(baseUrl: string, accessToken: string) {
  const response = await fetch(`${baseUrl}/oauth2/userinfo`, {
    headers: { accept: "application/json", authorization: `Bearer ${accessToken}` },
  })
  const body: unknown = await response.json().catch(() => ({}))
  return { body: body as Record<string, unknown>, status: response.status }
}

test("authorize -> login -> consent approve -> code -> tokens -> userinfo; a repeat authorize needs neither login nor consent", async ({
  page,
}) => {
  const setup = await setupCreate(page, "code", true)
  const pkce = liveOidcPkceCreate()
  await page.goto(setup.authorizeUrl("state-one", pkce, "nonce-one"))
  await interactionSignIn(page, setup.user)

  await expect(page).toHaveURL(/\/consent\?interaction=/)
  await expect(page.getByRole("heading", { name: "E2E OIDC code" })).toBeVisible()
  await expect(page.getByText(setup.client.redirectUri).first()).toBeVisible()
  await page.getByRole("button", { name: "Approve" }).click()

  await rpUrlWaitFor(page, setup, "/callback")
  expect(callbackParams(page).get("state")).toBe("state-one")
  const code = callbackParams(page).get("code") ?? ""
  expect(code.length).toBeGreaterThan(0)

  const wrongVerifier = await codeRedeem(setup, code, liveOidcPkceCreate().verifier)
  expect(wrongVerifier.status).toBe(400)
  expect(wrongVerifier.body.error).toBe("invalid_grant")

  // The mismatched redemption consumed the code; authorize again for a fresh one.
  await page.goto(setup.authorizeUrl("state-two", pkce, "nonce-two"))
  await rpUrlWaitFor(page, setup, "/callback")
  // Consent was remembered and the session is live: the browser went straight back to the relying party.
  expect(callbackParams(page).get("state")).toBe("state-two")
  const secondCode = callbackParams(page).get("code") ?? ""
  expect(secondCode.length).toBeGreaterThan(0)

  const redeemed = await codeRedeem(setup, secondCode, pkce.verifier)
  expect(redeemed.status).toBe(200)
  const tokens = redeemed.body as { access_token: string; id_token: string; refresh_token?: string }
  expect(tokens.refresh_token?.length).toBeGreaterThan(0)
  const claims = liveOidcJwtClaimsDecode(tokens.id_token)
  expect(claims.sub).toBe(setup.user.userId)
  expect(claims.aud).toBe(setup.client.clientId)
  expect(claims.nonce).toBe("nonce-two")
  expect(String(claims.iss)).toContain("login.localhost")
  expect(typeof claims.sid).toBe("string")

  const replay = await codeRedeem(setup, secondCode, pkce.verifier)
  expect(replay.status).toBe(400)
  expect(replay.body.error).toBe("invalid_grant")

  const userinfo = await userinfoGet(setup.baseUrl, tokens.access_token)
  expect(userinfo.status).toBe(200)
  expect(userinfo.body.sub).toBe(setup.user.userId)
  expect(userinfo.body.email).toBe(setup.user.email)
})

test("consent deny returns access_denied with the state and issues no code", async ({ page }) => {
  const setup = await setupCreate(page, "deny", true)
  const pkce = liveOidcPkceCreate()
  await page.goto(setup.authorizeUrl("state-deny", pkce))
  await interactionSignIn(page, setup.user)
  await expect(page).toHaveURL(/\/consent\?interaction=/)
  await page.getByRole("button", { name: "Deny" }).click()

  await rpUrlWaitFor(page, setup, "/callback")
  expect(callbackParams(page).get("error")).toBe("access_denied")
  expect(callbackParams(page).get("state")).toBe("state-deny")
  expect(callbackParams(page).has("code")).toBe(false)

  // Denial is not remembered: the next authorize asks for consent again.
  await page.goto(setup.authorizeUrl("state-deny-2", pkce))
  await expect(page).toHaveURL(/\/consent\?interaction=/)
})

test("a client without required consent goes from login straight back to the relying party", async ({ page }) => {
  const setup = await setupCreate(page, "noconsent", false)
  const pkce = liveOidcPkceCreate()
  await page.goto(setup.authorizeUrl("state-trusted", pkce))
  await interactionSignIn(page, setup.user)
  await rpUrlWaitFor(page, setup, "/callback")
  expect(callbackParams(page).get("state")).toBe("state-trusted")
  const code = callbackParams(page).get("code") ?? ""
  const redeemed = await codeRedeem(setup, code, pkce.verifier)
  expect(redeemed.status).toBe(200)
})

test("an unknown client or an unregistered redirect_uri is refused without redirecting to the relying party", async ({
  page,
}) => {
  const setup = await setupCreate(page, "invalid", true)
  const pkce = liveOidcPkceCreate()

  const unknown = await page.goto(
    liveOidcAuthorizeUrlCreate({
      baseUrl: setup.baseUrl,
      clientId: "01a284c7-f693-74a2-877c-000000000000",
      pkce,
      redirectUri: setup.client.redirectUri,
      state: "state-unknown",
    }),
  )
  // Intentional: the API answers every protocol error as JSON (never a redirect) so a bad client or redirect URI
  // cannot bounce the browser to an attacker-chosen location.
  expect(unknown?.status()).toBe(400)
  expect(await unknown?.json()).toMatchObject({ error: "invalid_request" })
  expect(page.url().startsWith(setup.rp.origin)).toBe(false)

  const unregistered = await page.goto(
    liveOidcAuthorizeUrlCreate({
      baseUrl: setup.baseUrl,
      clientId: setup.client.clientId,
      pkce,
      redirectUri: `${setup.rp.origin}/evil`,
      state: "state-evil",
    }),
  )
  expect(unregistered?.status()).toBe(400)
  expect(await unregistered?.json()).toMatchObject({
    error: "invalid_request",
    error_description: "The redirect URI is not registered.",
  })
  expect(page.url().startsWith(setup.rp.origin)).toBe(false)
  expect(setup.rp.requests).toEqual([])
})

test("refresh tokens rotate, a replayed token revokes the family", async ({ page }) => {
  const setup = await setupCreate(page, "refresh", false)
  const pkce = liveOidcPkceCreate()
  await page.goto(setup.authorizeUrl("state-refresh", pkce))
  await interactionSignIn(page, setup.user)
  await rpUrlWaitFor(page, setup, "/callback")
  const redeemed = await codeRedeem(setup, callbackParams(page).get("code") ?? "", pkce.verifier)
  expect(redeemed.status).toBe(200)
  const first = redeemed.body as { refresh_token: string }

  const rotate = (refreshToken: string) =>
    liveOidcTokenRequest(setup.baseUrl, {
      client_id: setup.client.clientId,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    })
  const second = await rotate(first.refresh_token)
  expect(second.status).toBe(200)
  const secondTokens = second.body as { access_token: string; refresh_token: string }
  expect(secondTokens.refresh_token).not.toBe(first.refresh_token)
  expect((await userinfoGet(setup.baseUrl, secondTokens.access_token)).status).toBe(200)

  const replay = await rotate(first.refresh_token)
  expect(replay.status).toBe(400)
  expect(replay.body.error).toBe("invalid_grant")
  // Reuse detection: the rotated token of the same family is dead as well.
  const afterReplay = await rotate(secondTokens.refresh_token)
  expect(afterReplay.status).toBe(400)
  expect(afterReplay.body.error).toBe("invalid_grant")
})

test("end_session with id_token_hint ends the session: redirect to the registered URI, login shown next, tokens dead", async ({
  page,
}) => {
  const setup = await setupCreate(page, "logout", false)
  const pkce = liveOidcPkceCreate()
  await page.goto(setup.authorizeUrl("state-logout", pkce))
  await interactionSignIn(page, setup.user)
  await rpUrlWaitFor(page, setup, "/callback")
  const redeemed = await codeRedeem(setup, callbackParams(page).get("code") ?? "", pkce.verifier)
  expect(redeemed.status).toBe(200)
  const tokens = redeemed.body as { access_token: string; id_token: string; refresh_token: string }
  expect((await userinfoGet(setup.baseUrl, tokens.access_token)).status).toBe(200)

  const unregistered = new URLSearchParams({
    id_token_hint: tokens.id_token,
    post_logout_redirect_uri: `${setup.rp.origin}/elsewhere`,
  })
  const refused = await page.goto(`${setup.baseUrl}/oauth2/logout?${unregistered}`)
  expect(refused?.status()).toBe(400)
  expect(page.url().startsWith(setup.rp.origin)).toBe(false)

  const logout = new URLSearchParams({
    id_token_hint: tokens.id_token,
    post_logout_redirect_uri: setup.client.postLogoutRedirectUri,
    state: "state-bye",
  })
  await page.goto(`${setup.baseUrl}/oauth2/logout?${logout}`)
  await rpUrlWaitFor(page, setup, "/signed-out")
  expect(callbackParams(page).get("state")).toBe("state-bye")

  // A terminated session stays terminated: repeating the logout with the same hint is harmless and idempotent.
  await page.goto(`${setup.baseUrl}/oauth2/logout?${logout}`)
  await rpUrlWaitFor(page, setup, "/signed-out")

  await page.goto(setup.authorizeUrl("state-after", pkce))
  await expect(page).toHaveURL(/\/login\?interaction=/)
  expect(setup.rp.requests.some((url) => url.includes("state-after"))).toBe(false)

  expect((await userinfoGet(setup.baseUrl, tokens.access_token)).status).toBe(401)
  const refreshed = await liveOidcTokenRequest(setup.baseUrl, {
    client_id: setup.client.clientId,
    grant_type: "refresh_token",
    refresh_token: tokens.refresh_token,
  })
  expect(refreshed.status).toBe(400)
  expect(refreshed.body.error).toBe("invalid_grant")

  await page.goto("/account")
  await expect(page).toHaveURL(/\/login/)
})
