import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { storageDatabaseOpen } from "../../../platform/storage/storageDatabaseOpen.js"
import { realmCreate } from "../../realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../../realms/domain/realmSystemContextCreate.js"
import { realmTenantContextCreate } from "../../realms/domain/realmTenantContextCreate.js"
import { passwordLogin } from "./passwordLogin.js"
import { passwordRegister } from "./passwordRegister.js"

test("a sign-in rejected by the registration gate is recorded up to the lockout maximum, stays generic, and never locks", async () => {
  let now = 1_700_000_000_000
  const directory = await mkdtemp(join(tmpdir(), "authworks-registration-rejection-"))
  const opened = storageDatabaseOpen(join(directory, "authworks.sqlite"), {
    now: () => now,
    randomBytes: (length) => crypto.getRandomValues(new Uint8Array(length)),
  })
  if (!opened.success) throw new Error(opened.errorMessage)
  const database = opened.data
  try {
    const created = realmCreate({
      context: realmSystemContextCreate("system"),
      database,
      input: { domain: "rejection.example.com", name: "Rejection" },
    })
    if (!created.success) throw new Error(created.errorMessage)
    const realmId = created.data.realm.id
    const context = realmTenantContextCreate(realmId, "anonymous")
    const password = "Correct Horse 12"
    const registered = passwordRegister({
      context,
      database,
      input: { email: "ada@example.com", password, profile: { displayName: "Ada" }, userName: "ada-login" },
      realmId,
    })
    expect(registered.success).toBe(true)
    database.sqlite.query("UPDATE users SET state = 'active', email_verified_at = 1").run()
    const signIn = (candidate: string) =>
      passwordLogin({ context, database, input: { identifier: "ada-login", password: candidate }, realmId })

    const wrongPassword = signIn("Wrong Horse 12")
    for (let attempt = 0; attempt < 12; attempt += 1) expect(signIn(password)).toEqual(wrongPassword)

    const events = database.sqlite
      .query("SELECT payload, metadata FROM events WHERE event_type = 'password.login_failed'")
      .all() as Array<{ metadata: string; payload: string }>
    expect(events).toHaveLength(5)
    expect(JSON.parse(events[0]!.payload)).toEqual({ reason: "not_verified" })
    expect(JSON.stringify(events)).not.toContain(password)
    expect(JSON.stringify(events)).not.toContain("ada-login")
    expect(database.sqlite.query("SELECT * FROM password_lockouts").all()).toEqual([])
    expect(database.sqlite.query("SELECT state FROM users").get()).toEqual({ state: "active" })

    // A later window records again, so support sees that the rejection persists.
    now += 16 * 60 * 1_000
    signIn("Wrong Horse 12")
    expect(
      database.sqlite.query("SELECT COUNT(*) AS count FROM events WHERE event_type = 'password.login_failed'").get(),
    ).toEqual({ count: 6 })
  } finally {
    database.close()
    await rm(directory, { force: true, recursive: true })
  }
})
