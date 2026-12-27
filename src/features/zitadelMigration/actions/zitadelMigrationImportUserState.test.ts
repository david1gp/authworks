import { expect, test } from "bun:test"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Secret } from "../../../platform/secrets/Secret.js"
import { type StorageDatabase, storageDatabaseOpen } from "../../../platform/storage/storageDatabaseOpen.js"
import { platformTestkitCreate } from "../../../platform/testkit/platformTestkitCreate.js"
import { passwordCredentialReplace } from "../../passwords/actions/passwordCredentialReplace.js"
import { passwordLogin } from "../../passwords/actions/passwordLogin.js"
import { realmCreate } from "../../realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../../realms/domain/realmSystemContextCreate.js"
import { realmTenantContextCreate } from "../../realms/domain/realmTenantContextCreate.js"
import { sessionAuthenticate } from "../../sessions/actions/sessionAuthenticate.js"
import { sessionIssue } from "../../sessions/actions/sessionIssue.js"
import { zitadelMigrationImport } from "./zitadelMigrationImport.js"

type Snapshot = { users: Array<Record<string, unknown>> }

const password = "Correct Horse 12"

async function withImportedUser(operation: (scenario: ReturnType<typeof scenarioCreate>) => void) {
  const directory = await mkdtemp(join(tmpdir(), "authworks-import-state-"))
  const testkit = platformTestkitCreate()
  const opened = storageDatabaseOpen(join(directory, "authworks.sqlite"), testkit.runtime)
  if (!opened.success) throw new Error(opened.errorMessage)
  try {
    const fixture = join(import.meta.dir, "../../../../test/fixtures/zitadel-migration-snapshot.json")
    const snapshot = JSON.parse(await readFile(fixture, "utf8")) as Snapshot
    operation(scenarioCreate(opened.data, testkit, snapshot))
  } finally {
    opened.data.close()
    await rm(directory, { force: true, recursive: true })
  }
}

function scenarioCreate(
  database: StorageDatabase,
  testkit: ReturnType<typeof platformTestkitCreate>,
  snapshot: Snapshot,
) {
  const created = realmCreate({
    context: realmSystemContextCreate(),
    database,
    input: { domain: "import-state.example.com", name: "Import" },
  })
  if (!created.success) throw new Error(created.errorMessage)
  const realmId = created.data.realm.id
  const importState = (state: "active" | "inactive" | "locked" | "suspended") => {
    Object.assign(snapshot.users[0]!, { state })
    const imported = zitadelMigrationImport({ database, realmId, snapshot })
    if (!imported.success) throw new Error(imported.errorMessage)
    return imported.data.counts.users!
  }
  importState("active")
  const row = () =>
    database.sqlite.query("SELECT id, state FROM users WHERE user_name = 'alice'").get() as {
      id: string
      state: string
    }
  const replaced = passwordCredentialReplace({
    context: realmSystemContextCreate(),
    database,
    password: new Secret(password),
    realmId,
    userId: row().id,
  })
  if (!replaced.success) throw new Error(replaced.errorMessage)
  const signIn = (value: string) =>
    passwordLogin({
      context: realmTenantContextCreate(realmId, "anonymous"),
      database,
      input: { identifier: "alice", password: value },
      realmId,
      runtime: testkit.runtime,
    }).success

  const sessionCreate = () => {
    const issued = sessionIssue({
      assurance: "authenticated",
      authenticationMethod: "password",
      database,
      realmId,
      runtime: testkit.runtime,
      userId: row().id,
    })
    if (!issued.success) throw new Error(issued.errorMessage)
    const token = issued.data.token
    return () => sessionAuthenticate({ database, realmId, runtime: testkit.runtime, token }).success
  }

  return {
    importState,
    sessionCreate,
    signIn,
    state: () => row().state,
    stateEvents: () =>
      database.sqlite
        .query("SELECT payload, metadata FROM events WHERE event_type = 'user.state_changed' ORDER BY position")
        .all()
        .map((event) => {
          const { metadata, payload } = event as { metadata: string; payload: string }
          return { ...JSON.parse(payload), source: JSON.parse(metadata).source }
        }),
    lockByFailures() {
      for (let attempt = 0; attempt < 5; attempt += 1) signIn("Wrong Horse 12")
      expect(row().state).toBe("locked")
    },
    lockoutExpire: () => testkit.advance(16 * 60 * 1_000),
  }
}

test("an imported lock over an automatic lockout does not expire", async () => {
  await withImportedUser((scenario) => {
    scenario.lockByFailures()
    scenario.importState("locked")
    expect(scenario.stateEvents().at(-1)).toEqual({ from: "locked", to: "locked", source: "zitadel_migration" })
    scenario.lockoutExpire()
    expect(scenario.signIn(password)).toBe(false)
    expect(scenario.state()).toBe("locked")
  })
})

test("a lock imported after an import lifted an automatic lockout does not expire", async () => {
  await withImportedUser((scenario) => {
    scenario.lockByFailures()
    scenario.importState("active")
    scenario.importState("locked")
    expect(scenario.stateEvents().slice(-2)).toEqual([
      { from: "locked", to: "active", source: "zitadel_migration" },
      { from: "active", to: "locked", source: "zitadel_migration" },
    ])
    scenario.lockoutExpire()
    expect(scenario.signIn(password)).toBe(false)
    expect(scenario.state()).toBe("locked")
  })
})

test.each(["locked", "suspended", "inactive"] as const)(
  "an imported %s state ends existing sessions for good",
  async (state) => {
    await withImportedUser((scenario) => {
      const usable = scenario.sessionCreate()
      scenario.importState(state)
      expect(usable()).toBe(false)
      scenario.importState("active")
      expect(usable()).toBe(false)
    })
  },
)

test("an imported lock over an automatic lockout ends the sessions that the lockout kept", async () => {
  await withImportedUser((scenario) => {
    const usable = scenario.sessionCreate()
    scenario.lockByFailures()
    expect(usable()).toBe(true)
    scenario.importState("locked")
    scenario.importState("active")
    expect(usable()).toBe(false)
  })
})

test("repeating an unchanged import records no further state event", async () => {
  await withImportedUser((scenario) => {
    scenario.importState("locked")
    const events = scenario.stateEvents()
    expect(events).toEqual([{ from: "active", to: "locked", source: "zitadel_migration" }])
    expect(scenario.importState("locked")).toMatchObject({ unchanged: 1, updated: 0 })
    expect(scenario.stateEvents()).toEqual(events)
  })
})
