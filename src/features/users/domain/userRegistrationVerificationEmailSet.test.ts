import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import { storageDatabaseOpen } from "../../../platform/storage/storageDatabaseOpen.js"
import { platformTestkitCreate } from "../../../platform/testkit/platformTestkitCreate.js"
import { passwordEmailVerify } from "../../passwords/actions/passwordEmailVerify.js"
import { passwordLogin } from "../../passwords/actions/passwordLogin.js"
import { passwordRegister } from "../../passwords/actions/passwordRegister.js"
import { realmCreate, realmSystemContextCreate, realmTenantContextCreate } from "../../realms/server/index.js"
import { sessionIssue } from "../../sessions/actions/sessionIssue.js"
import { userEmailRepositoryCreate } from "../persistence/userEmailRepositoryCreate.js"
import { userRepositoryCreate } from "../persistence/userRepositoryCreate.js"
import { userEmailAddressAddStart } from "../actions/userEmailAddressAddStart.js"
import { userEmailAddressAddVerify } from "../actions/userEmailAddressAddVerify.js"
import { userEmailAddressPrimarySet } from "../actions/userEmailAddressPrimarySet.js"
import { userEmailChangeStart } from "../actions/userEmailChangeStart.js"
import { userEmailChangeVerify } from "../actions/userEmailChangeVerify.js"
import { userLifecycleSet } from "../actions/userLifecycleSet.js"

const password = "Correct Horse 12"
const rateLimitSecret = "registration-verification-rate-secret"

/** Active user with a password, an unverified primary email and no registration verification. */
async function withUnverifiedUser<T>(operation: (seed: Seed) => T) {
  const directory = await mkdtemp(join(tmpdir(), "authworks-registration-verification-"))
  const testkit = platformTestkitCreate()
  const opened = storageDatabaseOpen(join(directory, "authworks.sqlite"), testkit.runtime)
  if (!opened.success) {
    await rm(directory, { force: true, recursive: true })
    throw new Error(opened.errorMessage)
  }
  try {
    return operation({ ...unverifiedUserSeed(opened.data), advance: testkit.advance })
  } finally {
    opened.data.close()
    await rm(directory, { force: true, recursive: true })
  }
}

function unverifiedUserSeed(database: StorageDatabase) {
  const system = realmSystemContextCreate("system")
  const realm = realmCreate({ context: system, database, input: { domain: "gate.example.com", name: "Gate" } })
  if (!realm.success) throw new Error(realm.errorMessage)
  const realmId = realm.data.realm.id
  const anonymous = realmTenantContextCreate(realmId, "anonymous")
  let verificationToken = ""
  const registered = passwordRegister({
    context: anonymous,
    database,
    input: { email: "ada@example.com", password, profile: { displayName: "Ada" }, userName: "ada" },
    onVerificationToken: ({ token }) => {
      verificationToken = token
    },
    realmId,
  })
  if (!registered.success) throw new Error(registered.errorMessage)
  const row = userRepositoryCreate(database.db).userGetByEmail(realmId, "ada@example.com")
  if (!row.success || row.data === null) throw new Error("The seeded user is missing.")
  const userId = row.data.id
  const activated = userLifecycleSet({ context: system, database, input: { state: "active" }, realmId, userId })
  if (!activated.success) throw new Error(activated.errorMessage)
  const issued = sessionIssue({
    assurance: "authenticated",
    authenticationMethod: "password",
    database,
    deviceMetadata: { description: "Test Browser" },
    realmId,
    userId,
  })
  if (!issued.success) throw new Error(issued.errorMessage)
  return {
    anonymous,
    context: realmTenantContextCreate(realmId, userId),
    database,
    realmId,
    session: issued.data.session,
    userId,
    verificationToken,
  }
}

type Seed = ReturnType<typeof unverifiedUserSeed> & { readonly advance: (milliseconds: number) => void }

function login(seed: Seed) {
  return passwordLogin({
    context: seed.anonymous,
    database: seed.database,
    input: { identifier: "ada", password },
    rateLimitSecret,
    realmId: seed.realmId,
  })
}

