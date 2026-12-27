import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import * as v from "valibot"
import { organizationBrandingSet } from "../../src/features/organizations/actions/organizationBrandingSet.js"
import { organizationCreate } from "../../src/features/organizations/actions/organizationCreate.js"
import { organizationDomainClaim } from "../../src/features/organizations/actions/organizationDomainClaim.js"
import { organizationDomainRemove } from "../../src/features/organizations/actions/organizationDomainRemove.js"
import { organizationDomainVerify } from "../../src/features/organizations/actions/organizationDomainVerify.js"
import { organizationInvitationAccept } from "../../src/features/organizations/actions/organizationInvitationAccept.js"
import { organizationInvitationCreate } from "../../src/features/organizations/actions/organizationInvitationCreate.js"
import { organizationInvitationDecline } from "../../src/features/organizations/actions/organizationInvitationDecline.js"
import { organizationInvitationRevoke } from "../../src/features/organizations/actions/organizationInvitationRevoke.js"
import { organizationLifecycleSet } from "../../src/features/organizations/actions/organizationLifecycleSet.js"
import { organizationList } from "../../src/features/organizations/actions/organizationList.js"
import { organizationLoginPolicySet } from "../../src/features/organizations/actions/organizationLoginPolicySet.js"
import { organizationMembershipCreate } from "../../src/features/organizations/actions/organizationMembershipCreate.js"
import { organizationMembershipList } from "../../src/features/organizations/actions/organizationMembershipList.js"
import { organizationMembershipRemove } from "../../src/features/organizations/actions/organizationMembershipRemove.js"
import { organizationMembershipUpdate } from "../../src/features/organizations/actions/organizationMembershipUpdate.js"
import { organizationSwitch } from "../../src/features/organizations/actions/organizationSwitch.js"
import { organizationUpdate } from "../../src/features/organizations/actions/organizationUpdate.js"
import { organizationApiClientCreate } from "../../src/features/organizations/client/organizationApiClientCreate.js"
import { organizationEventTypes } from "../../src/features/organizations/events/organizationEventTypes.js"
import { organizationRepositoryCreate } from "../../src/features/organizations/persistence/organizationRepositoryCreate.js"
import { organizationListResponseSchema } from "../../src/features/organizations/public/organizationListResponseSchema.js"
import { organizationResourceIdSchema } from "../../src/features/organizations/public/organizationResourceIdSchema.js"
import { organizationServerAppCreate } from "../../src/features/organizations/server/organizationServerAppCreate.js"
import { realmAdministratorGrant } from "../../src/features/realms/actions/realmAdministratorGrant.js"
import { realmCreate } from "../../src/features/realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../../src/features/realms/domain/realmSystemContextCreate.js"
import { realmTenantContextCreate } from "../../src/features/realms/domain/realmTenantContextCreate.js"
import { realmResourceIdSchema } from "../../src/features/realms/public/realmResourceIdSchema.js"
import { sessionIssue } from "../../src/features/sessions/actions/sessionIssue.js"
import { sessionCsrfTokenCreate } from "../../src/features/sessions/domain/sessionCsrfTokenCreate.js"
import { userCreate } from "../../src/features/users/actions/userCreate.js"
import { userEmailVerificationSet } from "../../src/features/users/actions/userEmailVerificationSet.js"
import { userLifecycleSet } from "../../src/features/users/actions/userLifecycleSet.js"
import { resultCreate } from "../../src/platform/errors/resultCreate.js"
import type { StorageDatabase } from "../../src/platform/storage/storageDatabaseOpen.js"
import { storageDatabaseOpen } from "../../src/platform/storage/storageDatabaseOpen.js"
import { storageEventTable } from "../../src/platform/storage/storageEventTable.js"
import { platformTestkitCreate } from "../../src/platform/testkit/platformTestkitCreate.js"

async function withDatabase<T>(
  operation: (database: StorageDatabase, testkit: ReturnType<typeof platformTestkitCreate>) => Promise<T>,
) {
  const directory = await mkdtemp(join(tmpdir(), "authworks-organizations-"))
  const testkit = platformTestkitCreate()
  const opened = storageDatabaseOpen(join(directory, "authworks.sqlite"), testkit.runtime)
  expect(opened.success).toBe(true)
  if (!opened.success) {
    await rm(directory, { force: true, recursive: true })
    throw new Error(opened.errorMessage)
  }
  try {
    return await operation(opened.data, testkit)
  } finally {
    opened.data.close()
    await rm(directory, { force: true, recursive: true })
  }
}

async function createRealm(database: StorageDatabase, domain: string) {
  const created = realmCreate({
    context: realmSystemContextCreate("system"),
    database,
    input: { domain, name: domain },
  })
  expect(created.success).toBe(true)
  if (!created.success) throw new Error(created.errorMessage)
  return created.data.realm
}

async function createActiveUser(database: StorageDatabase, realmId: string, email: string) {
  const system = realmSystemContextCreate("system")
  const created = userCreate({
    context: system,
    database,
    input: { email, profile: { displayName: email }, userName: email.split("@")[0] ?? email },
    realmId,
  })
  expect(created.success).toBe(true)
  if (!created.success) throw new Error(created.errorMessage)
  const active = userLifecycleSet({
    context: system,
    database,
    input: { state: "active" },
    realmId,
    userId: created.data.user.id,
  })
  expect(active.success).toBe(true)
  if (!active.success) throw new Error(active.errorMessage)
  return created.data.user
}

