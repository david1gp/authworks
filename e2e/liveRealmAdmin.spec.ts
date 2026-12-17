import { expect, type Page } from "@playwright/test"
import * as v from "valibot"
import { e2eTest as test } from "./harness/e2eTest.js"
import { liveE2ePasswordCreate } from "./liveE2ePasswordCreate.js"
import { liveLoginScreen } from "./liveLoginScreen.js"
import { liveOrganizationMfaPolicyApply } from "./liveOrganizationMfaPolicyApply.js"
import {
  liveRealmAdminAuthorize,
  liveRealmAdminCodeExchange,
  liveRealmAdminJwtPayloadDecode,
  liveRealmAdminPkceCreate,
} from "./liveRealmAdminTokenFlow.js"
import { liveTestUserNameCreate } from "./liveTestUserNameCreate.js"
import { liveTotpCodeCreate } from "./liveTotpCodeCreate.js"
import { liveTotpEnrollApi } from "./liveTotpEnrollApi.js"
import { liveUserFixtureCreate } from "./liveUserFixtureCreate.js"
import { e2eWorkflowContextCreate, e2eWorkflowEntityRecord } from "./workflows/shared/e2eWorkflowContextCreate.js"

test.use({ actionTimeout: 15_000 })

const roleClaim = "urn:zitadel:iam:org:project:roles"
const redirectUri = "https://client.e2e.authworks.test/callback"
const secondRedirectUri = "https://client.e2e.authworks.test/second-callback"

async function secretRead(page: Page): Promise<string> {
  const panel = page.locator("[data-one-time-secret='oidc-client']")
  await expect(panel).toBeVisible()
  const secret = (await panel.locator("[data-secret-value]").innerText()).trim()
  expect(secret.length).toBeGreaterThan(20)
  return secret
}

async function projectTabOpen(page: Page, name: string): Promise<void> {
  await page.getByRole("navigation", { name: "Project detail", exact: true }).getByRole("link", { name }).click()
}

function roleKeysOf(claims: Record<string, unknown>): string[] {
  const claim = claims[roleClaim]
  return typeof claim === "object" && claim !== null ? Object.keys(claim).sort() : []
}

let administratorRevoke: (() => Promise<void>) | undefined

let policyRestore: (() => Promise<void>) | undefined

async function policyRestoreRun(): Promise<void> {
  const restore = policyRestore
  policyRestore = undefined
  if (restore !== undefined) await restore()
}

test.afterEach(async () => {
  await policyRestoreRun()
  const revoke = administratorRevoke
  administratorRevoke = undefined
  if (revoke !== undefined) await revoke()
})

