import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { mfaChallengeComplete } from "../../features/mfa/actions/mfaChallengeComplete.js"
import { mfaChallengeRead } from "../../features/mfa/actions/mfaChallengeRead.js"
import { mfaTotpEnrollmentConfirm } from "../../features/mfa/actions/mfaTotpEnrollmentConfirm.js"
import { mfaTotpEnrollmentStart } from "../../features/mfa/actions/mfaTotpEnrollmentStart.js"
import { mfaTotpCodeCreate } from "../../features/mfa/domain/mfaTotpCodeCreate.js"
import { sessionPasswordCreate } from "../../features/sessions/actions/sessionPasswordCreate.js"
import { platformTestkitCreate } from "../testkit/platformTestkitCreate.js"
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
  const testkit = platformTestkitCreate({ now: Date.now() })
  const open = () => {
    const opened = storageDatabaseOpen(databasePath, testkit.runtime)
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

    // The repaired user also gets through a second factor, by user name and by email.
    const encryptionSecret = "backfill-mfa-secret"
    const { runtime } = testkit
    const userId = (database.sqlite.query("SELECT id FROM users WHERE user_name = 'migrated'").get() as { id: string })
      .id
    const enrollment = mfaTotpEnrollmentStart({ database, encryptionSecret, realmId, runtime, userId })
    if (!enrollment.success) throw new Error(enrollment.errorMessage)
    const totpCode = () => {
      testkit.advance(30_000)
      const code = mfaTotpCodeCreate(enrollment.data.secret, Math.floor(runtime.now() / 30_000))
      if (!code.success) throw new Error(code.errorMessage)
      return code.data
    }
    const confirmed = mfaTotpEnrollmentConfirm({
      database,
      encryptionSecret,
      input: { code: totpCode(), enrollmentId: enrollment.data.enrollment.id },
      realmId,
      runtime,
      userId,
    })
    expect(confirmed.success).toBe(true)
    for (const identifier of ["migrated", "migrated@example.com"]) {
      const login = passwordLogin({
        context,
        database,
        input: { identifier, password },
        realmId,
        runtime,
        sessionCreate: sessionPasswordCreate(),
      })
      if (!login.success || login.data.challenge === undefined) throw new Error("No second factor challenge")
      const token = login.data.challenge.token
      const read = mfaChallengeRead({ database, realmId, token })
      expect(read.success && read.data.challenge.availableFactors).toEqual(["totp", "email_otp"])
      const completed = mfaChallengeComplete({
        database,
        encryptionSecret,
        input: { code: totpCode(), token },
        realmId,
        runtime,
      })
      expect(completed.success && completed.data.session?.session.assurance).toBe("multi_factor")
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
