import type { Database } from "bun:sqlite"
import { type Result } from "#result"
import { resultCreate } from "../errors/resultCreate.js"
import { resultErrorCreate } from "../errors/resultErrorCreate.js"

const purposeCheckPattern = /CHECK \(purpose IN \([^)]*\)\)/
const widenedPurposeCheck = "CHECK (purpose IN ('login', 'step_up', 'enroll'))"

/**
 * Databases created before enrollment-scoped login challenges keep the narrower MFA challenge purpose CHECK, which
 * SQLite cannot alter in place. Rebuild the table (SQLite's documented 12-step procedure) with foreign keys disabled
 * so passkey ceremonies bound to a challenge are not cascade-deleted. Must run outside a transaction, before the
 * schema is created.
 */
export function storageMfaChallengePurposeWiden(sqlite: Database): Result<void> {
  const op = "storageMfaChallengePurposeWiden"
  const row = sqlite.query("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'mfa_challenges'").get() as {
    sql: string
  } | null
  const purposeCheck = row?.sql.match(purposeCheckPattern)?.[0]
  if (row === null || purposeCheck === undefined || purposeCheck === widenedPurposeCheck) return resultCreate(undefined)

  const widenedSql = row.sql
    .replace(purposeCheck, widenedPurposeCheck)
    .replace(/^CREATE TABLE\s+"?mfa_challenges"?/, "CREATE TABLE mfa_challenges_widened")
  sqlite.run("PRAGMA foreign_keys = OFF")
  try {
    sqlite.transaction(() => {
      sqlite.run(widenedSql)
      sqlite.run("INSERT INTO mfa_challenges_widened SELECT * FROM mfa_challenges")
      sqlite.run("DROP TABLE mfa_challenges")
      sqlite.run("ALTER TABLE mfa_challenges_widened RENAME TO mfa_challenges")
      const violations = sqlite.query("PRAGMA foreign_key_check").all()
      if (violations.length > 0) throw new Error("foreign key violations after MFA challenge table rebuild")
    })()
    return resultCreate(undefined)
  } catch (_error) {
    return resultErrorCreate(op, "The MFA challenge table could not be migrated.")
  } finally {
    sqlite.run("PRAGMA foreign_keys = ON")
  }
}
