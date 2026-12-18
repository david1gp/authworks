import { describe, expect, test } from "bun:test"
import { createRoot, flush as flushSync } from "solid-js"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import type { RealmAdministrator } from "../../realms/public/realmAdministratorSchema.js"
import type {
  DirectoryRealmAdministratorCandidate,
  DirectoryRealmAdministratorsAdapter,
} from "./directoryRealmAdministratorsAdapter.js"
import { directoryRealmAdministratorsPageStateCreate } from "./directoryRealmAdministratorsPageStateCreate.js"

const realmId = "01900000-0000-7000-8000-000000000001"

const administrator: RealmAdministrator = {
  createdAt: 1_755_782_400_000,
  realmId,
  user: { email: "ada@example.com", userName: "ada" },
  userId: "01900000-0000-7000-8000-0000000000c1",
}

const adapterCreate = (
  overrides: Partial<DirectoryRealmAdministratorsAdapter> = {},
): DirectoryRealmAdministratorsAdapter => ({
  administratorGrant: async () => resultCreate({ administrator }),
  administratorList: async () =>
    resultCreate([
      administrator,
      {
        ...administrator,
        userId: "01900000-0000-7000-8000-0000000000c2",
        user: { email: "grace@example.com", userName: "grace" },
      },
    ]),
  administratorRevoke: async () => resultCreate({ userId: administrator.userId }),
  realmUserSearch: async () => resultCreate([]),
  ...overrides,
})

const createState = (adapter: DirectoryRealmAdministratorsAdapter, reloadKey: string) =>
  createRoot((dispose) => ({
    dispose,
    state: directoryRealmAdministratorsPageStateCreate({
      adapter,
      confirm: () => true,
      realmId,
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

const candidate: DirectoryRealmAdministratorCandidate = {
  alreadyAdmin: false,
  displayName: "Linus",
  email: "linus@example.com",
  userId: "01900000-0000-7000-8000-0000000000c3",
  userName: "linus",
}

describe("directory realm administrators refused actions", () => {
  test("a refused revoke is an inline refusal with its code and request id; the page stays ready", async () => {
    const refused = Object.assign(
      resultErrorCodedCreate("administratorRevoke", "The administrator cannot be removed.", "realms.forbidden", {
        requestId: "req-admin-0001",
      }),
      { statusCode: 403 },
    )
    const { state, dispose } = createState(
      adapterCreate({ administratorRevoke: async () => refused }),
      "realm-admins-revoke-refused",
    )
    await flushLoad()

    await state.administratorRemove(administrator)

    flushSync()
    expect(state.status()).toBe("ready")
    expect(state.actionRefusal()).toEqual({
      code: "realms.forbidden",
      message: "The administrator cannot be removed.",
      requestId: "req-admin-0001",
      status: 403,
    })
    expect(state.administrators()).toHaveLength(2)
    dispose()
  })

  test("a refused grant is shown inside the add dialog and the dialog's page stays ready", async () => {
    const refused = resultErrorCodedCreate("administratorGrant", "The user cannot be granted.", "realms.forbidden", {
      requestId: "req-admin-0002",
    })
    const { state, dispose } = createState(
      adapterCreate({ administratorGrant: async () => refused }),
      "realm-admins-grant-refused",
    )
    await flushLoad()

    const granted = await state.administratorGrant(candidate)

    flushSync()
    expect(granted).toBe(false)
    expect(state.status()).toBe("ready")
    expect(state.formRefusal()).toEqual({
      code: "realms.forbidden",
      message: "The user cannot be granted.",
      requestId: "req-admin-0002",
    })
    expect(state.actionRefusal()).toBeUndefined()
    dispose()
  })

  test("the last administrator keeps its sticky hint and is not a page error", async () => {
    const refused = resultErrorCodedCreate(
      "administratorRevoke",
      "The last administrator stays.",
      "realms.administrator-last",
    )
    const { state, dispose } = createState(
      adapterCreate({
        administratorList: async () => resultCreate([administrator]),
        administratorRevoke: async () => refused,
      }),
      "realm-admins-last",
    )
    await flushLoad()

    await state.administratorRemove(administrator)

    flushSync()
    expect(state.status()).toBe("ready")
    expect(state.danger()).toBeString()
    expect(state.actionRefusal()).toBeUndefined()
    dispose()
  })

  test("a lost session during a grant takes the page to its expired state", async () => {
    const lost = Object.assign(
      resultErrorCodedCreate("administratorGrant", "Your session has expired.", "sessions.unauthorized"),
      { statusCode: 401 },
    )
    const { state, dispose } = createState(
      adapterCreate({ administratorGrant: async () => lost }),
      "realm-admins-expired",
    )
    await flushLoad()

    await state.administratorGrant(candidate)

    flushSync()
    expect(state.status()).toBe("expired")
    dispose()
  })
})
