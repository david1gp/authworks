import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { resultCreate } from "../../platform/errors/resultCreate.js"
import type { StorageDatabase } from "../../platform/storage/storageDatabaseOpen.js"
import { storageDatabaseOpen } from "../../platform/storage/storageDatabaseOpen.js"
import { platformTestkitCreate } from "../../platform/testkit/platformTestkitCreate.js"
import { emailOtpServerAppCreate } from "../emailOtp/server/emailOtpServerAppCreate.js"
import { organizationCreate } from "../organizations/actions/organizationCreate.js"
import { organizationInvitationAccept } from "../organizations/actions/organizationInvitationAccept.js"
import { organizationInvitationCreate } from "../organizations/actions/organizationInvitationCreate.js"
import { organizationLoginPolicySet } from "../organizations/actions/organizationLoginPolicySet.js"
import { organizationMembershipCreate } from "../organizations/actions/organizationMembershipCreate.js"
import { organizationMembershipRemove } from "../organizations/actions/organizationMembershipRemove.js"
import { organizationRepositoryCreate } from "../organizations/persistence/organizationRepositoryCreate.js"
import { realmCreate } from "../realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../realms/domain/realmSystemContextCreate.js"
import { userCreate } from "../users/actions/userCreate.js"
import { userEmailVerificationSet } from "../users/actions/userEmailVerificationSet.js"
import { userLifecycleSet } from "../users/actions/userLifecycleSet.js"
import { externalIdentityProviderCreate } from "./actions/externalIdentityProviderCreate.js"
import type { ExternalIdentityProviderPort } from "./domain/externalIdentityProviderPort.js"
import { externalIdentityServerAppCreate } from "./server/externalIdentityServerAppCreate.js"

const host = "external-membership.example.com"
const email = "provider-user@example.com"
const context = realmSystemContextCreate()

const providerPort: ExternalIdentityProviderPort = {
  authorizationUrlCreate(_configuration, input) {
    return resultCreate(`https://provider.example/authorize?state=${encodeURIComponent(input.state)}`)
  },
  callbackExchange(_configuration, input) {
    return Promise.resolve(
      resultCreate({
        displayName: "Provider User",
        email,
        emailVerified: true,
        externalSubject: "provider-subject",
        ...(input.nonce === undefined ? {} : { nonce: input.nonce }),
        providerType: "google",
        username: "provider-user",
      }),
    )
  },
}

async function withFixture(operation: (fixture: ReturnType<typeof fixtureCreate>) => Promise<void>) {
  const directory = await mkdtemp(join(tmpdir(), "authworks-external-membership-"))
  const opened = storageDatabaseOpen(join(directory, "authworks.sqlite"), platformTestkitCreate().runtime)
  if (!opened.success) throw new Error(opened.errorMessage)
  try {
    await operation(fixtureCreate(opened.data))
  } finally {
    opened.data.close()
    await rm(directory, { force: true, recursive: true })
  }
}

