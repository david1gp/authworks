import { expect, type Page } from "@playwright/test"
import * as v from "valibot"
import { e2eTest as test } from "./harness/e2eTest.js"
import { e2eTestNameCreate } from "./harness/e2eTestNameCreate.js"
import { liveAccountPasswordScreen } from "./liveAccountPasswordScreen.js"
import {
  liveActionErrorDetailExpect,
  liveApiErrorLogCollect,
  liveApiErrorLogEntryExpect,
  liveErrorBodySchema,
  livePageIntactExpect,
  liveRequestIdPattern,
} from "./liveActionErrorsSupport.js"
import { liveE2ePasswordCreate } from "./liveE2ePasswordCreate.js"
import { liveLoginScreen } from "./liveLoginScreen.js"
import { liveOrgAdminSignIn } from "./liveOrgAdminSignIn.js"
import { liveOrgAdminUserScreen } from "./liveOrgAdminUserScreen.js"
import { liveRealmPasswordPolicyApply } from "./liveRealmPasswordPolicyApply.js"
import { liveUserFixtureCreate } from "./liveUserFixtureCreate.js"
import { e2eWorkflowContextCreate, e2eWorkflowEntityRecord } from "./workflows/shared/e2eWorkflowContextCreate.js"

// Refused actions in the admin console and the account settings are shown where they were triggered: a dialog keeps
// its fields and shows the error code and request id, a confirm action shows an inline notice, and the page stays.
// Each refusal is checked against the response the browser received and the `authworks.api.error` console entry.

const policyMessage = "The password does not meet the password policy."

async function userMenuAction(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: "More actions", exact: true }).first().click()
  await page.getByRole("menuitem", { name, exact: true }).click()
}

test("a password the realm policy refuses stays in the set-password dialog with its code and request id, and the browser logs the failure", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const discovered = await context.api.discovery(context.organizationDomain)
  const password = liveE2ePasswordCreate(context.runId, "action-errors-password")
  const refusedPassword = "Aa1!short"

  await liveRealmPasswordPolicyApply(
    { baseUrl: context.baseUrl, overrides: { minimumLength: 16 }, realmId: discovered.realmId },
    async () => {
      const target = await liveUserFixtureCreate(page, { label: "action-errors-password", password })
      const slug = await liveOrgAdminSignIn(page, {
        password: context.servicePassword,
        username: context.serviceUsername,
      })
      const admin = liveOrgAdminUserScreen(page, slug)
      await admin.open(target.userId)
      const apiErrors = liveApiErrorLogCollect(page)

      await userMenuAction(page, "Set password")
      const dialog = page.getByRole("dialog", { name: "Set a new password" })
      await expect(dialog).toBeVisible()
      await dialog.getByLabel("New password", { exact: true }).fill(refusedPassword)
      await dialog.getByLabel("Confirm the new password", { exact: true }).fill(refusedPassword)
      const refused = page.waitForResponse(
        (response) =>
          response.request().method() !== "GET" &&
          new URL(response.url()).pathname.endsWith(`/${target.userId}/password`),
      )
      await dialog.getByRole("button", { name: "Set password", exact: true }).click()
      const response = await refused
      expect(response.status()).toBeGreaterThanOrEqual(400)
      const requestId = response.headers()["x-request-id"] ?? ""
      expect(requestId).toMatch(liveRequestIdPattern)
      const body = v.parse(liveErrorBodySchema, await response.json())
      expect(body.error.requestId).toBe(requestId)

      // The dialog stays open with the server's message, the code and the request id; the page header stays.
      await expect(dialog).toBeVisible()
      await expect(dialog.getByRole("alert")).toContainText(policyMessage)
      await liveActionErrorDetailExpect(dialog, { code: body.error.code, requestId })
      await livePageIntactExpect(page)

      const logged = await liveApiErrorLogEntryExpect(apiErrors, requestId)
      expect(logged.code).toBe(body.error.code)
      expect(logged.status).toBe(response.status())
      expect(logged.method).toBe(response.request().method())
      expect(logged.path).toContain("/password")

      // Closing the dialog leaves the stored password as it was.
      await page.keyboard.press("Escape")
      await expect(dialog).toBeHidden()
      await livePageIntactExpect(page)
      const stillWorks = await context.api.login(discovered.realmId, target.userName, password)
      expect(stillWorks.userId).toBe(target.userId)
    },
  )
})