test("realm administrator creates a project, roles, application and OIDC client, and the client issues role claims", async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000)
  const context = e2eWorkflowContextCreate(page)
  const label = liveTestUserNameCreate(context.runId, "realm-admin")
  const projectName = `${label}-project`
  const applicationName = `${label}-app`
  const clientName = `${label}-client`
  const roleReader = `${label}-reader`
  const roleEditor = `${label}-editor`

  const holder = await liveUserFixtureCreate(page, {
    label: "realm-admin-holder",
    password: `Holder-${context.runId}-E2E-password-1!`,
  })
  const discovered = await context.api.discovery(context.organizationDomain)
  const adminSession = await context.api.login(discovered.realmId, context.serviceUsername, context.servicePassword)
  const realmPath = `/realms/${encodeURIComponent(discovered.realmId)}`

  // Rotating or revoking a client secret needs a multi-factor session. A dedicated operator with an authenticator
  // (granted realm administration for this test only) signs in under a TOTP-required organization policy that is
  // restored right after that sign-in; the service user and the shared policy are otherwise untouched.
  const operator = await liveUserFixtureCreate(page, {
    label: "realm-admin-operator",
    password: liveE2ePasswordCreate(context.runId, "realm-admin-operator"),
  })
  const operatorTotp = await liveTotpEnrollApi(context, operator)
  await context.api.authenticatedJson(
    adminSession,
    "POST",
    `${realmPath}/administrators`,
    { userId: operator.userId },
    v.looseObject({}),
    "liveRealmAdmin.administratorGrant",
  )
  administratorRevoke = async () => {
    await context.api.authenticatedJson(
      adminSession,
      "DELETE",
      `${realmPath}/administrators/${encodeURIComponent(operator.userId)}`,
      undefined,
      v.looseObject({}),
      "liveRealmAdmin.administratorRevoke",
    )
  }

  await test.step("sign in as the realm administrator with the authenticator code", async () => {
    policyRestore = await liveOrganizationMfaPolicyApply({
      allowedFactors: ["totp"],
      baseUrl: context.baseUrl,
      organizationId: discovered.organizationId,
      preferredFactorOrder: ["totp"],
      realmId: discovered.realmId,
      requiredMfa: true,
    })
    const login = liveLoginScreen(page)
    await page.goto("/login/password?return_to=%2Frealm")
    await login.signIn(operator.userName, operator.password)
    await expect(page).toHaveURL(/\/login\/mfa/)
    await page.getByRole("button", { name: /^Authenticator app\b/ }).click()
    await page
      .getByLabel("Verification code", { exact: true })
      .fill(liveTotpCodeCreate(operatorTotp.secret, operatorTotp.step).code)
    await page.getByRole("button", { name: "Verify", exact: true }).click()
    await page.waitForURL(/\/realm$/, { timeout: 30_000 })
    await policyRestoreRun()
  })

  let projectId = ""
  await test.step("create a project", async () => {
    await page.goto("/admin/projects")
    await expect(page).toHaveURL(/\/orgs\/[^/]+\/projects/)
    await page.getByRole("button", { name: "Create project" }).first().click()
    const dialog = page.getByRole("dialog")
    await dialog.getByLabel("Project name").fill(projectName)
    await dialog.getByRole("button", { name: "Create project" }).click()
    await expect(page.getByText(projectName).first()).toBeVisible()
    await page
      .getByRole("link", { name: new RegExp(projectName) })
      .first()
      .click()
    await expect(page).toHaveURL(/\/projects\/[^/?]+/)
    projectId = /\/projects\/([^/?]+)/.exec(page.url())?.[1] ?? ""
    expect(projectId.length).toBeGreaterThan(0)
    e2eWorkflowEntityRecord(context.checkpointPath, {
      createdAt: new Date().toISOString(),
      id: projectId,
      kind: "project",
      name: projectName,
    })
  })

  await test.step("create roles", async () => {
    await projectTabOpen(page, "Roles")
    for (const [key, displayName] of [
      [roleReader, "Reader"],
      [roleEditor, "Editor"],
    ] as const) {
      await page.getByRole("button", { name: "Create role" }).first().click()
      const dialog = page.getByRole("dialog")
      await dialog.getByLabel("Role key").fill(key)
      await dialog.getByLabel("Display name").fill(displayName)
      await dialog.getByRole("button", { name: "Save", exact: true }).click()
      await expect(page.getByRole("table").getByText(key, { exact: true })).toBeVisible()
    }
  })

  await test.step("create an application", async () => {
    await projectTabOpen(page, "Applications")
    await page.getByRole("button", { name: "Add application" }).first().click()
    const dialog = page.getByRole("dialog")
    await dialog.getByLabel("Application name").fill(applicationName)
    await dialog.getByRole("button", { name: "Save", exact: true }).click()
    await expect(page.getByRole("table").getByText(applicationName, { exact: true })).toBeVisible()
  })

  let clientId = ""
  let firstSecret = ""
  await test.step("register the OIDC client linked to the project", async () => {
    await page.goto("/realm/oidc-clients")
    await page.getByRole("button", { name: "Register client", exact: true }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByLabel("Client name", { exact: true }).fill(clientName)
    await dialog.getByLabel("Redirect URIs", { exact: true }).fill(redirectUri)
    await dialog.getByLabel("Project", { exact: true }).selectOption({ label: projectName })
    await dialog.getByLabel("Application", { exact: true }).selectOption({ label: applicationName })
    await dialog.getByLabel("Add project roles to access tokens").check()
    await dialog.getByLabel("Add project roles to ID tokens").check()
    await dialog.getByLabel("Ask the person to approve this application").uncheck()
    await dialog.getByRole("button", { name: "Save", exact: true }).click()
    firstSecret = await secretRead(page)
    const listed = await context.api.authenticatedJson(
      adminSession,
      "GET",
      `${realmPath}/oidc/clients?pageSize=100`,
      undefined,
      v.looseObject({
        items: v.array(
          v.looseObject({
            accessTokenRoleAssertion: v.optional(v.unknown()),
            id: v.string(),
            name: v.string(),
            projectId: v.optional(v.nullable(v.string())),
            redirectUris: v.array(v.string()),
            requireConsent: v.optional(v.unknown()),
          }),
        ),
      }),
      "liveRealmAdmin.clientList",
    )
    const created = listed.items.find((client) => client.name === clientName)
    expect(created, JSON.stringify(listed.items.map((client) => client.name))).toBeDefined()
    clientId = created?.id ?? ""
    expect(created?.projectId).toBe(projectId)
    expect(created?.redirectUris).toEqual([redirectUri])
  })

  // The holder signs in through the hosted login in a separate browser context, so the session carries the
  // organization context the project access check requires; its cookies authorize the protocol calls below.
  const holderBrowser = await browser.newContext({ baseURL: context.baseUrl })
  const holderPage = await holderBrowser.newPage()
  await liveLoginScreen(holderPage).open()
  await liveLoginScreen(holderPage).signIn(holder.userName, holder.password)
  await expect(holderPage).toHaveURL(/\/account$/)
  const holderCookie = (await holderBrowser.cookies()).map((cookie) => `${cookie.name}=${cookie.value}`).join("; ")
  await holderBrowser.close()
  expect(holderCookie).toContain("session=")
  let secret = firstSecret
  const tokensIssue = async (redirect: string = redirectUri) => {
    const pkce = liveRealmAdminPkceCreate()
    const authorized = await liveRealmAdminAuthorize({
      baseUrl: context.baseUrl,
      challenge: pkce.challenge,
      clientId,
      cookie: holderCookie,
      redirectUri: redirect,
    })
    expect(authorized.status, JSON.stringify(authorized.body)).toBe(200)
    const code = String(authorized.body.code ?? "")
    expect(code.length).toBeGreaterThan(0)
    return liveRealmAdminCodeExchange({
      baseUrl: context.baseUrl,
      clientId,
      clientSecret: secret,
      code,
      redirectUri: redirect,
      verifier: pkce.verifier,
    })
  }
  const claimsRead = async (): Promise<{
    readonly access: string[]
    readonly id: string[]
    readonly userinfo: string[]
  }> => {
    const tokens = await tokensIssue()
    expect(tokens.status, JSON.stringify(tokens.body)).toBe(200)
    const userinfo = await fetch(`${context.baseUrl}/oauth2/userinfo`, {
      headers: { accept: "application/json", authorization: `Bearer ${String(tokens.body.access_token)}` },
    })
    expect(userinfo.status).toBe(200)
    return {
      access: roleKeysOf(liveRealmAdminJwtPayloadDecode(String(tokens.body.access_token))),
      id: roleKeysOf(liveRealmAdminJwtPayloadDecode(String(tokens.body.id_token))),
      userinfo: roleKeysOf((await userinfo.json()) as Record<string, unknown>),
    }
  }

  await test.step("a user without a project assignment gets no role claim", async () => {
    expect(await claimsRead()).toEqual({ access: [], id: [], userinfo: [] })
  })

  await test.step("assign the user a project role through the Access tab", async () => {
    await page.goto(`/admin/projects/${projectId}?tab=access`)
    await expect(page).toHaveURL(/\/orgs\/[^/]+\/projects\/[^/?]+\?tab=access/)
    await page.getByRole("button", { name: "Assign user" }).first().click()
    const dialog = page.getByRole("dialog")
    await dialog.getByLabel("User", { exact: true }).fill(holder.userId)
    await dialog.getByRole("checkbox", { name: new RegExp(`Reader\\s*${roleReader}`) }).check()
    await dialog.getByRole("button", { name: "Save", exact: true }).click()
    const row = page.getByRole("table", { name: "Direct user assignments" }).locator("tbody tr").first()
    await expect(row).toContainText(roleReader)
    await expect(row).not.toContainText(roleEditor)
  })

  await test.step("the client issues the assigned role in access token, ID token and userinfo", async () => {
    expect(await claimsRead()).toEqual({ access: [roleReader], id: [roleReader], userinfo: [roleReader] })
  })

  await test.step("an unregistered redirect URI is refused until the URI is added through the client settings", async () => {
    const pkce = liveRealmAdminPkceCreate()
    const refused = await liveRealmAdminAuthorize({
      baseUrl: context.baseUrl,
      challenge: pkce.challenge,
      clientId,
      cookie: holderCookie,
      redirectUri: secondRedirectUri,
    })
    expect(refused.status).toBeGreaterThanOrEqual(400)
    expect(refused.body.code).toBeUndefined()

    await page.goto(`/realm/oidc-clients/${clientId}`)
    const redirects = page.getByLabel("Redirect URIs", { exact: true })
    await expect(redirects).toHaveValue(redirectUri)
    await redirects.fill(`${redirectUri}\n${secondRedirectUri}`)
    await page.getByRole("button", { name: "Save", exact: true }).click()
    await expect(page.getByText("The client was saved.")).toBeVisible()
    await page.reload()
    await expect(page.getByLabel("Redirect URIs", { exact: true })).toHaveValue(`${redirectUri}\n${secondRedirectUri}`)

    const tokens = await tokensIssue(secondRedirectUri)
    expect(tokens.status, JSON.stringify(tokens.body)).toBe(200)
  })

  await test.step("a password-only administrator is asked for a stronger sign-in and the secret is left unchanged", async () => {
    const weakBrowser = await browser.newContext({ baseURL: context.baseUrl })
    try {
      const weakPage = await weakBrowser.newPage()
      await weakPage.goto("/login/password?return_to=%2Frealm")
      await liveLoginScreen(weakPage).signIn(context.serviceUsername, context.servicePassword)
      await weakPage.waitForURL(/\/realm$/, { timeout: 30_000 })
      await weakPage.goto(`/realm/oidc-clients/${clientId}?tab=credentials`)
      await weakPage.getByRole("button", { name: "Rotate secret", exact: true }).click()
      await weakPage.getByRole("alertdialog").getByRole("button", { name: "Continue", exact: true }).click()
      await expect(weakPage.getByText("Stronger sign-in required").first()).toBeVisible()
      await expect(weakPage.locator("[data-one-time-secret='oidc-client']")).toHaveCount(0)
    } finally {
      await weakBrowser.close()
    }
    const unchanged = await tokensIssue()
    expect(unchanged.status, JSON.stringify(unchanged.body)).toBe(200)
  })

  await test.step("rotating the client secret invalidates the old secret", async () => {
    await page.goto(`/realm/oidc-clients/${clientId}`)
    await page.getByRole("link", { name: "Credentials & lifecycle", exact: true }).click()
    await page.getByRole("button", { name: "Rotate secret", exact: true }).click()
    await page.getByRole("alertdialog").getByRole("button", { name: "Continue", exact: true }).click()
    const rotated = await secretRead(page)
    expect(rotated).not.toBe(firstSecret)
    const stale = await tokensIssue()
    expect(stale.status).toBeGreaterThanOrEqual(400)
    expect(stale.body.access_token).toBeUndefined()
    secret = rotated
    const fresh = await tokensIssue()
    expect(fresh.status, JSON.stringify(fresh.body)).toBe(200)
  })

  await test.step("removing the assignment drops the role claim", async () => {
    await page.goto(`/admin/projects/${projectId}?tab=access`)
    const row = page.getByRole("table", { name: "Direct user assignments" }).locator("tbody tr").first()
    await expect(row).toContainText(roleReader)
    await row.getByRole("button", { name: "Remove" }).click()
    const confirmation = page.getByRole("alertdialog")
    await expect(confirmation).toContainText("Remove this user assignment?")
    await confirmation.getByRole("button", { name: "Continue", exact: true }).click()
    await expect(page.getByRole("table", { name: "Direct user assignments" })).toHaveCount(0)
    expect(await claimsRead()).toEqual({ access: [], id: [], userinfo: [] })
  })
})
