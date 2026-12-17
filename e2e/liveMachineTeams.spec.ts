import { expect, type Page } from "@playwright/test"
import * as v from "valibot"
import { e2eTest as test } from "./harness/e2eTest.js"
import { e2eTestNameCreate } from "./harness/e2eTestNameCreate.js"
import { liveMachineProtectedApiCall, liveMachineTokenRequest } from "./liveMachineApi.js"
import { type LiveOrgOwnerMfaSession, liveOrgOwnerMfaSessionCreate } from "./liveOrgOwnerMfaSessionCreate.js"
import type { E2eWorkflowSession } from "./workflows/shared/e2eWorkflowApiClientCreate.js"

// Machine users (client secret, personal access token, API key) and teams, driven through the real admin UI against
// the real API. Admin mutations need a multi-factor session, so the owner signs in with password + authenticator.
// Credentials created in the UI are then used against the real token and protected-API endpoints, and revocation
// is re-checked through the API.

// The shared dev organization login policy is restored after every test, also when it fails or times out.
let policyRestore: (() => Promise<void>) | undefined

test.afterEach(async () => {
  const restore = policyRestore
  policyRestore = undefined
  if (restore !== undefined) await restore()
})

async function sessionCreate(page: Page, label: string): Promise<LiveOrgOwnerMfaSession> {
  const session = await liveOrgOwnerMfaSessionCreate(page, label)
  policyRestore = session.policyRestore
  return session
}

const machineUserCreatedSchema = v.looseObject({
  clientId: v.string(),
  clientSecret: v.string(),
  machineUser: v.looseObject({ id: v.string() }),
})

async function secretPanelRead(page: Page): Promise<{ readonly clientId?: string; readonly secret: string }> {
  const panel = page.locator("[data-one-time-secret='machine-credential']")
  await expect(panel).toBeVisible()
  const secret = ((await panel.locator("[data-secret-value]").textContent()) ?? "").trim()
  expect(secret.length).toBeGreaterThanOrEqual(43)
  const clientIdLocator = panel.locator("[data-client-id]")
  if ((await clientIdLocator.count()) === 0) return { secret }
  return { clientId: ((await clientIdLocator.textContent()) ?? "").trim(), secret }
}