function fixtureCreate(database: StorageDatabase) {
  const realm = realmCreate({ context, database, input: { domain: host, name: "External membership" } })
  if (!realm.success) throw new Error(realm.errorMessage)
  const realmId = realm.data.realm.id
  const organizationSeed = (name: string) => {
    const created = organizationCreate({ context, database, input: { name }, realmId })
    if (!created.success) throw new Error(created.errorMessage)
    return created.data.organization.id
  }
  const organizationId = organizationSeed("Acme")
  const provider = externalIdentityProviderCreate({
    allowDevelopmentFallback: true,
    context,
    database,
    input: {
      allowAccountCreation: true,
      clientId: "external-client",
      clientSecret: "external-secret",
      displayName: "Google",
      redirectUri: `https://${host}/callback`,
      type: "google",
    },
    realmId,
  })
  if (!provider.success) throw new Error(provider.errorMessage)
  const providerPath = `https://${host}/realms/${realmId}/external-identity/${provider.data.provider.id}`
  const app = externalIdentityServerAppCreate({
    allowDevelopmentFallback: true,
    database,
    providerPorts: { google: providerPort },
  })
  const start = async (startOrganizationId?: string) => {
    const response = await app.request(`${providerPath}/start`, {
      body: JSON.stringify(startOrganizationId === undefined ? {} : { organizationId: startOrganizationId }),
      headers: { "content-type": "application/json" },
      method: "POST",
    })
    expect(response.status).toBe(200)
    const { authorizationUrl } = (await response.json()) as { authorizationUrl: string }
    return new URL(authorizationUrl).searchParams.get("state") ?? ""
  }
  const callback = (state: string, extraQuery = "") =>
    app.request(`${providerPath}/callback?code=provider-code&state=${encodeURIComponent(state)}${extraQuery}`)
  const signIn = async (startOrganizationId?: string) => {
    const response = await callback(await start(startOrganizationId))
    expect(response.status).toBe(200)
    return ((await response.json()) as { authentication: { userId: string } }).authentication.userId
  }
  const memberships = (membershipOrganizationId = organizationId) => {
    const listed = organizationRepositoryCreate(database.db).organizationMembershipList(membershipOrganizationId)
    if (!listed.success) throw new Error(listed.errorMessage)
    return listed.data.map((membership) => ({
      id: membership.id,
      roles: JSON.parse(membership.roles) as string[],
      userId: membership.userId,
    }))
  }
  const count = (table: string) =>
    (database.sqlite.query(`SELECT COUNT(*) AS total FROM ${table}`).get() as { total: number }).total
  const registrationClose = () => {
    const closed = organizationLoginPolicySet({
      context,
      database,
      input: { allowRegistration: false },
      organizationId,
      realmId,
    })
    if (!closed.success) throw new Error(closed.errorMessage)
  }
  const existingUserSeed = () => {
    const created = userCreate({
      context,
      database,
      input: { email, profile: { displayName: "Existing" }, userName: "existing" },
      realmId,
    })
    if (!created.success) throw new Error(created.errorMessage)
    const target = { context, database, realmId, userId: created.data.user.id }
    const activated = userLifecycleSet({ ...target, input: { state: "active" } })
    if (!activated.success) throw new Error(activated.errorMessage)
    const verified = userEmailVerificationSet({ ...target, input: { state: "verified" } })
    if (!verified.success) throw new Error(verified.errorMessage)
    return created.data.user.id
  }
  const organizationProviderStart = async (providerOrganizationId: string, startOrganizationId: string) => {
    const scoped = externalIdentityProviderCreate({
      allowDevelopmentFallback: true,
      context,
      database,
      input: {
        allowAccountCreation: true,
        clientId: "scoped-client",
        clientSecret: "scoped-secret",
        displayName: "Scoped Google",
        organizationId: providerOrganizationId,
        redirectUri: `https://${host}/callback`,
        type: "google",
      },
      realmId,
    })
    if (!scoped.success) throw new Error(scoped.errorMessage)
    return app.request(`https://${host}/realms/${realmId}/external-identity/${scoped.data.provider.id}/start`, {
      body: JSON.stringify({ organizationId: startOrganizationId }),
      headers: { "content-type": "application/json" },
      method: "POST",
    })
  }
  return {
    callback,
    count,
    database,
    existingUserSeed,
    memberships,
    organizationId,
    organizationProviderStart,
    organizationSeed,
    realmId,
    registrationClose,
    signIn,
    start,
  }
}

test("a new provider account becomes a member and can then sign in to the organization by email code", async () => {
  await withFixture(async (fixture) => {
    const userId = await fixture.signIn(fixture.organizationId)
    expect(fixture.memberships()).toMatchObject([{ roles: ["member"], userId }])

    let delivery: { challengeId: string; code: string } | undefined
    const app = emailOtpServerAppCreate({
      database: fixture.database,
      onDelivery: (value) => {
        delivery = value
      },
    })
    const post = (path: string, body: object) =>
      app.request(`https://${host}/realms/${fixture.realmId}/email-otp/${path}`, {
        body: JSON.stringify(body),
        headers: { "content-type": "application/json" },
        method: "POST",
      })
    expect((await post("start", { email, organizationId: fixture.organizationId })).status).toBe(200)
    if (delivery === undefined) throw new Error("The email code was not delivered.")
    const verified = await post("verify", { challengeId: delivery.challengeId, code: delivery.code })
    expect(verified.status).toBe(200)
  })
})

test("a new provider account gets no membership while the organization has registration closed", async () => {
  await withFixture(async (fixture) => {
    fixture.registrationClose()
    await fixture.signIn(fixture.organizationId)
    expect(fixture.memberships()).toHaveLength(0)
  })
})

