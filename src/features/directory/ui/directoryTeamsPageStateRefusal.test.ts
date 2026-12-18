import { describe, expect, test } from "bun:test"
import { createRoot, flush as flushSync } from "solid-js"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { englishCatalog } from "../../../ui/i18n/model/englishCatalog.js"
import type { Team } from "../../teams/public/teamSchema.js"
import type { DirectoryTeamsAdapter } from "./directoryTeamsAdapter.js"
import { directoryTeamsPageStateCreate } from "./directoryTeamsPageStateCreate.js"

const realmId = "01900000-0000-7000-8000-000000000001"
const organizationId = "01900000-0000-7000-8000-000000000011"
const leaderId = "01900000-0000-7000-8000-0000000000a1"

const team: Team = {
  createdAt: 1_755_782_400_000,
  id: "01900000-0000-7000-8000-000000000021",
  leader: { displayName: "Lea Leader", email: "lea@example.com", userId: leaderId },
  memberCount: 2,
  name: "Operations",
  organizationId,
  realmId,
  slug: "operations",
  updatedAt: 1_755_782_400_000,
}

const adapterCreate = (overrides: Partial<DirectoryTeamsAdapter> = {}): DirectoryTeamsAdapter => ({
  organizationUserList: async () => resultCreate({ items: [] }),
  teamCreate: async () => resultCreate({ team }),
  teamDelete: async () => resultCreate({ deleted: true as const }),
  teamList: async () => resultCreate({ items: [team], unassignedCount: 0 }),
  teamMemberAssign: async () => resultCreate({ team }),
  teamMemberUnassign: async () => resultCreate({ unassigned: true as const }),
  teamUpdate: async () => resultCreate({ team }),
  ...overrides,
})

const createState = (adapter: DirectoryTeamsAdapter, reloadKey: string) =>
  createRoot((dispose) => ({
    dispose,
    state: directoryTeamsPageStateCreate({
      actorUserId: () => undefined,
      adapter,
      canManageAll: () => true,
      confirm: () => true,
      organizationId: () => organizationId,
      realmId: () => realmId,
      reloadKey: () => reloadKey,
      search: () => "",
    }),
  }))

const flushLoad = async () => {
  for (let index = 0; index < 4; index += 1) {
    await Promise.resolve()
    flushSync()
  }
}

describe("directory teams refused actions", () => {
  test("a refused team create is shown in the dialog with its code and request id; the page stays ready", async () => {
    const refused = resultErrorCodedCreate("teamCreate", "The slug is taken.", "teams.slug-conflict", {
      requestId: "req-team-0001",
    })
    const { state, dispose } = createState(adapterCreate({ teamCreate: async () => refused }), "teams-create-refused")
    await flushLoad()

    const created = await state.teamCreateSubmit({ leaderUserId: leaderId, name: "Ops", slug: "ops" })

    flushSync()
    expect(created).toBeUndefined()
    expect(state.status()).toBe("ready")
    expect(state.formRefusal()).toEqual({
      code: "teams.slug-conflict",
      message: englishCatalog["admin.teams.slugConflict"],
      requestId: "req-team-0001",
    })
    expect(state.actionRefusal()).toBeUndefined()
    dispose()
  })

  test("a refused team delete is an inline refusal and the team stays listed", async () => {
    const refused = Object.assign(
      resultErrorCodedCreate("teamDelete", "The team cannot be deleted.", "teams.forbidden", {
        requestId: "req-team-0002",
      }),
      { statusCode: 403 },
    )
    const { state, dispose } = createState(adapterCreate({ teamDelete: async () => refused }), "teams-delete-refused")
    await flushLoad()

    const deleted = await state.teamDeleteSubmit(team)

    flushSync()
    expect(deleted).toBe(false)
    expect(state.status()).toBe("ready")
    expect(state.actionRefusal()).toEqual({
      code: "teams.forbidden",
      message: "The team cannot be deleted.",
      requestId: "req-team-0002",
      status: 403,
    })
    expect(state.teams().map((item) => item.slug)).toEqual(["operations"])
    dispose()
  })

  test("a lost session during a team save takes the page to its expired state", async () => {
    const lost = Object.assign(
      resultErrorCodedCreate("teamUpdate", "Your session has expired.", "sessions.unauthorized"),
      { statusCode: 401 },
    )
    const { state, dispose } = createState(adapterCreate({ teamUpdate: async () => lost }), "teams-expired")
    await flushLoad()

    await state.teamUpdateSubmit(team, { name: "Operations 2" })

    flushSync()
    expect(state.status()).toBe("expired")
    dispose()
  })
})