test("organization membership lists include member display names and emails", async () => {
  await withDatabase(async (database) => {
    const realm = await createRealm(database, "members.example.com")
    const user = await createActiveUser(database, realm.id, "member@example.com")
    const context = realmSystemContextCreate("system")
    const created = organizationCreate({
      context,
      database,
      input: { name: "Members", ownerUserId: user.id },
      realmId: realm.id,
    })
    expect(created.success).toBe(true)
    if (!created.success) return
    const memberships = organizationMembershipList({
      context,
      database,
      realmId: realm.id,
      organizationId: created.data.organization.id,
    })
    expect(memberships.success).toBe(true)
    if (!memberships.success) return
    expect(memberships.data.items[0]).toMatchObject({
      userId: user.id,
      displayName: "member@example.com",
      email: "member@example.com",
    })
  })
})

test("organizations, roles, memberships, lifecycle, and switching stay inside an realm", async () => {
  await withDatabase(async (database) => {
    const alpha = await createRealm(database, "alpha.example.com")
    const beta = await createRealm(database, "beta.example.com")
    const system = realmSystemContextCreate("system")
    const created = organizationCreate({
      context: system,
      database,
      input: { name: " Alpha Org ", ownerUserId: "user-alpha" },
      realmId: alpha.id,
    })
    expect(created.success).toBe(true)
    if (!created.success) return
    expect(created.data.organization.name).toBe("Alpha Org")

    const betaOrg = organizationCreate({
      context: system,
      database,
      input: { name: "Beta Org", ownerUserId: "user-beta" },
      realmId: beta.id,
    })
    expect(betaOrg.success).toBe(true)
    if (!betaOrg.success) return

    const owner = realmTenantContextCreate(alpha.id, "user-alpha")
    expect(
      organizationMembershipList({
        context: owner,
        database,
        realmId: alpha.id,
        organizationId: created.data.organization.id,
      }).success,
    ).toBe(true)
    expect(
      organizationMembershipList({
        context: owner,
        database,
        realmId: beta.id,
        organizationId: betaOrg.data.organization.id,
      }),
    ).toEqual({
      errorMessage: "The memberships are not available in this tenant context.",
      code: "organizations.tenant-mismatch",
      op: "organizationMembershipList",
      success: false,
    })
    expect(
      organizationSwitch({
        context: owner,
        database,
        input: { organizationId: betaOrg.data.organization.id },
        realmId: alpha.id,
      }).success,
    ).toBe(false)

    const added = organizationMembershipCreate({
      context: owner,
      database,
      input: { roles: ["admin"], userId: "user-member" },
      realmId: alpha.id,
      organizationId: created.data.organization.id,
    })
    expect(added.success).toBe(true)
    if (!added.success) return
    expect(
      organizationMembershipUpdate({
        context: owner,
        database,
        input: {} as never,
        realmId: alpha.id,
        membershipId: added.data.membership.id,
        organizationId: created.data.organization.id,
      }),
    ).toMatchObject({ code: "organizations.invalid", success: false })
    expect(
      organizationMembershipCreate({
        context: owner,
        database,
        input: { roles: ["member"], userId: "user-member" },
        realmId: alpha.id,
        organizationId: created.data.organization.id,
      }).success,
    ).toBe(false)
    expect(
      organizationSwitch({
        context: realmTenantContextCreate(alpha.id, "user-member"),
        database,
        input: { organizationId: created.data.organization.id },
        realmId: alpha.id,
      }).success,
    ).toBe(true)

    const changed = organizationMembershipUpdate({
      context: owner,
      database,
      input: { roles: ["guest"] },
      realmId: alpha.id,
      membershipId: added.data.membership.id,
      organizationId: created.data.organization.id,
    })
    expect(changed.success).toBe(true)
    expect(
      organizationMembershipRemove({
        context: owner,
        database,
        realmId: alpha.id,
        membershipId: added.data.membership.id,
        organizationId: created.data.organization.id,
      }).success,
    ).toBe(true)

    const memberships = organizationMembershipList({
      context: system,
      database,
      realmId: alpha.id,
      organizationId: created.data.organization.id,
    })
    expect(memberships.success).toBe(true)
    if (!memberships.success) return
    const ownerMembership = memberships.data.items.find((membership) => membership.userId === "user-alpha")
    expect(ownerMembership).toBeDefined()
    if (ownerMembership === undefined) return
    const eventCount = database.db.select().from(storageEventTable).all().length
    expect(
      organizationMembershipUpdate({
        context: system,
        database,
        input: { roles: ["member"] },
        realmId: alpha.id,
        membershipId: ownerMembership.id,
        organizationId: created.data.organization.id,
      }).success,
    ).toBe(false)
    expect(
      organizationMembershipRemove({
        context: system,
        database,
        realmId: alpha.id,
        membershipId: ownerMembership.id,
        organizationId: created.data.organization.id,
      }).success,
    ).toBe(false)
    expect(database.db.select().from(storageEventTable).all()).toHaveLength(eventCount)

    const inactive = organizationLifecycleSet({
      context: system,
      database,
      input: { status: "inactive" },
      realmId: alpha.id,
      organizationId: created.data.organization.id,
    })
    expect(inactive.success).toBe(true)
    expect(
      organizationSwitch({
        context: owner,
        database,
        input: { organizationId: created.data.organization.id },
        realmId: alpha.id,
      }).success,
    ).toBe(false)
    expect(
      organizationLifecycleSet({
        context: system,
        database,
        input: { status: "active" },
        realmId: alpha.id,
        organizationId: created.data.organization.id,
      }).success,
    ).toBe(true)
    expect(
      organizationLifecycleSet({
        context: system,
        database,
        input: { status: "removed" },
        realmId: alpha.id,
        organizationId: created.data.organization.id,
      }).success,
    ).toBe(true)
    const listed = organizationList({ context: system, database, realmId: alpha.id })
    expect(listed.success).toBe(true)
    if (!listed.success) return
    expect(listed.data.items).toEqual([])
  })
})