test("removing a realm administrator who was already removed elsewhere is refused inline on the profile, with its code and request id", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const discovered = await context.api.discovery(context.organizationDomain)
  const realmPath = `/realms/${encodeURIComponent(discovered.realmId)}`
  const target = await liveUserFixtureCreate(page, {
    label: "action-errors-revoke",
    password: liveE2ePasswordCreate(context.runId, "action-errors-revoke"),
  })
  const service = await context.api.login(discovered.realmId, context.serviceUsername, context.servicePassword)
  await context.api.authenticatedJson(
    service,
    "POST",
    `${realmPath}/administrators`,
    { userId: target.userId },
    v.looseObject({}),
    "liveActionErrors.administratorGrant",
  )

  const slug = await liveOrgAdminSignIn(page, {
    password: context.servicePassword,
    username: context.serviceUsername,
  })
  const admin = liveOrgAdminUserScreen(page, slug)
  await admin.open(target.userId)
  const apiErrors = liveApiErrorLogCollect(page)

  // Another administrator removes the same realm administrator after this profile was loaded.
  await context.api.authenticatedJson(
    service,
    "DELETE",
    `${realmPath}/administrators/${encodeURIComponent(target.userId)}`,
    undefined,
    v.looseObject({}),
    "liveActionErrors.administratorRevokeElsewhere",
  )

  await userMenuAction(page, "Remove realm administrator")
  const confirmation = page.getByRole("alertdialog")
  await expect(confirmation).toBeVisible()
  const refused = page.waitForResponse(
    (response) =>
      response.request().method() === "DELETE" &&
      new URL(response.url()).pathname.endsWith(`/administrators/${target.userId}`),
  )
  await confirmation.getByRole("button", { name: "Continue", exact: true }).click()
  const response = await refused
  expect(response.status()).toBe(404)
  const requestId = response.headers()["x-request-id"] ?? ""
  expect(requestId).toMatch(liveRequestIdPattern)
  const body = v.parse(liveErrorBodySchema, await response.json())
  expect(body.error.code).toBe("realms.administrator-not-found")
  expect(body.error.requestId).toBe(requestId)

  // The refusal is an inline notice near the page header, and the profile stays on screen.
  const notice = page.getByRole("alert").filter({ has: page.locator(`[data-request-id="${requestId}"]`) })
  await liveActionErrorDetailExpect(notice, { code: body.error.code, requestId })
  await livePageIntactExpect(page)
  await expect(page.getByRole("heading", { level: 1 }).first()).toContainText(target.userName)
  await liveApiErrorLogEntryExpect(apiErrors, requestId)
})

test("a team name already in use is refused inside the create-team dialog with its code and request id, and the teams page stays", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const discovered = await context.api.discovery(context.organizationDomain)
  const realmPath = `/realms/${encodeURIComponent(discovered.realmId)}`
  const orgPath = `${realmPath}/organizations/${encodeURIComponent(discovered.organizationId)}/teams`
  const leader = await liveUserFixtureCreate(page, {
    label: "action-errors-leader",
    password: liveE2ePasswordCreate(context.runId, "action-errors-leader"),
  })
  // The leader picker disables users who already lead a team, so the refused create picks a different person.
  const pickedLeader = await liveUserFixtureCreate(page, {
    label: "action-errors-picked-leader",
    password: liveE2ePasswordCreate(context.runId, "action-errors-picked-leader"),
  })
  const teamName = `Action Errors ${crypto.randomUUID().slice(0, 8)}`
  const teamSlug = teamName.toLowerCase().replace(/[^a-z0-9]+/g, "-")
  const service = await context.api.login(discovered.realmId, context.serviceUsername, context.servicePassword)
  await context.api.authenticatedJson(
    service,
    "POST",
    orgPath,
    { leaderUserId: leader.userId, name: teamName, slug: teamSlug },
    v.looseObject({}),
    "liveActionErrors.teamCreate",
  )

  try {
    const slug = await liveOrgAdminSignIn(page, {
      password: context.servicePassword,
      username: context.serviceUsername,
    })
    await page.goto(`/orgs/${slug}/users?tab=teams`)
    const apiErrors = liveApiErrorLogCollect(page)
    await page.getByRole("button", { name: "Create team", exact: true }).click()
    const dialog = page.getByRole("dialog")
    await dialog.locator("#directory-team-create-name").fill(teamName)
    await dialog.getByPlaceholder("Search", { exact: true }).fill(pickedLeader.userName)
    await dialog.getByPlaceholder("Search", { exact: true }).press("Enter")
    await dialog.getByRole("radio", { name: new RegExp(pickedLeader.userName) }).check()
    const refused = page.waitForResponse(
      (candidate) => candidate.request().method() === "POST" && new URL(candidate.url()).pathname.endsWith("/teams"),
    )
    await dialog.getByRole("button", { name: "Create team", exact: true }).click()
    const response = await refused
    expect(response.status()).toBe(409)
    const requestId = response.headers()["x-request-id"] ?? ""
    expect(requestId).toMatch(liveRequestIdPattern)
    const body = v.parse(liveErrorBodySchema, await response.json())
    expect(body.error.requestId).toBe(requestId)

    await expect(dialog).toBeVisible()
    await liveActionErrorDetailExpect(dialog, { code: body.error.code, requestId })
    await livePageIntactExpect(page)
    await liveApiErrorLogEntryExpect(apiErrors, requestId)
  } finally {
    await context.api.authenticatedJson(
      service,
      "DELETE",
      `${orgPath}/${encodeURIComponent(teamSlug)}`,
      undefined,
      v.looseObject({}),
      "liveActionErrors.teamDelete",
    )
  }
})