test("registration closed between start and callback is honoured when the account is created", async () => {
  await withFixture(async (fixture) => {
    const state = await fixture.start(fixture.organizationId)
    fixture.registrationClose()
    expect((await fixture.callback(state)).status).toBe(200)
    expect(fixture.memberships()).toHaveLength(0)
  })
})

test("a new provider account gets no membership when the flow has no organization", async () => {
  await withFixture(async (fixture) => {
    await fixture.signIn()
    expect(fixture.count("organization_memberships")).toBe(0)
  })
})

test("an organization named on the callback is ignored in favour of the one stored at start", async () => {
  await withFixture(async (fixture) => {
    const otherId = fixture.organizationSeed("Other")
    const response = await fixture.callback(await fixture.start(fixture.organizationId), `&organizationId=${otherId}`)
    expect(response.status).toBe(200)
    expect(fixture.memberships()).toHaveLength(1)
    expect(fixture.memberships(otherId)).toHaveLength(0)
  })
})

test("a provider of one organization cannot start a flow for another organization", async () => {
  await withFixture(async (fixture) => {
    const otherId = fixture.organizationSeed("Other")
    expect((await fixture.organizationProviderStart(otherId, fixture.organizationId)).status).not.toBe(200)
  })
})

test("signing in again with a linked provider does not restore a removed membership", async () => {
  await withFixture(async (fixture) => {
    const userId = await fixture.signIn(fixture.organizationId)
    const membership = fixture.memberships()[0]
    if (membership === undefined) throw new Error("The membership was not created.")
    const removed = organizationMembershipRemove({
      context,
      database: fixture.database,
      membershipId: membership.id,
      organizationId: fixture.organizationId,
      realmId: fixture.realmId,
    })
    expect(removed.success).toBe(true)
    expect(await fixture.signIn(fixture.organizationId)).toBe(userId)
    expect(fixture.memberships()).toHaveLength(0)
  })
})

test("auto-linking a removed member by email does not make them a member again", async () => {
  await withFixture(async (fixture) => {
    const userId = fixture.existingUserSeed()
    const added = organizationMembershipCreate({
      context,
      database: fixture.database,
      input: { roles: ["member"], userId },
      organizationId: fixture.organizationId,
      realmId: fixture.realmId,
    })
    if (!added.success) throw new Error(added.errorMessage)
    const removed = organizationMembershipRemove({
      context,
      database: fixture.database,
      membershipId: added.data.membership.id,
      organizationId: fixture.organizationId,
      realmId: fixture.realmId,
    })
    expect(removed.success).toBe(true)
    const policy = organizationLoginPolicySet({
      context,
      database: fixture.database,
      input: { allowExternalIdentityAutoLinking: true },
      organizationId: fixture.organizationId,
      realmId: fixture.realmId,
    })
    expect(policy.success).toBe(true)

    expect(await fixture.signIn(fixture.organizationId)).toBe(userId)
    expect(fixture.count("external_identities")).toBe(1)
    expect(fixture.memberships()).toHaveLength(0)
  })
})

test("accepting an invitation after the first provider sign-in adds its role to the one membership", async () => {
  await withFixture(async (fixture) => {
    const invitation = organizationInvitationCreate({
      context,
      database: fixture.database,
      input: { email, roles: ["admin"] },
      organizationId: fixture.organizationId,
      realmId: fixture.realmId,
    })
    if (!invitation.success) throw new Error(invitation.errorMessage)
    const userId = await fixture.signIn(fixture.organizationId)
    const accepted = organizationInvitationAccept({
      database: fixture.database,
      input: { token: invitation.data.token, userId },
      realmId: fixture.realmId,
    })
    expect(accepted.success).toBe(true)
    expect(fixture.memberships()).toMatchObject([{ roles: ["admin", "member"], userId }])
  })
})

test("a failed membership write leaves no account, identity link or audit event behind", async () => {
  await withFixture(async (fixture) => {
    const state = await fixture.start(fixture.organizationId)
    const eventsBefore = fixture.count("events")
    fixture.database.sqlite.run(
      "CREATE TRIGGER membership_refuse BEFORE INSERT ON organization_memberships BEGIN SELECT RAISE(ABORT, 'no'); END",
    )
    const response = await fixture.callback(state)
    expect(response.status).not.toBe(200)
    expect(fixture.count("users")).toBe(0)
    expect(fixture.count("external_identities")).toBe(0)
    // Only the failure record written outside the rolled-back sign-in remains.
    expect(fixture.count("events")).toBe(eventsBefore + 1)
  })
})