function userRow(seed: Seed) {
  const row = userRepositoryCreate(seed.database.db).userGet(seed.realmId, seed.userId)
  if (!row.success || row.data === null) throw new Error("The seeded user is missing.")
  return row.data
}

function emailAdd(seed: Seed, verify: boolean) {
  let token = ""
  const shared = {
    context: seed.context,
    database: seed.database,
    rateLimitSecret,
    realmId: seed.realmId,
    session: seed.session,
    userId: seed.userId,
  }
  const started = userEmailAddressAddStart({
    ...shared,
    input: { email: "ada-second@example.com" },
    onDelivery: (delivery) => {
      token = delivery.token
    },
  })
  if (!started.success) throw new Error(started.errorMessage)
  if (verify) {
    const verified = userEmailAddressAddVerify({
      ...shared,
      input: { challengeId: started.data.challengeId, token },
    })
    if (!verified.success) throw new Error(verified.errorMessage)
    seed.advance(1_000)
    return userEmailAddressPrimarySet({ ...shared, emailId: verified.data.email.id })
  }
  const unverified = userEmailRepositoryCreate(seed.database.db).userEmailGetByUserAddress(
    seed.realmId,
    seed.userId,
    "ada-second@example.com",
  )
  if (!unverified.success || unverified.data === null) throw new Error("The added email address is missing.")
  return userEmailAddressPrimarySet({ ...shared, emailId: unverified.data.id })
}

function emailChange(seed: Seed, tokenOverride?: string) {
  let token = ""
  const shared = {
    context: seed.context,
    database: seed.database,
    rateLimitSecret,
    realmId: seed.realmId,
    session: seed.session,
    userId: seed.userId,
  }
  const started = userEmailChangeStart({
    ...shared,
    input: { email: "ada-new@example.com" },
    onDelivery: (delivery) => {
      token = delivery.token
    },
  })
  if (!started.success) throw new Error(started.errorMessage)
  return userEmailChangeVerify({
    ...shared,
    input: { challengeId: started.data.challengeId, token: tokenOverride ?? token },
  })
}

test("a verified email change lets a user without registration verification sign in", async () => {
  await withUnverifiedUser((seed) => {
    expect(login(seed).success).toBe(false)
    const changed = emailChange(seed)
    expect(changed).toMatchObject({ data: { user: { verificationState: "verified" } }, success: true })
    const row = userRow(seed)
    expect(row.registrationVerificationMethod).toBe("email")
    expect(row.registrationVerifiedAt).toBe(row.emailVerifiedAt)
    expect(login(seed).success).toBe(true)
  })
})

test("promoting a verified address to primary lets a user without registration verification sign in", async () => {
  await withUnverifiedUser((seed) => {
    expect(login(seed).success).toBe(false)
    expect(emailAdd(seed, true).success).toBe(true)
    const row = userRow(seed)
    expect(row.registrationVerificationMethod).toBe("email")
    expect(row.registrationVerifiedAt).toBe(row.emailVerifiedAt)
    expect(login(seed).success).toBe(true)
  })
})

test("an unverified new or secondary address does not unlock sign-in", async () => {
  await withUnverifiedUser((seed) => {
    expect(emailChange(seed, "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA").success).toBe(false)
    expect(emailAdd(seed, false).success).toBe(false)
    expect(userRow(seed)).toMatchObject({ registrationVerificationMethod: null, registrationVerifiedAt: null })
    expect(login(seed).success).toBe(false)
  })
})

test("changing and promoting an email keeps an existing registration verification unchanged", async () => {
  await withUnverifiedUser((seed) => {
    const verified = passwordEmailVerify({
      context: seed.anonymous,
      database: seed.database,
      input: { token: seed.verificationToken },
      realmId: seed.realmId,
    })
    expect(verified.success).toBe(true)
    const before = userRow(seed)
    const expected = {
      registrationVerificationMethod: "email",
      registrationVerifiedAt: before.registrationVerifiedAt,
    }
    seed.advance(1_000)
    expect(emailChange(seed).success).toBe(true)
    expect(userRow(seed)).toMatchObject(expected)
    expect(emailAdd(seed, true).success).toBe(true)
    expect(userRow(seed)).toMatchObject(expected)
  })
})
