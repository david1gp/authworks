import { expect, test } from "bun:test"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Secret } from "../../../platform/secrets/Secret.js"
import { storageDatabaseOpen } from "../../../platform/storage/storageDatabaseOpen.js"
import { passwordCredentialReplace } from "../../passwords/actions/passwordCredentialReplace.js"
import { passwordLogin } from "../../passwords/actions/passwordLogin.js"
import { realmCreate } from "../../realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../../realms/domain/realmSystemContextCreate.js"
import { realmTenantContextCreate } from "../../realms/domain/realmTenantContextCreate.js"
import { zitadelMigrationImport } from "./zitadelMigrationImport.js"

type Snapshot = { users: Array<Record<string, unknown>> }

test("an imported verified user can sign in and re-import keeps verification consistent", async () => {
  const directory = await mkdtemp(join(tmpdir(), "authworks-import-verification-"))
  const opened = storageDatabaseOpen(join(directory, "authworks.sqlite"))
  if (!opened.success) throw new Error(opened.errorMessage)
  const database = opened.data
  try {
    const created = realmCreate({
      context: realmSystemContextCreate(),
      database,
      input: { domain: "import-verification.example.com", name: "Import" },
    })
    if (!created.success) throw new Error(created.errorMessage)
    const realmId = created.data.realm.id
    const fixture = join(import.meta.dir, "../../../../test/fixtures/zitadel-migration-snapshot.json")
    const snapshot = JSON.parse(await readFile(fixture, "utf8")) as Snapshot
    const userRead = () =>
      database.sqlite
        .query(
          "SELECT id, email_verified_at, registration_verified_at, registration_verification_method FROM users WHERE user_name = 'alice'",
        )
        .get() as Record<string, unknown>
    const verified = {
      email_verified_at: 1700000001000,
      registration_verified_at: 1700000001000,
      registration_verification_method: "email",
    }

    expect(zitadelMigrationImport({ database, realmId, snapshot }).success).toBe(true)
    expect(userRead()).toMatchObject(verified)
    const password = "Correct Horse 12"
    const replaced = passwordCredentialReplace({
      context: realmSystemContextCreate(),
      database,
      password: new Secret(password),
      realmId,
      userId: userRead().id as string,
    })
    expect(replaced.success).toBe(true)
    const signedIn = passwordLogin({
      context: realmTenantContextCreate(realmId, "anonymous"),
      database,
      input: { identifier: "alice", password },
      realmId,
    })
    expect(signedIn.success).toBe(true)

    // A previously imported user without the fields is repaired by the next import.
    database.sqlite
      .query("UPDATE users SET registration_verified_at = NULL, registration_verification_method = NULL")
      .run()
    expect(zitadelMigrationImport({ database, realmId, snapshot }).success).toBe(true)
    expect(userRead()).toMatchObject(verified)

    Object.assign(snapshot.users[0]!, { emailVerified: false, emailVerifiedAt: null })
    expect(zitadelMigrationImport({ database, realmId, snapshot }).success).toBe(true)
    expect(userRead()).toMatchObject({
      email_verified_at: null,
      registration_verified_at: null,
      registration_verification_method: null,
    })
  } finally {
    database.close()
    await rm(directory, { force: true, recursive: true })
  }
})