async function credentialIssue(
  page: Page,
  input: { readonly kind: "api_key" | "personal_access_token"; readonly name: string },
): Promise<string> {
  await page.getByRole("button", { name: "Issue credential", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Credential type", { exact: true }).selectOption(input.kind)
  await dialog.getByLabel("Name", { exact: true }).fill(input.name)
  await dialog.getByRole("button", { name: "Issue credential", exact: true }).click()
  const issued = await secretPanelRead(page)
  await page.getByRole("button", { name: "Copy secret", exact: true }).click()
  await page.getByRole("button", { name: /^I have stored/ }).click()
  await expect(page.locator("[data-one-time-secret='machine-credential']")).toHaveCount(0)
  return issued.secret
}

async function credentialRevoke(page: Page, name: string): Promise<void> {
  const row = page.getByRole("row").filter({ hasText: name })
  await expect(row).toContainText("Active")
  await row.getByRole("button", { name: "Revoke", exact: true }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Continue", exact: true }).click()
  await expect(row).toContainText("Revoked")
}

test("a machine user created in the admin UI authenticates with client credentials until its secret is rotated", async ({
  page,
}) => {
  const session = await sessionCreate(page, "machine-secret")
  const { baseUrl } = session.context
  const { realmId } = session.setup
  const displayName = "Live Billing Sync"
  const userName = e2eTestNameCreate(session.context.runId, `machine-${crypto.randomUUID().slice(0, 8)}`)

  await page.goto(`/orgs/${session.organizationSlug}/users?tab=service-accounts`)
  await page.getByRole("button", { name: "Create service account", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Display name", { exact: true }).fill(displayName)
  await dialog.getByLabel("User name", { exact: true }).fill(userName)
  const created = page.waitForResponse(
    (response) => new URL(response.url()).pathname.endsWith("/machine-users") && response.request().method() === "POST",
  )
  await dialog.getByRole("button", { name: "Save", exact: true }).click()
  const createdResponse = await created
  expect(createdResponse.status(), await createdResponse.text()).toBe(201)
  const createdBody = v.parse(machineUserCreatedSchema, await createdResponse.json())

  const issued = await secretPanelRead(page)
  expect(issued.clientId).toBe(userName)
  expect(issued.secret).toBe(createdBody.clientSecret)

  // The pair works against the token endpoint, and the access token is accepted by the protected API.
  const token = await liveMachineTokenRequest(baseUrl, userName, issued.secret)
  expect(token.status, JSON.stringify(token.body)).toBe(200)
  const accessToken = token.accessToken ?? ""
  const protectedCall = await liveMachineProtectedApiCall(baseUrl, realmId, { kind: "bearer", value: accessToken })
  expect(protectedCall.status, JSON.stringify(protectedCall.body)).toBe(200)
  expect(protectedCall.machineUserName).toBe(userName)
  const wrong = await liveMachineTokenRequest(baseUrl, userName, `${issued.secret}x`)
  expect(wrong.status).toBe(401)

  // Rotation from the detail page shows the new value once and retires the old one.
  await page.goto(`/orgs/${session.organizationSlug}/machine-users/${createdBody.machineUser.id}`)
  await expect(page.locator("[data-secret-redacted]")).toBeVisible()
  await page.getByRole("button", { name: "Rotate client secret", exact: true }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Continue", exact: true }).click()
  const rotated = await secretPanelRead(page)
  expect(rotated.secret).not.toBe(issued.secret)

  expect((await liveMachineTokenRequest(baseUrl, userName, issued.secret)).status).toBe(401)
  const rotatedToken = await liveMachineTokenRequest(baseUrl, userName, rotated.secret)
  expect(rotatedToken.status, JSON.stringify(rotatedToken.body)).toBe(200)
})

test("a personal access token and an API key issued in the UI authenticate and stop working once revoked", async ({
  page,
}) => {
  const session = await sessionCreate(page, "machine-credentials")
  const { baseUrl } = session.context
  const { realmId } = session.setup
  const userName = e2eTestNameCreate(session.context.runId, `machine-${crypto.randomUUID().slice(0, 8)}`)

  await page.goto(`/orgs/${session.organizationSlug}/users?tab=service-accounts`)
  await page.getByRole("button", { name: "Create service account", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Display name", { exact: true }).fill("Live Pipeline")
  await dialog.getByLabel("User name", { exact: true }).fill(userName)
  const created = page.waitForResponse(
    (response) => new URL(response.url()).pathname.endsWith("/machine-users") && response.request().method() === "POST",
  )
  await dialog.getByRole("button", { name: "Save", exact: true }).click()
  const createdBody = v.parse(machineUserCreatedSchema, await (await created).json())

  await page.goto(`/orgs/${session.organizationSlug}/machine-users/${createdBody.machineUser.id}`)
  const tokenName = "Live pipeline token"
  const keyName = "Live integration key"
  const personalAccessToken = await credentialIssue(page, { kind: "personal_access_token", name: tokenName })
  const apiKey = await credentialIssue(page, { kind: "api_key", name: keyName })
  await expect(page.getByRole("row").filter({ hasText: tokenName })).toContainText("Active")
  await expect(page.getByRole("row").filter({ hasText: keyName })).toContainText("Active")
  // A stored credential value is never rendered again after acknowledgement.
  await expect(page.locator("[data-secret-value]")).toHaveCount(0)

  const tokenCall = await liveMachineProtectedApiCall(baseUrl, realmId, { kind: "bearer", value: personalAccessToken })
  expect(tokenCall.status, JSON.stringify(tokenCall.body)).toBe(200)
  expect(tokenCall.machineUserName).toBe(userName)
  const keyCall = await liveMachineProtectedApiCall(baseUrl, realmId, { kind: "api-key", value: apiKey })
  expect(keyCall.status, JSON.stringify(keyCall.body)).toBe(200)
  expect(keyCall.machineUserName).toBe(userName)

  await credentialRevoke(page, tokenName)
  expect(
    (await liveMachineProtectedApiCall(baseUrl, realmId, { kind: "bearer", value: personalAccessToken })).status,
  ).toBe(401)
  // Revoking one credential leaves the other usable.
  expect((await liveMachineProtectedApiCall(baseUrl, realmId, { kind: "api-key", value: apiKey })).status).toBe(200)

  await credentialRevoke(page, keyName)
  expect((await liveMachineProtectedApiCall(baseUrl, realmId, { kind: "api-key", value: apiKey })).status).toBe(401)
})

test("removing a machine user in the UI invalidates its client secret and credentials", async ({ page }) => {
  const session = await sessionCreate(page, "machine-remove")
  const { baseUrl } = session.context
  const { realmId } = session.setup
  const userName = e2eTestNameCreate(session.context.runId, `machine-${crypto.randomUUID().slice(0, 8)}`)

  await page.goto(`/orgs/${session.organizationSlug}/users?tab=service-accounts`)
  await page.getByRole("button", { name: "Create service account", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Display name", { exact: true }).fill("Live Removable")
  await dialog.getByLabel("User name", { exact: true }).fill(userName)
  const created = page.waitForResponse(
    (response) => new URL(response.url()).pathname.endsWith("/machine-users") && response.request().method() === "POST",
  )
  await dialog.getByRole("button", { name: "Save", exact: true }).click()
  const createdBody = v.parse(machineUserCreatedSchema, await (await created).json())
  await expect(page.getByRole("table").getByText(userName, { exact: true })).toBeVisible()

  await page.goto(`/orgs/${session.organizationSlug}/machine-users/${createdBody.machineUser.id}`)
  const personalAccessToken = await credentialIssue(page, {
    kind: "personal_access_token",
    name: "Live removable token",
  })
  expect((await liveMachineTokenRequest(baseUrl, userName, createdBody.clientSecret)).status).toBe(200)
  expect(
    (await liveMachineProtectedApiCall(baseUrl, realmId, { kind: "bearer", value: personalAccessToken })).status,
  ).toBe(200)

  await page.getByRole("button", { name: "Remove machine user", exact: true }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Continue", exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/orgs/${session.organizationSlug}/machine-users$`))

  expect((await liveMachineTokenRequest(baseUrl, userName, createdBody.clientSecret)).status).toBe(401)
  expect(
    (await liveMachineProtectedApiCall(baseUrl, realmId, { kind: "bearer", value: personalAccessToken })).status,
  ).toBe(401)
})

test("teams: an admin creates a team with a leader, adds a member and removes them again", async ({ page }) => {
  const session = await sessionCreate(page, "teams")
  const { setup } = session
  const teamName = `Live Platform ${crypto.randomUUID().slice(0, 6)}`
  const teamSlug = teamName.toLowerCase().replace(/[^a-z0-9]+/g, "-")

  await page.goto(`/orgs/${session.organizationSlug}/users?tab=teams`)
  await expect(page.getByText("No teams exist in this organization yet.", { exact: true })).toBeVisible({
    timeout: 30_000,
  })
  await page.getByRole("button", { name: "Create team", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.locator("#directory-team-create-name").fill(teamName)
  await expect(dialog.locator("#directory-team-create-slug")).toHaveValue(teamSlug)
  await dialog.getByPlaceholder("Search", { exact: true }).fill(setup.ownerUserName)
  await dialog.getByPlaceholder("Search", { exact: true }).press("Enter")
  await dialog.getByRole("radio", { name: new RegExp(setup.ownerUserName) }).check()
  await dialog.getByRole("button", { name: "Create team", exact: true }).click()

  await expect(page).toHaveURL(new RegExp(`team=${teamSlug}`))
  await expect(page.getByText(`Team ${teamName} was created.`)).toBeVisible()
  await expect(page.getByRole("heading", { name: teamName })).toBeVisible()
  const members = page.getByRole("table", { name: "Members" })
  await expect(members.getByRole("row").filter({ hasText: setup.ownerUserName })).toContainText("Leader")
  expect(await teamMemberCountGet(session, teamSlug)).toBe(1)

  // Add the member from the picker.
  const addSection = page.getByRole("region", { name: "Add member", exact: true })
  await addSection.getByPlaceholder("Search", { exact: true }).fill(setup.memberUserName)
  await addSection.getByPlaceholder("Search", { exact: true }).press("Enter")
  const candidate = page.getByRole("listitem").filter({ hasText: setup.memberUserName })
  await expect(candidate).toBeVisible()
  await candidate.getByRole("button", { name: "Add", exact: true }).click()
  await expect(page.getByText(`${setup.memberUserName} was added to ${teamName}.`)).toBeVisible()
  await expect(members.getByRole("row").filter({ hasText: setup.memberUserName })).toBeVisible()
  expect(await teamMemberCountGet(session, teamSlug)).toBe(2)

  // The team filter on the people list shows both, and the leader cannot be removed.
  const leaderRow = members.getByRole("row").filter({ hasText: setup.ownerUserName })
  await expect(leaderRow.getByRole("button", { name: /cannot be removed/ })).toBeDisabled()

  // Remove the member after confirming.
  const memberRow = members.getByRole("row").filter({ hasText: setup.memberUserName })
  await memberRow.getByRole("button", { name: "Remove", exact: true }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Continue", exact: true }).click()
  await expect(page.getByText(`${setup.memberUserName} is now Unassigned.`)).toBeVisible()
  await expect(memberRow).toHaveCount(0)
  expect(await teamMemberCountGet(session, teamSlug)).toBe(1)

  // The removed person is listed as unassigned.
  await page.goto(`/orgs/${session.organizationSlug}/users?tab=teams&team=unassigned`)
  const unassigned = page.getByRole("table", { name: "Unassigned" })
  await expect(unassigned.getByText(setup.memberUserName).first()).toBeVisible({ timeout: 30_000 })

  // Deleting the team asks for confirmation and removes it for good.
  await page.goto(`/orgs/${session.organizationSlug}/users?tab=teams&team=${teamSlug}`)
  await page.getByRole("button", { name: "Delete team", exact: true }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Continue", exact: true }).click()
  await expect(page.getByText(`Team ${teamName} was deleted. Its members are now Unassigned.`)).toBeVisible()
  await expect(page.getByText("No teams exist in this organization yet.", { exact: true })).toBeVisible()
  await expect(teamMemberCountGet(session, teamSlug)).rejects.toThrow()
})

const teamCountSchema = v.looseObject({ team: v.looseObject({ memberCount: v.number() }) })

// One service-user sign-in per test: the password login is rate limited per client address.
const serviceSessions = new WeakMap<LiveOrgOwnerMfaSession, Promise<E2eWorkflowSession>>()

/** Reads the team's member count as the service user (realm administrator) through the tenant API. */
async function teamMemberCountGet(session: LiveOrgOwnerMfaSession, teamSlug: string): Promise<number> {
  const { api, serviceUsername, servicePassword } = session.context
  const cached = serviceSessions.get(session)
  const service = cached ?? api.login(session.setup.realmId, serviceUsername, servicePassword)
  if (cached === undefined) serviceSessions.set(session, service)
  const team = await api.authenticatedJson(
    await service,
    "GET",
    `/realms/${encodeURIComponent(session.setup.realmId)}/organizations/${encodeURIComponent(session.setup.organizationId)}/teams/${encodeURIComponent(teamSlug)}`,
    undefined,
    teamCountSchema,
    "liveMachineTeams.teamGet",
  )
  return team.team.memberCount
}