test("a project role key already used in the project is refused inside the create-role dialog with its code and request id", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const discovered = await context.api.discovery(context.organizationDomain)
  const realmPath = `/realms/${encodeURIComponent(discovered.realmId)}`
  const projectName = e2eTestNameCreate(context.runId, `action-errors-project-${crypto.randomUUID().slice(0, 8)}`)
  const roleKey = "reader"
  const service = await context.api.login(discovered.realmId, context.serviceUsername, context.servicePassword)
  const created = await context.api.authenticatedJson(
    service,
    "POST",
    `${realmPath}/projects`,
    { name: projectName, organizationId: discovered.organizationId },
    v.looseObject({ project: v.looseObject({ id: v.string() }) }),
    "liveActionErrors.projectCreate",
  )
  const project = created.project
  // Recorded so the run cleanup removes the project even when this test fails half way.
  e2eWorkflowEntityRecord(context.checkpointPath, {
    createdAt: new Date().toISOString(),
    id: project.id,
    kind: "project",
    name: projectName,
  })
  await context.api.authenticatedJson(
    service,
    "POST",
    `${realmPath}/projects/${encodeURIComponent(project.id)}/roles`,
    { displayName: "Reader", key: roleKey },
    v.looseObject({}),
    "liveActionErrors.roleCreate",
  )

  await liveOrgAdminSignIn(page, { password: context.servicePassword, username: context.serviceUsername })
  await page.goto(`/admin/projects/${project.id}?tab=roles`)
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible()
  const apiErrors = liveApiErrorLogCollect(page)

  await page.getByRole("button", { name: "Create role" }).first().click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Role key").fill(roleKey)
  await dialog.getByLabel("Display name").fill("Reader again")
  const refused = page.waitForResponse(
    (response) => response.request().method() === "POST" && new URL(response.url()).pathname.endsWith("/roles"),
  )
  await dialog.getByRole("button", { name: "Save", exact: true }).click()
  const response = await refused
  expect(response.status()).toBe(409)
  const requestId = response.headers()["x-request-id"] ?? ""
  expect(requestId).toMatch(liveRequestIdPattern)
  const body = v.parse(liveErrorBodySchema, await response.json())
  expect(body.error.code).toBe("projects.already-exists")
  expect(body.error.requestId).toBe(requestId)

  await expect(dialog).toBeVisible()
  await liveActionErrorDetailExpect(dialog, { code: body.error.code, requestId })
  await livePageIntactExpect(page)
  await liveApiErrorLogEntryExpect(apiErrors, requestId)
})

test("a wrong current password in the account change-password dialog is refused in the dialog; the member stays signed in", async ({
  baseURL,
  browser,
  extraHTTPHeaders,
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const password = liveE2ePasswordCreate(context.runId, "action-errors-account")
  const member = await liveUserFixtureCreate(page, { label: "action-errors-account", password })

  const memberContext = await browser.newContext({ baseURL, extraHTTPHeaders })
  try {
    const memberPage = await memberContext.newPage()
    await liveLoginScreen(memberPage).open()
    await liveLoginScreen(memberPage).signIn(member.userName, password)
    await expect(memberPage).toHaveURL(/\/account$/)

    const account = liveAccountPasswordScreen(memberPage)
    await account.open()
    const apiErrors = liveApiErrorLogCollect(memberPage)
    await account.fill({
      currentPassword: `Wrong-${context.runId}-current-1!`,
      newPassword: `Changed-${context.runId}-account-1!`,
    })
    const refused = memberPage.waitForResponse(
      (response) => response.request().method() !== "GET" && new URL(response.url()).pathname.endsWith("/me/password"),
    )
    await account.submit()
    const response = await refused
    expect(response.status()).toBe(401)
    const requestId = response.headers()["x-request-id"] ?? ""
    expect(requestId).toMatch(liveRequestIdPattern)
    const body = v.parse(liveErrorBodySchema, await response.json())
    expect(body.error.code).toBe("passwords.unauthorized")
    expect(body.error.requestId).toBe(requestId)

    // The refusal is shown in the dialog, which stays open with its fields.
    await expect(account.dialog).toBeVisible()
    await liveActionErrorDetailExpect(account.dialog, { code: body.error.code, requestId })
    await expect(account.dialog.getByLabel("Current password", { exact: true })).toBeVisible()
    await liveApiErrorLogEntryExpect(apiErrors, requestId)

    // The member is not signed out: the account page still loads for the same session.
    await account.close()
    await memberPage.goto("/account")
    await expect(memberPage).toHaveURL(/\/account$/)
    await expect(memberPage.getByRole("heading", { level: 1 }).first()).toBeVisible()
    await expect(memberPage.getByText("Something went wrong.", { exact: true })).toHaveCount(0)
  } finally {
    await memberContext.close()
  }
})
