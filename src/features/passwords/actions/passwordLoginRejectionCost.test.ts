import { expect, spyOn, test } from "bun:test"
import * as crypto from "node:crypto"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { storageDatabaseOpen } from "../../../platform/storage/storageDatabaseOpen.js"
import { realmCreate } from "../../realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../../realms/domain/realmSystemContextCreate.js"
import { realmTenantContextCreate } from "../../realms/domain/realmTenantContextCreate.js"
import { passwordLogin } from "./passwordLogin.js"
import { passwordRegister } from "./passwordRegister.js"

const password = "Correct Horse 12"

const accounts = {
  "an active account without registration verification": "UPDATE users SET state = 'active'",
  "a pending registration": "UPDATE users SET state = 'initial'",
  "a suspended account": "UPDATE users SET state = 'suspended'",
  "a locked account": "UPDATE users SET state = 'locked'",
}

for (const [name, statement] of Object.entries(accounts)) {
  test(`a rejected sign-in to ${name} costs and records the same for a right and a wrong password`, async () => {
    const directory = await mkdtemp(join(tmpdir(), "authworks-rejection-cost-"))
    const opened = storageDatabaseOpen(join(directory, "authworks.sqlite"))
    if (!opened.success) throw new Error(opened.errorMessage)
    const database = opened.data
    const hashes = spyOn(crypto, "scryptSync")
    try {
      const created = realmCreate({
        context: realmSystemContextCreate("system"),
        database,
        input: { domain: "cost.example.com", name: "Cost" },
      })
      if (!created.success) throw new Error(created.errorMessage)
      const realmId = created.data.realm.id
      const context = realmTenantContextCreate(realmId, "anonymous")
      const registered = passwordRegister({
        context,
        database,
        input: { email: "ada@example.com", password, profile: {}, userName: "ada-login" },
        realmId,
      })
      expect(registered.success).toBe(true)
      database.sqlite.query(statement).run()
      database.sqlite.query("UPDATE users SET email_verified_at = 1").run()
      const attempt = (candidate: string) => {
        hashes.mockClear()
        const eventsBefore = eventsRead().length
        const result = passwordLogin({
          context,
          database,
          input: { identifier: "ada-login", password: candidate },
          realmId,
        })
        return { hashes: hashes.mock.calls.length, events: eventsRead().slice(eventsBefore), result }
      }
      const eventsRead = () =>
        database.sqlite
          .query("SELECT event_type, payload FROM events WHERE event_type LIKE 'password.%' ORDER BY position")
          .all()

      const wrong = attempt("Wrong Horse 12")
      const right = attempt(password)
      expect(right).toEqual(wrong)
      expect(right.hashes).toBe(1)
      expect(right.result.success).toBe(false)
      expect(database.sqlite.query("SELECT * FROM password_lockouts").all()).toEqual([])
    } finally {
      hashes.mockRestore()
      database.close()
      await rm(directory, { force: true, recursive: true })
    }
  })
}
