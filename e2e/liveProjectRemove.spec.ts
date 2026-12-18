import { expect, type Page } from "@playwright/test"
import * as v from "valibot"
import { e2eTest as test } from "./harness/e2eTest.js"
import { e2eTestNameCreate } from "./harness/e2eTestNameCreate.js"
import { livePageIntactExpect } from "./liveActionErrorsSupport.js"
import { liveOrgAdminSignIn } from "./liveOrgAdminSignIn.js"
import type { E2eWorkflowSession } from "./workflows/shared/e2eWorkflowApiClientCreate.js"
import {
  type E2eWorkflowContext,
  e2eWorkflowContextCreate,
  e2eWorkflowEntityRecord,
} from "./workflows/shared/e2eWorkflowContextCreate.js"

// Console removal paths with no live coverage before: a project role removed from the roles tab, then the project
// removed from its detail page (typed name confirmation). Created through the API, removed through the UI, and the
// API is asked again afterwards.

const roleListSchema = v.looseObject({ items: v.array(v.looseObject({ key: v.string() })) })
const projectCreatedSchema = v.looseObject({ project: v.looseObject({ id: v.string() }) })

type ProjectFixture = {
  readonly id: string
  readonly name: string
  readonly path: string
  readonly roleKeys: readonly string[]
}

/** Creates a project with the given role keys through the API and records it for the run cleanup. */
async function projectFixtureCreate(
  context: E2eWorkflowContext,
  service: E2eWorkflowSession,
  input: { readonly label: string; readonly roleKeys: readonly string[] },
): Promise<ProjectFixture> {
  const discovered = await context.api.discovery(context.organizationDomain)
  const realmPath = `/realms/${encodeURIComponent(discovered.realmId)}`
  const name = e2eTestNameCreate(context.runId, `${input.label}-${crypto.randomUUID().slice(0, 8)}`)
  const created = await context.api.authenticatedJson(
    service,
    "POST",
    `${realmPath}/projects`,
    { name, organizationId: discovered.organizationId },
    projectCreatedSchema,
    "liveProjectRemove.projectCreate",
  )
  // Recorded so the run cleanup removes the project when a step fails before the console deletes it.
  e2eWorkflowEntityRecord(context.checkpointPath, {
    createdAt: new Date().toISOString(),
    id: created.project.id,
    kind: "project",
    name,
  })
  const path = `${realmPath}/projects/${encodeURIComponent(created.project.id)}`
  for (const key of input.roleKeys) {
    await context.api.authenticatedJson(
      service,
      "POST",
      `${path}/roles`,
      { displayName: key, key },
      v.looseObject({}),
      "liveProjectRemove.roleCreate",
    )
  }
  return { id: created.project.id, name, path, roleKeys: input.roleKeys }
}

async function roleKeysListed(
  context: E2eWorkflowContext,
  service: E2eWorkflowSession,
  project: ProjectFixture,
): Promise<string[]> {
  const listed = await context.api.authenticatedJson(
    service,
    "GET",
    `${project.path}/roles`,
    undefined,
    roleListSchema,
    "liveProjectRemove.roleList",
  )
  return listed.items.map((role) => role.key)
}

/** Removes one role from the roles tab after confirming; the row leaves the table. */
async function roleRemoveInConsole(page: Page, project: ProjectFixture, roleKey: string): Promise<void> {
  await page.goto(`/admin/projects/${project.id}?tab=roles`)
  const roleRow = page.getByRole("row").filter({ hasText: roleKey })
  await expect(roleRow).toBeVisible()
  await roleRow.getByRole("button", { name: "Remove", exact: true }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Continue", exact: true }).click()
  await expect(page.getByRole("row").filter({ hasText: roleKey })).toHaveCount(0)
}

test("an administrator removes a project role and then the project from the console; the API no longer returns them", async ({
  page,
}) => {
  const context = e2eWorkflowContextCreate(page)
  const service = await context.api.login(
    (await context.api.discovery(context.organizationDomain)).realmId,
    context.serviceUsername,
    context.servicePassword,
  )
  const token = crypto.randomUUID().slice(0, 8)
  const retiredKey = `retire-${token}`
  const keptKey = `keep-${token}`
  const project = await projectFixtureCreate(context, service, {
    label: "Remove",
    roleKeys: [retiredKey, keptKey],
  })

  await liveOrgAdminSignIn(page, { password: context.servicePassword, username: context.serviceUsername })

  await test.step("remove one role from the roles tab", async () => {
    await roleRemoveInConsole(page, project, retiredKey)
    await livePageIntactExpect(page)
    await expect(page.getByRole("heading", { level: 1 }).first()).toContainText(project.name)
    expect(await roleKeysListed(context, service, project)).toEqual([keptKey])
  })

  await test.step("delete the project with its exact name", async () => {
    await page.goto(`/admin/projects/${project.id}`)
    await expect(page.getByRole("heading", { level: 1 }).first()).toContainText(project.name)
    await page.getByRole("button", { name: "Delete project", exact: true }).click()
    const dialog = page.getByRole("dialog", { name: "Delete this project" })
    await expect(dialog).toBeVisible()
    await dialog.getByLabel("Project name", { exact: true }).fill(`${project.name} (wrong)`)
    await dialog.getByRole("button", { name: "Delete project", exact: true }).click()
    await expect(dialog.getByText("The project name does not match.", { exact: true })).toBeVisible()
    await expect(dialog).toBeVisible()

    await dialog.getByLabel("Project name", { exact: true }).fill(project.name)
    const deleted = page.waitForResponse(
      (response) =>
        response.request().method() === "DELETE" &&
        new URL(response.url()).pathname.endsWith(`/projects/${project.id}`),
    )
    await dialog.getByRole("button", { name: "Delete project", exact: true }).click()
    // The typed name is followed by the console's own confirmation of the deletion.
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete project", exact: true }).click()
    expect((await deleted).status()).toBe(200)
    await page.waitForURL(/\/projects(?:\?.*)?$/, { timeout: 30_000 })
    await expect(page.getByRole("link", { name: project.name })).toHaveCount(0)
  })

  await test.step("the API no longer finds the project", async () => {
    await expect(
      context.api.authenticatedJson(
        service,
        "GET",
        project.path,
        undefined,
        v.looseObject({}),
        "liveProjectRemove.projectGone",
      ),
    ).rejects.toThrow("projects.not-found")
  })
})

// Known defect (app code, not fixed here): `roleDelete` in `src/features/projects/ui/projectAdminPageStateCreate.ts`
// sets the page status to "empty" when the last role of a project with no grants is removed. The project detail
// then renders its empty state in place of the whole page (no project name, tabs, or "Delete project" action).
// Expected: the project page stays and the roles table shows its empty state. Remove `test.fail` once fixed.
test("removing the last role of a project keeps the project page on screen", async ({ page }) => {
  const context = e2eWorkflowContextCreate(page)
  const service = await context.api.login(
    (await context.api.discovery(context.organizationDomain)).realmId,
    context.serviceUsername,
    context.servicePassword,
  )
  const project = await projectFixtureCreate(context, service, {
    label: "Last role",
    roleKeys: [`only-${crypto.randomUUID().slice(0, 8)}`],
  })
  await liveOrgAdminSignIn(page, { password: context.servicePassword, username: context.serviceUsername })
  await roleRemoveInConsole(page, project, project.roleKeys[0] ?? "")
  await expect(page.getByRole("heading", { level: 1 }).first()).toContainText(project.name)
  await expect(page.getByRole("button", { name: "Delete project", exact: true })).toBeVisible()
})