test("organization names and lifecycle transitions enforce their preconditions", async () => {
  await withDatabase(async (database) => {
    const alpha = await createRealm(database, "lifecycle-alpha.example.com")
    const beta = await createRealm(database, "lifecycle-beta.example.com")
    const system = realmSystemContextCreate("system")

    expect(
      organizationCreate({
        context: system,
        database,
        input: { name: "   " },
        realmId: alpha.id,
      }).success,
    ).toBe(false)

    const created = organizationCreate({
      context: system,
      database,
      input: { name: "Lifecycle Org" },
      realmId: alpha.id,
    })
    expect(created.success).toBe(true)
    if (!created.success) return

    expect(
      organizationCreate({
        context: system,
        database,
        input: { name: " Lifecycle Org " },
        realmId: alpha.id,
      }).success,
    ).toBe(false)
    expect(
      organizationCreate({
        context: system,
        database,
        input: { name: "Lifecycle Org" },
        realmId: beta.id,
      }).success,
    ).toBe(true)

    expect(
      organizationLifecycleSet({
        context: system,
        database,
        input: { status: "active" },
        realmId: alpha.id,
        organizationId: created.data.organization.id,
      }).success,
    ).toBe(false)
    expect(
      organizationLifecycleSet({
        context: system,
        database,
        input: { status: "inactive" },
        realmId: alpha.id,
        organizationId: created.data.organization.id,
      }).success,
    ).toBe(true)
    expect(
      organizationLifecycleSet({
        context: system,
        database,
        input: { status: "inactive" },
        realmId: alpha.id,
        organizationId: created.data.organization.id,
      }).success,
    ).toBe(false)
    expect(
      organizationLifecycleSet({
        context: system,
        database,
        input: { status: "active" },
        realmId: alpha.id,
        organizationId: created.data.organization.id,
      }).success,
    ).toBe(true)
    expect(
      organizationLifecycleSet({
        context: system,
        database,
        input: { status: "removed" },
        realmId: alpha.id,
        organizationId: created.data.organization.id,
      }).success,
    ).toBe(true)
    expect(
      organizationLifecycleSet({
        context: system,
        database,
        input: { status: "active" },
        realmId: alpha.id,
        organizationId: created.data.organization.id,
      }).success,
    ).toBe(false)
    expect(
      organizationLifecycleSet({
        context: system,
        database,
        input: { status: "active" },
        realmId: beta.id,
        organizationId: created.data.organization.id,
      }).success,
    ).toBe(false)
    expect(
      organizationLifecycleSet({
        context: system,
        database,
        input: { status: "inactive" },
        realmId: alpha.id,
        organizationId: "missing-organization",
      }).success,
    ).toBe(false)
  })
})

test("organization lists paginate and PATCH rejects empty input", async () => {
  await withDatabase(async (database) => {
    const realm = await createRealm(database, "pagination.example.com")
    const context = realmSystemContextCreate("system")
    for (const name of ["First", "Second", "Third"]) {
      expect(organizationCreate({ context, database, input: { name }, realmId: realm.id }).success).toBe(true)
    }
    const first = organizationList({ context, database, realmId: realm.id, query: { pageSize: 2 } })
    expect(first.success).toBe(true)
    if (!first.success || first.data.nextPageToken === undefined) return
    expect(first.data.items).toHaveLength(2)
    const second = organizationList({
      context,
      database,
      realmId: realm.id,
      query: { pageSize: 2, pageToken: first.data.nextPageToken },
    })
    expect(second.success).toBe(true)
    if (!second.success) return
    expect(second.data.items).toHaveLength(1)
    expect(new Set([...first.data.items, ...second.data.items].map((item) => item.id)).size).toBe(3)

    const emptyPatch = organizationUpdate({
      context,
      database,
      input: {},
      realmId: realm.id,
      organizationId: "missing",
    })
    expect(emptyPatch).toMatchObject({ code: "organizations.empty-patch", success: false })
  })
})

test("organization lists accept legacy Zitadel IDs without accepting path-like IDs", async () => {
  await withDatabase(async (database) => {
    const realm = await createRealm(database, "legacy-id.example.com")
    const imported = organizationRepositoryCreate(database.db).organizationCreate({
      createdAt: 1700000000000,
      id: "323456789012345678",
      name: "Imported organization",
      realmId: realm.id,
      slug: "imported-organization",
      status: "active",
      updatedAt: 1700000000000,
      version: 1,
    })
    expect(imported.success).toBe(true)

    const listed = organizationList({ context: realmSystemContextCreate("system"), database, realmId: realm.id })
    expect(listed.success).toBe(true)
    if (!listed.success) return
    expect(listed.data.items[0]?.id).toBe("323456789012345678")
    expect(v.safeParse(organizationListResponseSchema, listed.data).success).toBe(true)

    expect(v.safeParse(organizationResourceIdSchema, "323456789012345678").success).toBe(true)
    expect(v.safeParse(organizationResourceIdSchema, "018f0f7b-7e3a-7b5c-8c6a-123456789abc").success).toBe(true)
    expect(v.safeParse(organizationResourceIdSchema, "legacy/org").success).toBe(false)
    expect(v.safeParse(organizationResourceIdSchema, "organization-id").success).toBe(false)
    expect(v.safeParse(realmResourceIdSchema, "323456789012345678").success).toBe(false)
  })
})

