import { Database } from "bun:sqlite"
import { expect, test } from "bun:test"
import { storageMfaChallengePurposeWiden } from "./storageMfaChallengePurposeWiden.js"

function legacyDatabaseCreate(): Database {
  const sqlite = new Database(":memory:")
  sqlite.run("PRAGMA foreign_keys = ON")
  sqlite.run("CREATE TABLE realms (id TEXT PRIMARY KEY NOT NULL)")
  sqlite.run(
    "CREATE TABLE mfa_challenges (id TEXT PRIMARY KEY NOT NULL, realm_id TEXT NOT NULL, purpose TEXT NOT NULL CHECK (purpose IN ('login', 'step_up')), token_hash TEXT NOT NULL UNIQUE, FOREIGN KEY (realm_id) REFERENCES realms(id) ON DELETE CASCADE)",
  )
  sqlite.run("ALTER TABLE mfa_challenges ADD COLUMN factor TEXT")
  sqlite.run(
    "CREATE TABLE passkey_ceremonies (id TEXT PRIMARY KEY NOT NULL, mfa_challenge_id TEXT, FOREIGN KEY (mfa_challenge_id) REFERENCES mfa_challenges(id) ON DELETE CASCADE)",
  )
  sqlite.run("INSERT INTO realms (id) VALUES ('realm')")
  sqlite.run(
    "INSERT INTO mfa_challenges (id, realm_id, purpose, token_hash, factor) VALUES ('c', 'realm', 'login', 'h', 'totp')",
  )
  sqlite.run("INSERT INTO passkey_ceremonies (id, mfa_challenge_id) VALUES ('p', 'c')")
  return sqlite
}

test("storageMfaChallengePurposeWiden allows enroll and keeps challenges and bound ceremonies", () => {
  const sqlite = legacyDatabaseCreate()
  expect(() =>
    sqlite.run("INSERT INTO mfa_challenges (id, realm_id, purpose, token_hash) VALUES ('e', 'realm', 'enroll', 'h2')"),
  ).toThrow()

  expect(storageMfaChallengePurposeWiden(sqlite).success).toBe(true)

  sqlite.run("INSERT INTO mfa_challenges (id, realm_id, purpose, token_hash) VALUES ('e', 'realm', 'enroll', 'h2')")
  expect(sqlite.query("SELECT id, purpose, factor FROM mfa_challenges ORDER BY id").all()).toEqual([
    { factor: "totp", id: "c", purpose: "login" },
    { factor: null, id: "e", purpose: "enroll" },
  ])
  expect(sqlite.query("SELECT id FROM passkey_ceremonies").all()).toEqual([{ id: "p" }])
  expect(sqlite.query("PRAGMA foreign_keys").get()).toEqual({ foreign_keys: 1 })
  expect(() =>
    sqlite.run("INSERT INTO mfa_challenges (id, realm_id, purpose, token_hash) VALUES ('x', 'realm', 'bogus', 'h3')"),
  ).toThrow()
  sqlite.close()
})

test("storageMfaChallengePurposeWiden is a no-op for current schemas and missing tables", () => {
  const sqlite = legacyDatabaseCreate()
  expect(storageMfaChallengePurposeWiden(sqlite).success).toBe(true)
  const before = sqlite.query("SELECT sql FROM sqlite_master WHERE name = 'mfa_challenges'").get()
  expect(storageMfaChallengePurposeWiden(sqlite).success).toBe(true)
  expect(sqlite.query("SELECT sql FROM sqlite_master WHERE name = 'mfa_challenges'").get()).toEqual(before)
  sqlite.close()
  const empty = new Database(":memory:")
  expect(storageMfaChallengePurposeWiden(empty).success).toBe(true)
  empty.close()
})
