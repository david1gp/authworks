import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { serverApplicationCreate } from "../../../compositions/serverApplicationCreate.js"
import { storageDatabaseOpen } from "../../../platform/storage/storageDatabaseOpen.js"
import { organizationCreate } from "../../organizations/actions/organizationCreate.js"
import { realmAdministratorGrant } from "../../realms/actions/realmAdministratorGrant.js"
import { realmCreate } from "../../realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../../realms/domain/realmSystemContextCreate.js"
import { sessionIssue } from "../../sessions/actions/sessionIssue.js"
import { userCreate } from "../../users/actions/userCreate.js"
import { userLifecycleSet } from "../../users/actions/userLifecycleSet.js"
import { projectCreate } from "../actions/projectCreate.js"
import { projectRoleCreate } from "../actions/projectRoleCreate.js"
import { projectUserAssignmentCreate } from "../actions/projectUserAssignmentCreate.js"

const domain = "expected-role-keys.example.com"
const system = realmSystemContextCreate()

function unwrap<T>(result: { success: true; data: T } | { success: false; errorMessage: string }): T {
  if (!result.success) throw new Error(result.errorMessage)
  return result.data
}

test("an assignment update with expected role keys is applied only when they match the stored ones", async () => {
  const directory = await mkdtemp(join(tmpdir(), "authworks-expected-role-keys-"))
  const databasePath = join(directory, "authworks.sqlite")
  const app = unwrap(serverApplicationCreate({ databasePath, publicOrigin: `https://${domain}` }))
  const database = unwrap(storageDatabaseOpen(databasePath))
  try {
    const realmId = unwrap(realmCreate({ context: system, database, input: { domain, name: "Roles" } })).realm.id
    const userId = unwrap(
      userCreate({
        context: system,
        database,
        input: { email: "admin@example.com", profile: { displayName: "Admin" }, userName: "admin" },
        realmId,
      }),
    ).user.id
    unwrap(userLifecycleSet({ context: system, database, input: { state: "active" }, realmId, userId }))
    unwrap(realmAdministratorGrant({ context: system, database, realmId, userId }))
    const organizationId = unwrap(
      organizationCreate({ context: system, database, input: { name: "Org", ownerUserId: userId }, realmId }),
    ).organization.id
    const projectId = unwrap(
      projectCreate({
        context: system,
        database,
        input: { authorizationRequired: false, name: "App", organizationId, projectAccessRequired: false },
        realmId,
      }),
    ).project.id
    for (const key of ["a", "b", "c"])
      unwrap(projectRoleCreate({ context: system, database, input: { displayName: key, key }, projectId, realmId }))
    const assignmentId = unwrap(
      projectUserAssignmentCreate({
        context: system,
        database,
        input: { roleKeys: ["a", "b"], userId },
        projectId,
        realmId,
      }),
    ).assignment.id
    const { token } = unwrap(
      sessionIssue({
        assurance: "authenticated",
        authenticationMethod: "password",
        database,
        realmId,
        subjectId: userId,
        userId,
      }),
    )
    const update = async (body: Record<string, unknown>) => {
      const response = await app.fetch(
        new Request(`https://${domain}/realms/${realmId}/projects/${projectId}/assignments/${assignmentId}`, {
          body: JSON.stringify(body),
          headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
          method: "PATCH",
        }),
      )
      const payload = (await response.json()) as { assignment?: { roleKeys: string[] }; error?: { code: string } }
      return { status: response.status, code: payload.error?.code, roleKeys: payload.assignment?.roleKeys }
    }

    expect(await update({ roleKeys: ["a", "b", "c"], expectedRoleKeys: ["b", "a"] })).toMatchObject({
      status: 200,
      roleKeys: ["a", "b", "c"],
    })
    for (const expectedRoleKeys of [["a", "b"], ["a", "b", "c", "c"], []])
      expect(await update({ roleKeys: ["a"], expectedRoleKeys })).toMatchObject({
        status: 409,
        code: "projects.conflict",
      })
    expect((await update({ expectedRoleKeys: ["a", "b", "c"] })).status).toBe(400)
    // Unknown fields are refused, which is what a server without `expectedRoleKeys` does with that field.
    expect((await update({ roleKeys: ["a"], unknownField: true })).status).toBeGreaterThanOrEqual(400)
    // Without the field the request behaves as before and replaces the list.
    expect(await update({ roleKeys: ["c"] })).toMatchObject({ status: 200, roleKeys: ["c"] })
  } finally {
    app.stop()
    database.close()
    await rm(directory, { force: true, recursive: true })
  }
})