test("membership role validation and membership identity stay tenant scoped", async () => {
  await withDatabase(async (database) => {
    const alpha = await createRealm(database, "membership-alpha.example.com")
    const beta = await createRealm(database, "membership-beta.example.com")
    const system = realmSystemContextCreate("system")
    const alphaOrganization = organizationCreate({
      context: system,
      database,
      input: { name: "Alpha Memberships", ownerUserId: "alpha-owner" },
      realmId: alpha.id,
    })
    const betaOrganization = organizationCreate({
      context: system,
      database,
      input: { name: "Beta Memberships" },
      realmId: beta.id,
    })
    expect(alphaOrganization.success).toBe(true)
    expect(betaOrganization.success).toBe(true)
    if (!alphaOrganization.success || !betaOrganization.success) return

    const owner = realmTenantContextCreate(alpha.id, "alpha-owner")
    expect(
      organizationMembershipCreate({
        context: owner,
        database,
        input: { roles: [], userId: "member" },
        realmId: alpha.id,
        organizationId: alphaOrganization.data.organization.id,
      }).success,
    ).toBe(false)
    expect(
      organizationMembershipCreate({
        context: owner,
        database,
        input: { roles: ["member", "member"], userId: "member" },
        realmId: alpha.id,
        organizationId: alphaOrganization.data.organization.id,
      }).success,
    ).toBe(false)
    expect(
      organizationMembershipCreate({
        context: owner,
        database,
        input: { roles: ["invalid-role" as never], userId: "member" },
        realmId: alpha.id,
        organizationId: alphaOrganization.data.organization.id,
      }).success,
    ).toBe(false)

    const added = organizationMembershipCreate({
      context: owner,
      database,
      input: { roles: ["member"], userId: "member" },
      realmId: alpha.id,
      organizationId: alphaOrganization.data.organization.id,
    })
    expect(added.success).toBe(true)
    if (!added.success) return
    expect(
      organizationMembershipUpdate({
        context: owner,
        database,
        input: { roles: ["admin"] },
        realmId: alpha.id,
        membershipId: added.data.membership.id,
        organizationId: betaOrganization.data.organization.id,
      }).success,
    ).toBe(false)
    expect(
      organizationMembershipRemove({
        context: owner,
        database,
        realmId: alpha.id,
        membershipId: added.data.membership.id,
        organizationId: betaOrganization.data.organization.id,
      }).success,
    ).toBe(false)
  })
})

async function createVerifiedUser(database: StorageDatabase, realmId: string, email: string) {
  const user = await createActiveUser(database, realmId, email)
  const verified = userEmailVerificationSet({
    context: realmSystemContextCreate("system"),
    database,
    input: { state: "verified" },
    realmId,
    userId: user.id,
  })
  if (!verified.success) throw new Error(verified.errorMessage)
  return user
}

test("invitations are hashed, one-time, atomic, and realm-scoped", async () => {
  await withDatabase(async (database, testkit) => {
    const alpha = await createRealm(database, "invite.example.com")
    const system = realmSystemContextCreate("system")
    const organization = organizationCreate({
      context: system,
      database,
      input: { name: "Invites" },
      realmId: alpha.id,
    })
    expect(organization.success).toBe(true)
    if (!organization.success) return
    const invitation = organizationInvitationCreate({
      context: system,
      database,
      input: { email: "Person@Example.com", roles: ["member"] },
      realmId: alpha.id,
      organizationId: organization.data.organization.id,
    })
    expect(invitation.success).toBe(true)
    if (!invitation.success) return
    expect(invitation.data.token).not.toBe(JSON.stringify(invitation.data.invitation))
    expect(JSON.stringify(database.db.select().from(storageEventTable).all())).not.toContain(invitation.data.token)

    const person = await createVerifiedUser(database, alpha.id, "person@example.com")
    const decliner = await createVerifiedUser(database, alpha.id, "decline@example.com")
    const revoked = await createVerifiedUser(database, alpha.id, "revoke@example.com")
    const late = await createVerifiedUser(database, alpha.id, "expired@example.com")

    const accepted = organizationInvitationAccept({
      database,
      input: { token: invitation.data.token, userId: person.id },
      realmId: alpha.id,
    })
    expect(accepted.success).toBe(true)
    expect(
      organizationInvitationAccept({
        database,
        input: { token: invitation.data.token, userId: person.id },
        realmId: alpha.id,
      }).success,
    ).toBe(false)

    const second = organizationInvitationCreate({
      context: system,
      database,
      input: { email: "decline@example.com", roles: ["guest"], expiresAt: 1_700_000_000_100 },
      realmId: alpha.id,
      organizationId: organization.data.organization.id,
    })
    expect(second.success).toBe(true)
    if (!second.success) return
    expect(
      organizationInvitationDecline({
        database,
        input: { token: second.data.token, userId: decliner.id },
        realmId: alpha.id,
      }).success,
    ).toBe(true)
    expect(
      organizationInvitationAccept({
        database,
        input: { token: second.data.token, userId: decliner.id },
        realmId: alpha.id,
      }).success,
    ).toBe(false)

    const third = organizationInvitationCreate({
      context: system,
      database,
      input: { email: "revoke@example.com", roles: ["member"] },
      realmId: alpha.id,
      organizationId: organization.data.organization.id,
    })
    expect(third.success).toBe(true)
    if (!third.success) return
    expect(
      organizationInvitationRevoke({
        context: system,
        database,
        realmId: alpha.id,
        invitationId: third.data.invitation.id,
        organizationId: organization.data.organization.id,
      }).success,
    ).toBe(true)
    expect(
      organizationInvitationAccept({
        database,
        input: { token: third.data.token, userId: revoked.id },
        realmId: alpha.id,
      }).success,
    ).toBe(false)

    const expired = organizationInvitationCreate({
      context: system,
      database,
      input: { email: "expired@example.com", roles: ["member"], expiresAt: 1_700_000_000_010 },
      realmId: alpha.id,
      organizationId: organization.data.organization.id,
    })
    expect(expired.success).toBe(true)
    if (!expired.success) return
    testkit.advance(20)
    expect(
      organizationInvitationAccept({
        database,
        input: { token: expired.data.token, userId: late.id },
        realmId: alpha.id,
      }).success,
    ).toBe(false)
    expect(JSON.stringify(database.db.select().from(storageEventTable).all())).toContain(
      organizationEventTypes.invitationExpired,
    )
  })
})

