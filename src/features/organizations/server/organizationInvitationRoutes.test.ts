import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { storageDatabaseOpen } from "../../../platform/storage/storageDatabaseOpen.js"
import { platformTestkitCreate } from "../../../platform/testkit/platformTestkitCreate.js"
import { realmCreate } from "../../realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../../realms/domain/realmSystemContextCreate.js"
import { sessionIssue } from "../../sessions/actions/sessionIssue.js"
import { userCreate } from "../../users/actions/userCreate.js"
import { userDelete } from "../../users/actions/userDelete.js"
import { userEmailVerificationSet } from "../../users/actions/userEmailVerificationSet.js"
import { userLifecycleSet } from "../../users/actions/userLifecycleSet.js"
import { organizationCreate } from "../actions/organizationCreate.js"
import { organizationInvitationAccept } from "../actions/organizationInvitationAccept.js"
import { organizationInvitationCreate } from "../actions/organizationInvitationCreate.js"
import { organizationInvitationDecline } from "../actions/organizationInvitationDecline.js"
import { organizationRepositoryCreate } from "../persistence/organizationRepositoryCreate.js"
import { organizationServerAppCreate } from "./organizationServerAppCreate.js"

const system = realmSystemContextCreate("system")

async function withFixture(operation: (fixture: ReturnType<typeof fixtureCreate>) => Promise<void>) {
  const directory = await mkdtemp(join(tmpdir(), "authworks-organization-invitation-routes-"))
  const testkit = platformTestkitCreate()
  const opened = storageDatabaseOpen(join(directory, "authworks.sqlite"), testkit.runtime)
  if (!opened.success) throw new Error(opened.errorMessage)
  try {
    await operation(fixtureCreate(opened.data, testkit))
  } finally {
    opened.data.close()
    await rm(directory, { force: true, recursive: true })
  }
}

function fixtureCreate(database: StorageDatabase, testkit: ReturnType<typeof platformTestkitCreate>) {
  const realmId = realmSeed(database, "invitation-routes.example.com")
  const foreignRealmId = realmSeed(database, "invitation-routes-foreign.example.com")
  const organization = organizationCreate({ context: system, database, input: { name: "Guarded" }, realmId })
  if (!organization.success) throw new Error(organization.errorMessage)
  const organizationId = organization.data.organization.id
  const app = organizationServerAppCreate({ database, systemSecret: "system-secret" })
  const userSeed = (name: string, options: { realmId?: string; verified?: boolean; state?: string } = {}) => {
    const userRealmId = options.realmId ?? realmId
    const email = `${name}@example.com`
    const created = userCreate({
      context: system,
      database,
      input: { email, profile: { displayName: name }, userName: name },
      realmId: userRealmId,
    })
    if (!created.success) throw new Error(created.errorMessage)
    const userId = created.data.user.id
    const target = { context: system, database, realmId: userRealmId, userId }
    const activated = userLifecycleSet({ ...target, input: { state: "active" } })
    if (!activated.success) throw new Error(activated.errorMessage)
    if (options.verified !== false) {
      const verified = userEmailVerificationSet({ ...target, input: { state: "verified" } })
      if (!verified.success) throw new Error(verified.errorMessage)
    }
    return { email, id: userId }
  }
  return {
    database,
    foreignRealmId,
    realmId,
    organizationId,
    app,
    userSeed,
    userStateSet: (userId: string, state: "suspended" | "inactive" | "locked") => {
      const changed = userLifecycleSet({ context: system, database, input: { state }, realmId, userId })
      if (!changed.success) throw new Error(changed.errorMessage)
    },
    userRemove: async (userId: string) => {
      const removed = await userDelete({ context: system, database, realmId, userId })
      if (!removed.success) throw new Error(removed.errorMessage)
    },
    invite: (email: string) => {
      const invitation = organizationInvitationCreate({
        context: system,
        database,
        input: { email, roles: ["admin"] },
        organizationId,
        realmId,
      })
      if (!invitation.success) throw new Error(invitation.errorMessage)
      return invitation.data.token
    },
    memberIds: () => {
      const memberships = organizationRepositoryCreate(database.db).organizationMembershipList(organizationId)
      if (!memberships.success) throw new Error(memberships.errorMessage)
      return memberships.data.map((membership) => membership.userId)
    },
    answer: (verb: "accept" | "decline", userId: string, token: string, answerRealmId = realmId) => {
      const sessionToken = (() => {
        const issued = sessionIssue({
          assurance: "authenticated",
          authenticationMethod: "password",
          database,
          realmId: answerRealmId,
          runtime: testkit.runtime,
          userId,
        })
        if (!issued.success) throw new Error(issued.errorMessage)
        return issued.data.token
      })()
      return app.request(`https://server.test/realms/${answerRealmId}/me/invitations/${verb}`, {
        body: JSON.stringify({ token }),
        headers: { authorization: `Bearer ${sessionToken}`, "content-type": "application/json" },
        method: "POST",
      })
    },
  }
}

function realmSeed(database: StorageDatabase, domain: string): string {
  const realm = realmCreate({ context: system, database, input: { domain, name: domain } })
  if (!realm.success) throw new Error(realm.errorMessage)
  return realm.data.realm.id
}

