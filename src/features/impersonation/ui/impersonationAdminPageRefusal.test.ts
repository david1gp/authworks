import { beforeEach, describe, expect, test } from "bun:test"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { productionPageMemory } from "../../../ui/production/productionPageMemory.js"
import type { ImpersonationAdminAdapter } from "./impersonationAdminAdapter.js"

const [{ createRoot, flush: flushSync }, { impersonationAdminPageStateCreate }] = await Promise.all([
  import("solid-js"),
  import("./impersonationAdminPageStateCreate.js"),
])

const actorId = "actor-one"
const eligibilityFixture = { actorId, assurance: "multi_factor", nested: false, permitted: true }
const userFixture = { id: "user-two", profile: {}, userName: "ada.osei" }
const sessionFixture = {
  actorId,
  actorLabel: "Operator",
  expiresAt: 1_900_000_000_000,
  sessionId: "impersonation-one",
  startedAt: 1_800_000_000_000,
  subjectId: "user-two",
  subjectLabel: "ada.osei",
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

const refusalCreate = (op: string, message: string, code: string, statusCode: number) => {
  const failure = resultErrorCodedCreate(op, message, code, { requestId: "req-impersonation-refusal" })
  failure.statusCode = statusCode
  return failure
}

const pageCreate = (overrides: Partial<Record<keyof ImpersonationAdminAdapter, unknown>>) =>
  createRoot(() =>
    impersonationAdminPageStateCreate({
      adapter: {
        activeGet: async () => resultCreate(null),
        eligibilityGet: async () => resultCreate(eligibilityFixture),
        organizationList: async () => resultCreate([]),
        userList: async () => resultCreate([userFixture]),
        ...overrides,
      } as unknown as ImpersonationAdminAdapter,
      confirm: () => true,
      now: () => 0,
    }),
  )

beforeEach(() => {
  productionPageMemory.clear()
  productionPageMemory.scopeSet({ realmId: "realm-one", subjectId: "user-impersonation-refusal" })
})

describe("impersonation administration refused actions", () => {
  test("a refused start keeps the page ready and shows the refusal beside the form", async () => {
    const page = pageCreate({
      impersonationStart: async () =>
        refusalCreate("impersonationStart", "The target account cannot be impersonated.", "impersonation.denied", 403),
    })
    await settle()
    expect(page.status()).toBe("ready")
    page.reason.set("Support ticket 4411")
    flushSync()

    await page.impersonationStart()

    expect(page.status()).toBe("ready")
    expect(page.actionErrorGet()).toEqual({
      code: "impersonation.denied",
      message: "The target account cannot be impersonated.",
      requestId: "req-impersonation-refusal",
      status: 403,
    })
  })

  test("a refused end keeps the active session on screen and shows the refusal inline", async () => {
    const page = pageCreate({
      activeGet: async () => resultCreate(sessionFixture),
      impersonationEnd: async () =>
        refusalCreate("impersonationEnd", "The session already ended.", "impersonation.conflict", 409),
    })
    await settle()
    expect(page.active()).toEqual(sessionFixture)

    await page.impersonationEnd()

    expect(page.status()).toBe("ready")
    expect(page.active()).toEqual(sessionFixture)
    expect(page.actionErrorGet()?.code).toBe("impersonation.conflict")
  })

  test("a 401 session-expired refusal ends the page", async () => {
    const page = pageCreate({
      impersonationStart: async () =>
        refusalCreate("impersonationStart", "Your session has ended.", "sessions.unauthorized", 401),
    })
    await settle()
    page.reason.set("Support ticket 4411")
    flushSync()

    await page.impersonationStart()

    expect(page.status()).toBe("expired")
  })
})