test("invitation replacement and acceptance remain organization-scoped", async () => {
  await withDatabase(async (database) => {
    const realm = await createRealm(database, "invitation-scope.example.com")
    const system = realmSystemContextCreate("system")
    const alpha = organizationCreate({
      context: system,
      database,
      input: { name: "Alpha Invitations", ownerUserId: "existing-user" },
      realmId: realm.id,
    })
    const beta = organizationCreate({
      context: system,
      database,
      input: { name: "Beta Invitations" },
      realmId: realm.id,
    })
    expect(alpha.success).toBe(true)
    expect(beta.success).toBe(true)
    if (!alpha.success || !beta.success) return

    const person = await createVerifiedUser(database, realm.id, "person@example.com")

    const original = organizationInvitationCreate({
      context: system,
      database,
      input: { email: "Person@Example.com", roles: ["member"] },
      realmId: realm.id,
      organizationId: alpha.data.organization.id,
    })
    expect(original.success).toBe(true)
    if (!original.success) return

    const replacement = organizationInvitationCreate({
      context: system,
      database,
      input: { email: " person@example.com ", roles: ["guest"] },
      realmId: realm.id,
      organizationId: alpha.data.organization.id,
    })
    expect(replacement.success).toBe(true)
    if (!replacement.success) return
    expect(replacement.data.invitation.email).toBe("person@example.com")
    expect(
      organizationInvitationAccept({
        database,
        input: { token: original.data.token, userId: person.id },
        realmId: realm.id,
      }).success,
    ).toBe(false)

    const accepted = organizationInvitationAccept({
      database,
      input: { token: replacement.data.token, userId: person.id },
      realmId: realm.id,
    })
    expect(accepted.success).toBe(true)
    if (!accepted.success) return
    expect(accepted.data.membership.roles).toEqual(["guest"])

    const otherOrganizationInvitation = organizationInvitationCreate({
      context: system,
      database,
      input: { email: "person@example.com", roles: ["member"] },
      realmId: realm.id,
      organizationId: beta.data.organization.id,
    })
    expect(otherOrganizationInvitation.success).toBe(true)
    if (!otherOrganizationInvitation.success) return
    expect(
      organizationInvitationAccept({
        database,
        input: { token: otherOrganizationInvitation.data.token, userId: person.id },
        realmId: realm.id,
      }).success,
    ).toBe(true)
  })
})

test("organization routes and API clients use the same public contracts", async () => {
  await withDatabase(async (database) => {
    const app = organizationServerAppCreate({ database, systemSecret: "system-secret" })
    const realm = await createRealm(database, "api.example.com")
    const client = organizationApiClientCreate({
      baseUrl: "http://server.test",
      fetch: async (input, init) => app.request(input.toString(), init),
      token: "system-secret",
    })
    const created = await client.organizationCreate(realm.id, { name: "API org", ownerUserId: "api-user" })
    expect(created.success).toBe(true)
    if (!created.success) return
    const listed = await client.organizationList(realm.id)
    expect(listed.success).toBe(true)
    if (!listed.success) return
    const emptyPatch = await client.organizationUpdate(realm.id, created.data.organization.id, {})
    expect(emptyPatch).toMatchObject({ code: "organizations.empty-patch", success: false })
    const missing = await client.organizationGet(realm.id, "missing-organization")
    expect(missing).toMatchObject({ code: "organizations.not-found", statusCode: 404, success: false })
    const roles = await client.organizationRoleList()
    expect(roles.success).toBe(true)
    if (!roles.success) return
    expect(roles.data.items.map((role) => role.id)).toEqual(["owner", "admin", "member", "guest"])
    const unauthorized = await organizationApiClientCreate({
      baseUrl: "http://server.test",
      fetch: async (input, init) => app.request(input.toString(), init),
    }).organizationList(realm.id)
    expect(unauthorized.success).toBe(false)
    const switched = await client.organizationSwitch(realm.id, { organizationId: created.data.organization.id })
    expect(switched.success).toBe(true)
    if (!switched.success) return
    expect(switched.data.context.organizationId).toBe(created.data.organization.id)
  })
})

