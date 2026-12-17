import type { Page } from "@playwright/test"
import * as v from "valibot"
import { e2eTestEmailCreate } from "./harness/e2eTestEmailCreate.js"
import { liveTestUserNameCreate } from "./liveTestUserNameCreate.js"
import { e2eWorkflowContextCreate, e2eWorkflowEntityRecord } from "./workflows/shared/e2eWorkflowContextCreate.js"

export type LiveUserFixture = {
  readonly email: string
  readonly password: string
  readonly realmId: string
  readonly userId: string
  readonly userName: string
}

const idResponseSchema = v.looseObject({ user: v.looseObject({ id: v.string() }) })

/**
 * Provisions an active, email-verified member of the dev organization with a password, through
 * the tenant API as the E2E service user. The membership is what the organization-scoped sign-in
 * requires, the same as the dev member account. Recorded in the run checkpoint for cleanup.
 */
export async function liveUserFixtureCreate(
  page: Page,
  input: { readonly label: string; readonly password: string },
): Promise<LiveUserFixture> {
  const context = e2eWorkflowContextCreate(page)
  const discovered = await context.api.discovery(context.organizationDomain)
  const realmId = discovered.realmId
  const realmPath = `/realms/${encodeURIComponent(realmId)}`
  const session = await context.api.login(realmId, context.serviceUsername, context.servicePassword)
  const userName = liveTestUserNameCreate(context.runId, input.label)
  const email = e2eTestEmailCreate(userName)
  const created = await context.api.authenticatedJson(
    session,
    "POST",
    `${realmPath}/users`,
    { email, profile: { displayName: userName }, userName },
    idResponseSchema,
    "liveUserFixtureCreate.userCreate",
  )
  const userId = created.user.id
  e2eWorkflowEntityRecord(context.checkpointPath, {
    createdAt: new Date().toISOString(),
    id: userId,
    kind: "user",
    name: userName,
  })
  const userPath = `${realmPath}/users/${encodeURIComponent(userId)}`
  await context.api.authenticatedJson(
    session,
    "POST",
    `${userPath}/lifecycle`,
    { state: "active" },
    v.looseObject({}),
    "liveUserFixtureCreate.activate",
  )
  await context.api.authenticatedJson(
    session,
    "POST",
    `${userPath}/verification`,
    { state: "verified" },
    v.looseObject({}),
    "liveUserFixtureCreate.verify",
  )
  await context.api.authenticatedJson(
    session,
    "POST",
    `${realmPath}/organizations/${encodeURIComponent(discovered.organizationId)}/memberships`,
    { roles: ["member"], userId },
    v.looseObject({}),
    "liveUserFixtureCreate.membership",
  )
  await context.api.authenticatedJson(
    session,
    "PUT",
    `${userPath}/password`,
    { password: input.password },
    v.looseObject({}),
    "liveUserFixtureCreate.password",
  )
  return { email, password: input.password, realmId, userId, userName }
}
