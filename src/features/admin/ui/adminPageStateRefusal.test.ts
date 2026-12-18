import { describe, expect, test } from "bun:test"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { adminDemoAdapterCreate } from "./adminDemoAdapterCreate.js"
import { adminDemoUserSessionsFixture } from "./adminDemoUserSessionsFixture.js"

const [{ createRoot }, { adminPageStateCreate }] = await Promise.all([
  import("solid-js"),
  import("./adminPageStateCreate.js"),
])

const flushEffects = async () => {
  await Promise.resolve()
  await Promise.resolve()
}

const target = () => {
  const session = adminDemoUserSessionsFixture[0]
  if (session === undefined) throw new Error("The revoke target fixture is missing.")
  return session
}

const withStatus = (error: ReturnType<typeof resultErrorCodedCreate>, statusCode: number) =>
  Object.assign(error, { statusCode })

describe("administration refused actions", () => {
  test("a refused session revoke is an inline refusal with its code and request id; the screen stays ready", async () => {
    const refused = withStatus(
      resultErrorCodedCreate("sessionRevoke", "The session cannot be revoked.", "sessions.forbidden", {
        requestId: "req-admin-session-0001",
      }),
      403,
    )
    const { page, dispose } = createRoot((dispose) => ({
      dispose,
      page: adminPageStateCreate({
        adapter: {
          ...adminDemoAdapterCreate(() => "success"),
          sessionRevoke: async () => refused,
        },
        confirm: () => true,
        screen: () => "sessions",
      }),
    }))
    await flushEffects()
    const before = page.sessions().length

    await page.sessionRevoke(target().userId ?? target().subjectId, target().id)
    await flushEffects()

    expect(page.status()).toBe("ready")
    expect(page.actionRefusal()).toEqual({
      code: "sessions.forbidden",
      message: "The session cannot be revoked.",
      requestId: "req-admin-session-0001",
      status: 403,
    })
    expect(page.sessions()).toHaveLength(before)
    dispose()
  })

  test("a refused sign-in is a form refusal; the sign-in form stays available", async () => {
    const refused = withStatus(
      resultErrorCodedCreate("adminSignIn", "The credential is not accepted.", "sessions.forbidden", {
        requestId: "req-admin-signin-0001",
      }),
      403,
    )
    const { page, dispose } = createRoot((dispose) => ({
      dispose,
      page: adminPageStateCreate({
        adapter: {
          ...adminDemoAdapterCreate(() => "success"),
          adminSignIn: async () => refused,
          sessionCurrent: async () =>
            withStatus(resultErrorCodedCreate("sessionCurrent", "No session.", "sessions.unauthorized"), 401),
        },
        confirm: () => true,
        screen: () => "sign-in",
      }),
    }))
    await flushEffects()
    page.signInSecret.set("x".repeat(40))
    await flushEffects()

    await page.adminSignInSubmit({ preventDefault: () => undefined } as unknown as SubmitEvent)
    await flushEffects()

    expect(page.status()).toBe("ready")
    expect(page.formRefusal()).toEqual({
      code: "sessions.forbidden",
      message: "The credential is not accepted.",
      requestId: "req-admin-signin-0001",
      status: 403,
    })
    dispose()
  })

  test("a lost session during a revoke takes the screen to its expired state", async () => {
    const lost = withStatus(
      resultErrorCodedCreate("sessionRevoke", "Your session has expired.", "sessions.unauthorized"),
      401,
    )
    const { page, dispose } = createRoot((dispose) => ({
      dispose,
      page: adminPageStateCreate({
        adapter: {
          ...adminDemoAdapterCreate(() => "success"),
          sessionRevoke: async () => lost,
        },
        confirm: () => true,
        screen: () => "sessions",
      }),
    }))
    await flushEffects()

    await page.sessionRevoke(target().userId ?? target().subjectId, target().id)
    await flushEffects()

    expect(page.status()).toBe("expired")
    dispose()
  })
})