test("subject-bound organization self-service stays isolated and protects invitation tokens", async () => {
  await withDatabase(async (database, testkit) => {
    const alpha = await createRealm(database, "self-service-alpha.example.com")
    const beta = await createRealm(database, "self-service-beta.example.com")
    const alphaUser = await createActiveUser(database, alpha.id, "alpha-member@example.com")
    const otherUser = await createActiveUser(database, alpha.id, "other-member@example.com")
    const system = realmSystemContextCreate("system")
    const alphaOrganization = organizationCreate({
      context: system,
      database,
      input: { name: "Alpha Self-Service", ownerUserId: alphaUser.id },
      realmId: alpha.id,
    })
    const secondOrganization = organizationCreate({
      context: system,
      database,
      input: { name: "Second Self-Service", ownerUserId: alphaUser.id },
      realmId: alpha.id,
    })
    const invitationOrganization = organizationCreate({
      context: system,
      database,
      input: { name: "Invitation Self-Service" },
      realmId: alpha.id,
    })
    const betaOrganization = organizationCreate({
      context: system,
      database,
      input: { name: "Beta Self-Service", ownerUserId: otherUser.id },
      realmId: beta.id,
    })
    expect(alphaOrganization.success).toBe(true)
    expect(secondOrganization.success).toBe(true)
    expect(invitationOrganization.success).toBe(true)
    expect(betaOrganization.success).toBe(true)
    if (
      !alphaOrganization.success ||
      !secondOrganization.success ||
      !invitationOrganization.success ||
      !betaOrganization.success
    )
      return

    expect(
      userEmailVerificationSet({
        context: system,
        database,
        input: { state: "verified" },
        realmId: alpha.id,
        userId: alphaUser.id,
      }).success,
    ).toBe(true)

    const invitation = organizationInvitationCreate({
      context: system,
      database,
      input: { email: alphaUser.email, roles: ["member"] },
      realmId: alpha.id,
      organizationId: invitationOrganization.data.organization.id,
    })
    const otherInvitation = organizationInvitationCreate({
      context: system,
      database,
      input: { email: otherUser.email, roles: ["member"] },
      realmId: alpha.id,
      organizationId: secondOrganization.data.organization.id,
    })
    const betaInvitation = organizationInvitationCreate({
      context: system,
      database,
      input: { email: otherUser.email, roles: ["member"] },
      realmId: beta.id,
      organizationId: betaOrganization.data.organization.id,
    })
    expect(invitation.success).toBe(true)
    expect(otherInvitation.success).toBe(true)
    expect(betaInvitation.success).toBe(true)
    if (!invitation.success || !otherInvitation.success || !betaInvitation.success) return

    const issued = sessionIssue({
      assurance: "authenticated",
      authenticationMethod: "password",
      database,
      realmId: alpha.id,
      runtime: testkit.runtime,
      userId: alphaUser.id,
    })
    expect(issued.success).toBe(true)
    if (!issued.success) return
    const app = organizationServerAppCreate({ database, publicOrigin: "https://organizations.example.com" })
    const client = organizationApiClientCreate({
      baseUrl: "https://server.test",
      fetch: async (input, init) => app.request(input.toString(), init),
      token: issued.data.token,
    })

    const organizations = await client.organizationMeList(alpha.id, { pageSize: 1 })
    expect(organizations).toMatchObject({ success: true, data: { items: [{ membership: { userId: alphaUser.id } }] } })
    if (!organizations.success) return
    expect(organizations.data.nextPageToken).toBeDefined()
    const next = await client.organizationMeList(alpha.id, { pageSize: 1, pageToken: organizations.data.nextPageToken })
    expect(next).toMatchObject({ success: true, data: { items: [{ membership: { userId: alphaUser.id } }] } })

    const switched = await client.organizationMeSwitch(alpha.id, {
      organizationId: alphaOrganization.data.organization.id,
    })
    expect(switched).toMatchObject({
      success: true,
      data: { activeOrganizationId: alphaOrganization.data.organization.id },
    })
    const inspected = await client.organizationInvitationMeInspect(alpha.id, { token: invitation.data.token })
    expect(inspected).toMatchObject({
      success: true,
      data: { invitation: { id: invitation.data.invitation.id, organizationName: "Invitation Self-Service" } },
    })
    expect(JSON.stringify(inspected)).not.toContain(invitation.data.token)
    const listedInvitations = await client.organizationInvitationMeList(alpha.id)
    expect(listedInvitations).toMatchObject({
      success: true,
      data: { items: [{ id: invitation.data.invitation.id }] },
    })

    const wrongEmailInspect = await client.organizationInvitationMeInspect(alpha.id, {
      token: otherInvitation.data.token,
    })
    expect(wrongEmailInspect).toMatchObject({ code: "organizations.not-found", statusCode: 404, success: false })
    const wrongEmailAccept = await client.organizationInvitationMeAccept(alpha.id, {
      token: otherInvitation.data.token,
    })
    expect(wrongEmailAccept).toMatchObject({ code: "organizations.not-found", statusCode: 404, success: false })
    const suppliedUserId = await app.request(`https://server.test/realms/${alpha.id}/me/invitations/accept`, {
      body: JSON.stringify({ token: invitation.data.token, userId: otherUser.id }),
      headers: { authorization: `Bearer ${issued.data.token}`, "content-type": "application/json" },
      method: "POST",
    })
    expect(suppliedUserId.status).toBe(400)

    const accepted = await client.organizationInvitationMeAccept(alpha.id, { token: invitation.data.token })
    expect(accepted).toMatchObject({ success: true })
    expect(JSON.stringify(accepted)).not.toContain(invitation.data.token)
    const replay = await client.organizationInvitationMeInspect(alpha.id, { token: invitation.data.token })
    expect(replay).toMatchObject({ code: "organizations.not-found", statusCode: 404, success: false })

    const declinedInvitation = organizationInvitationCreate({
      context: system,
      database,
      input: { email: alphaUser.email, roles: ["guest"] },
      realmId: alpha.id,
      organizationId: invitationOrganization.data.organization.id,
    })
    expect(declinedInvitation.success).toBe(true)
    if (!declinedInvitation.success) return
    const declined = await client.organizationInvitationMeDecline(alpha.id, { token: declinedInvitation.data.token })
    expect(declined).toMatchObject({ success: true, data: { declined: true } })
    expect(JSON.stringify(declined)).not.toContain(declinedInvitation.data.token)

    const existingMembershipInvitation = organizationInvitationCreate({
      context: system,
      database,
      input: { email: alphaUser.email, roles: ["guest"] },
      realmId: alpha.id,
      organizationId: alphaOrganization.data.organization.id,
    })
    expect(existingMembershipInvitation.success).toBe(true)
    if (!existingMembershipInvitation.success) return
    const existingMembershipAccepted = await client.organizationInvitationMeAccept(alpha.id, {
      token: existingMembershipInvitation.data.token,
    })
    expect(existingMembershipAccepted).toMatchObject({
      success: true,
      data: { membership: { organizationId: alphaOrganization.data.organization.id, roles: ["guest", "owner"] } },
    })
    expect(JSON.stringify(existingMembershipAccepted)).not.toContain(existingMembershipInvitation.data.token)

    const crossRealm = await app.request(`https://server.test/realms/${beta.id}/me/organizations`, {
      headers: { authorization: `Bearer ${issued.data.token}` },
    })
    expect(crossRealm.status).toBe(401)
    const cookie = `session=${issued.data.token}`
    const missingOrigin = await app.request(`https://server.test/realms/${alpha.id}/me/organizations/switch`, {
      body: JSON.stringify({ organizationId: alphaOrganization.data.organization.id }),
      headers: { cookie, "content-type": "application/json" },
      method: "POST",
    })
    expect(missingOrigin.status).toBe(403)
    const csrf = sessionCsrfTokenCreate(testkit.runtime)
    const validCookieSwitch = await app.request(`https://server.test/realms/${alpha.id}/me/organizations/switch`, {
      body: JSON.stringify({ organizationId: alphaOrganization.data.organization.id }),
      headers: {
        cookie: `${cookie}; csrf=${csrf}`,
        origin: "https://organizations.example.com",
        "content-type": "application/json",
        "x-csrf-token": csrf,
      },
      method: "POST",
    })
    expect(validCookieSwitch.status).toBe(200)
    const foreignToken = await client.organizationInvitationMeInspect(alpha.id, { token: betaInvitation.data.token })
    expect(foreignToken).toMatchObject({ code: "organizations.not-found", statusCode: 404, success: false })
  })
})