test("an anonymous caller cannot accept or decline an invitation for any user ID", async () => {
  await withFixture(async (fixture) => {
    const invitee = fixture.userSeed("anonymous-invitee")
    const bystander = fixture.userSeed("anonymous-bystander")
    const token = fixture.invite(invitee.email)
    for (const verb of ["accept", "decline"]) {
      for (const userId of [invitee.id, bystander.id, "user-does-not-exist"]) {
        const post = (path: string, body: unknown) =>
          fixture.app.request(`https://server.test${path}`, {
            body: JSON.stringify(body),
            headers: { "content-type": "application/json" },
            method: "POST",
          })
        expect((await post(`/organizations/invitations/${verb}`, { token, userId })).status).toBe(404)
        expect((await post(`/realms/${fixture.realmId}/me/invitations/${verb}`, { token })).status).toBe(401)
      }
    }
    expect(fixture.memberIds()).toEqual([])
    // the invitation is still pending for its invitee
    expect((await fixture.answer("accept", invitee.id, token)).status).toBe(200)
  })
})

test("the invitation actions refuse unknown, foreign, suspended, inactive, locked, and deleted users", async () => {
  await withFixture(async (fixture) => {
    const { database, realmId } = fixture
    const suspended = fixture.userSeed("refused-suspended")
    const inactive = fixture.userSeed("refused-inactive")
    const locked = fixture.userSeed("refused-locked")
    const deleted = fixture.userSeed("refused-deleted")
    const foreign = fixture.userSeed("refused-foreign", { realmId: fixture.foreignRealmId })
    const cases = [
      { email: "refused-unknown@example.com", id: "user-does-not-exist" },
      foreign,
      suspended,
      inactive,
      locked,
      deleted,
    ]
    const tokens = cases.map((user) => fixture.invite(user.email))
    fixture.userStateSet(suspended.id, "suspended")
    fixture.userStateSet(inactive.id, "inactive")
    fixture.userStateSet(locked.id, "locked")
    await fixture.userRemove(deleted.id)
    for (const [index, user] of cases.entries()) {
      const input = { token: tokens[index] ?? "", userId: user.id }
      expect(organizationInvitationAccept({ database, input, realmId })).toMatchObject({
        code: "organizations.forbidden",
        success: false,
      })
      expect(organizationInvitationDecline({ database, input, realmId })).toMatchObject({
        code: "organizations.forbidden",
        success: false,
      })
    }
    expect(fixture.memberIds()).toEqual([])
  })
})

test("the invitation actions refuse an invitation answered through another realm", async () => {
  await withFixture(async (fixture) => {
    const invitee = fixture.userSeed("twin")
    const twin = fixture.userSeed("twin", { realmId: fixture.foreignRealmId })
    const token = fixture.invite(invitee.email)
    for (const verb of ["accept", "decline"] as const)
      expect((await fixture.answer(verb, twin.id, token, fixture.foreignRealmId)).status).toBe(404)
    expect(fixture.memberIds()).toEqual([])
  })
})

test("a signed-in user with a different email cannot answer the invitation", async () => {
  await withFixture(async (fixture) => {
    const invitee = fixture.userSeed("email-invitee")
    const stranger = fixture.userSeed("email-stranger")
    const token = fixture.invite(invitee.email)
    for (const verb of ["accept", "decline"] as const)
      expect((await fixture.answer(verb, stranger.id, token)).status).toBe(404)
    expect(fixture.memberIds()).toEqual([])
  })
})

test("a signed-in user whose invited email is unverified cannot answer until it is verified", async () => {
  await withFixture(async (fixture) => {
    const invitee = fixture.userSeed("unverified-invitee", { verified: false })
    const token = fixture.invite(invitee.email)
    for (const verb of ["accept", "decline"] as const) {
      const refused = await fixture.answer(verb, invitee.id, token)
      expect(refused.status).toBe(403)
      expect(await refused.json()).toMatchObject({
        error: { message: "Verify your email address before answering this invitation." },
      })
    }
    expect(fixture.memberIds()).toEqual([])
    const verified = userEmailVerificationSet({
      context: system,
      database: fixture.database,
      input: { state: "verified" },
      realmId: fixture.realmId,
      userId: invitee.id,
    })
    expect(verified.success).toBe(true)
    expect((await fixture.answer("accept", invitee.id, token)).status).toBe(200)
  })
})

test("a signed-in invitee accepts or declines once and the token cannot be used again", async () => {
  await withFixture(async (fixture) => {
    const joining = fixture.userSeed("joining")
    const declining = fixture.userSeed("declining")
    const joiningToken = fixture.invite(joining.email)
    const decliningToken = fixture.invite(declining.email)
    expect((await fixture.answer("accept", joining.id, joiningToken)).status).toBe(200)
    expect((await fixture.answer("decline", declining.id, decliningToken)).status).toBe(200)
    for (const verb of ["accept", "decline"] as const) {
      expect((await fixture.answer(verb, joining.id, joiningToken)).status).not.toBe(200)
      expect((await fixture.answer(verb, declining.id, decliningToken)).status).not.toBe(200)
    }
    expect(fixture.memberIds()).toEqual([joining.id])
  })
})
