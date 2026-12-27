import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { passwordLogin } from "../../features/passwords/actions/passwordLogin.js"
import { passwordRegister } from "../../features/passwords/actions/passwordRegister.js"
import { realmCreate } from "../../features/realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../../features/realms/domain/realmSystemContextCreate.js"
import { realmTenantContextCreate } from "../../features/realms/domain/realmTenantContextCreate.js"
import { type StorageDatabase, storageDatabaseOpen } from "./storageDatabaseOpen.js"

const password = "Correct Horse 12"
const emailVerifiedAt = 1_700_000_000_000

type Row = {
  email_verified_at: number | null
  registration_verified_at: number | null
  registration_verification_method: string | null
}

test("the backfill lets email-verified users sign in once and leaves every other user unchanged", async () => {
  const directory = await mkdtemp(join(tmpdir(), "authworks-registration-backfill-"))
  const databasePath = join(directory, "authworks.sqlite")
  let database: StorageDatabase | undefined
  const open = () => {
    const opened = storageDatabaseOpen(databasePath)
    if (!opened.success) throw new Error(opened.errorMessage)
    return opened.data
  }
  try {
    database = open()
    const created = realmCreate({
      context: realmSystemContextCreate("system"),
      database,
      input: { domain: "backfill.example.com", name: "Backfill" },
    })
    if (!created.success) throw new Error(created.errorMessage)
    const realmId = created.data.realm.id
    const context = realmTenantContextCreate(realmId, "anonymous")
    const rows: Record<string, Row> = {
      methodonly: {
        email_verified_at: emailVerifiedAt,
        registration_verified_at: null,
        registration_verification_method: "email",
      },
      migrated: {
        email_verified_at: emailVerifiedAt,
        registration_verified_at: null,
        registration_verification_method: null,
      },
      timeonly: {
        email_verified_at: emailVerifiedAt,
        registration_verified_at: 5,
        registration_verification_method: null,
      },
      unverified: {
        email_verified_at: null,
        registration_verified_at: null,
        registration_verification_method: null,
      },
    }
    for (const [userName, row] of Object.entries(rows)) {
      const registered = passwordRegister({
        context,
        database,
        input: { email: `${userName}@example.com`, password, profile: { displayName: userName }, userName },
        realmId,
      })
      expect(registered.success).toBe(true)
      database.sqlite
        .query(
          "UPDATE users SET state = 'active', email_verified_at = ?, registration_verified_at = ?, registration_verification_method = ? WHERE user_name = ?",
        )
        .run(row.email_verified_at, row.registration_verified_at, row.registration_verification_method, userName)
      // A verified address is recorded on the user and on its email row.
      database.sqlite
        .query("UPDATE user_emails SET verified_at = ? WHERE email = ?")
        .run(row.email_verified_at, `${userName}@example.com`)
    }
    const signIn = (identifier: string) =>
      passwordLogin({ context, database: database!, input: { identifier, password }, realmId }).success
    const rowGet = (userName: string) =>
      database!.sqlite
        .query(
          "SELECT email_verified_at, registration_verified_at, registration_verification_method FROM users WHERE user_name = ?",
        )
        .get(userName) as Row
    expect(signIn("migrated")).toBe(false)
    expect(signIn("migrated@example.com")).toBe(false)

    // An existing database has no marker the first time it is opened with the migration.
    database.sqlite
      .query("DELETE FROM storage_data_migrations WHERE name = 'users_registration_verification_backfill_v1'")
      .run()
    database.close()
    database = open()

    expect(rowGet("migrated")).toEqual({
      email_verified_at: emailVerifiedAt,
      registration_verified_at: emailVerifiedAt,
      registration_verification_method: "email",
    })
    expect(signIn("migrated")).toBe(true)
    expect(signIn("migrated@example.com")).toBe(true)
    for (const userName of ["methodonly", "timeonly", "unverified"]) {
      expect(rowGet(userName)).toEqual(rows[userName]!)
      expect(signIn(userName)).toBe(false)
      expect(signIn(`${userName}@example.com`)).toBe(false)
    }

    // A second open must not run the migration again.
    database.sqlite
      .query(
        "UPDATE users SET registration_verified_at = NULL, registration_verification_method = NULL WHERE user_name = 'migrated'",
      )
      .run()
    database.close()
    database = open()
    expect(rowGet("migrated").registration_verification_method).toBeNull()
  } finally {
    database?.close()
    await rm(directory, { force: true, recursive: true })
  }
})