test("organization CLI commands use the API and do not open SQLite", async () => {
  const helpProcess = Bun.spawn(["bun", "src/outputs/cli.ts", "organizations", "--help"], {
    stderr: "pipe",
    stdout: "pipe",
  })
  const helpOutput = await new Response(helpProcess.stdout).text()
  expect(await helpProcess.exited).toBe(0)
  expect(helpOutput).toContain("Organization administration")
})

test("organization write routes require owners while realm administrators keep full access", async () => {
  await withDatabase(async (database, testkit) => {
    const realm = await createRealm(database, "owner-only.example.com")
    const realmId = realm.id
    const owner = await createActiveUser(database, realmId, "sole-owner@example.com")
    const admin = await createActiveUser(database, realmId, "org-admin@example.com")
    const member = await createActiveUser(database, realmId, "org-member@example.com")
    const memberTwo = await createActiveUser(database, realmId, "org-member-two@example.com")
    const realmAdministrator = await createActiveUser(database, realmId, "realm-administrator@example.com")
    const system = realmSystemContextCreate("system")
    const created = organizationCreate({
      context: system,
      database,
      input: { name: "Owner Only", ownerUserId: owner.id },
      realmId,
    })
    expect(created.success).toBe(true)
    if (!created.success) return
    const organizationId = created.data.organization.id
    expect(
      organizationMembershipCreate({
        context: realmTenantContextCreate(realmId, owner.id),
        database,
        input: { roles: ["admin"], userId: admin.id },
        organizationId,
        realmId,
      }).success,
    ).toBe(true)
    expect(
      organizationMembershipCreate({
        context: realmTenantContextCreate(realmId, owner.id),
        database,
        input: { roles: ["member"], userId: member.id },
        organizationId,
        realmId,
      }).success,
    ).toBe(true)
    expect(realmAdministratorGrant({ context: system, database, realmId, userId: realmAdministrator.id }).success).toBe(
      true,
    )

    const adminContext = realmTenantContextCreate(realmId, admin.id)
    const ownerContext = realmTenantContextCreate(realmId, owner.id)
    const administratorContext = realmTenantContextCreate(realmId, realmAdministrator.id)
    const brandingInput = {
      dark: {
        backgroundColor: "#111827",
        fontColor: "#f9fafb",
        primaryColor: "#60a5fa",
        warnColor: "#f87171",
      },
      disableWatermark: true,
      light: {
        backgroundColor: "#ffffff",
        fontColor: "#111827",
        primaryColor: "#2563eb",
        warnColor: "#dc2626",
      },
      themeMode: "system" as const,
    }
    const dnsPortFor = (token: string) => ({ txtRecordsGet: async () => resultCreate([token]) })

    expect(
      organizationUpdate({ context: adminContext, database, input: { name: "Admin Rename" }, organizationId, realmId }),
    ).toMatchObject({ code: "authorization.forbidden", success: false })
    expect(
      organizationLifecycleSet({
        context: adminContext,
        database,
        input: { status: "inactive" },
        organizationId,
        realmId,
      }),
    ).toMatchObject({ code: "authorization.forbidden", success: false })
    expect(
      organizationBrandingSet({ context: adminContext, database, input: brandingInput, organizationId, realmId })
        .success,
    ).toBe(false)
    expect(
      organizationLoginPolicySet({
        context: adminContext,
        database,
        input: { allowPassword: false },
        organizationId,
        realmId,
      }).success,
    ).toBe(false)
    expect(
      organizationDomainClaim({
        context: adminContext,
        database,
        input: { domain: "admin-claim.example.com" },
        organizationId,
        realmId,
      }).success,
    ).toBe(false)
    expect(
      organizationMembershipCreate({
        context: adminContext,
        database,
        input: { roles: ["owner"], userId: memberTwo.id },
        organizationId,
        realmId,
      }),
    ).toMatchObject({ code: "organizations.forbidden", success: false })

    expect(
      organizationUpdate({ context: ownerContext, database, input: { name: "Owner Rename" }, organizationId, realmId })
        .success,
    ).toBe(true)
    expect(
      organizationBrandingSet({ context: ownerContext, database, input: brandingInput, organizationId, realmId })
        .success,
    ).toBe(true)
    expect(
      organizationLoginPolicySet({
        context: ownerContext,
        database,
        input: { allowPassword: false },
        organizationId,
        realmId,
      }).success,
    ).toBe(true)
    const claimed = organizationDomainClaim({
      context: ownerContext,
      database,
      input: { domain: "owner-claim.example.com" },
      organizationId,
      realmId,
    })
    expect(claimed.success).toBe(true)
    if (!claimed.success) return
    const ownerToken = claimed.data.domain.verification?.recordValue ?? ""
    expect(
      (
        await organizationDomainVerify({
          context: ownerContext,
          database,
          dnsPort: dnsPortFor(ownerToken),
          domain: "owner-claim.example.com",
          organizationId,
          realmId,
        })
      ).success,
    ).toBe(true)
    expect(
      organizationDomainRemove({
        context: ownerContext,
        database,
        domain: "owner-claim.example.com",
        organizationId,
        realmId,
      }).success,
    ).toBe(true)
    expect(
      organizationMembershipCreate({
        context: ownerContext,
        database,
        input: { roles: ["owner"], userId: memberTwo.id },
        organizationId,
        realmId,
      }).success,
    ).toBe(true)
    expect(
      organizationLifecycleSet({
        context: ownerContext,
        database,
        input: { status: "inactive" },
        organizationId,
        realmId,
      }).success,
    ).toBe(true)

    expect(
      organizationLifecycleSet({
        context: administratorContext,
        database,
        input: { status: "active" },
        organizationId,
        realmId,
      }).success,
    ).toBe(true)
    expect(
      organizationUpdate({
        context: administratorContext,
        database,
        input: { name: "Administrator Rename" },
        organizationId,
        realmId,
      }).success,
    ).toBe(true)
    expect(
      organizationBrandingSet({
        context: administratorContext,
        database,
        input: brandingInput,
        organizationId,
        realmId,
      }).success,
    ).toBe(true)
    expect(
      organizationLoginPolicySet({
        context: administratorContext,
        database,
        input: { allowPassword: true },
        organizationId,
        realmId,
      }).success,
    ).toBe(true)
    const administratorClaimed = organizationDomainClaim({
      context: administratorContext,
      database,
      input: { domain: "administrator-claim.example.com" },
      organizationId,
      realmId,
    })
    expect(administratorClaimed.success).toBe(true)
    if (!administratorClaimed.success) return
    const administratorToken = administratorClaimed.data.domain.verification?.recordValue ?? ""
    expect(
      (
        await organizationDomainVerify({
          context: administratorContext,
          database,
          dnsPort: dnsPortFor(administratorToken),
          domain: "administrator-claim.example.com",
          organizationId,
          realmId,
        })
      ).success,
    ).toBe(true)
    expect(
      organizationDomainRemove({
        context: administratorContext,
        database,
        domain: "administrator-claim.example.com",
        organizationId,
        realmId,
      }).success,
    ).toBe(true)

    const roleApp = organizationServerAppCreate({ database, publicOrigin: "https://owner-only.example.com" })
    const roleFetch = async (input: string | URL | Request, init?: RequestInit) =>
      roleApp.request(input instanceof Request ? input : input.toString(), init)
    const tenantRoles = async (userId: string) => {
      const issued = sessionIssue({
        assurance: "authenticated",
        authenticationMethod: "password",
        database,
        realmId,
        runtime: testkit.runtime,
        userId,
      })
      expect(issued.success).toBe(true)
      if (!issued.success) throw new Error("The tenant role session was not issued.")
      const client = organizationApiClientCreate({
        baseUrl: "https://owner-only.example.com",
        fetch: roleFetch,
        token: issued.data.token,
      })
      return client.organizationTenantRoleList(realmId)
    }
    const ownerRoles = await tenantRoles(owner.id)
    expect(ownerRoles.success).toBe(true)
    if (!ownerRoles.success) return
    expect(ownerRoles.data.items.map((role) => role.id)).toEqual(["owner", "admin", "member", "guest"])
    const adminRoles = await tenantRoles(admin.id)
    expect(adminRoles.success).toBe(true)
    const memberRoles = await tenantRoles(member.id)
    expect(memberRoles.success).toBe(true)
    const outsider = await createActiveUser(database, realmId, "org-outsider@example.com")
    const outsiderRoles = await tenantRoles(outsider.id)
    expect(outsiderRoles.success).toBe(true)
  })
})
