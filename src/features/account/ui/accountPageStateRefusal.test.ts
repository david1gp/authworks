import { afterEach, describe, expect, test } from "bun:test"
import { createRoot, flush } from "solid-js"
import type { Result } from "#result"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { accountDemoAdapterCreate } from "./accountDemoAdapterCreate.js"
import { accountPageStateCreate } from "./accountPageStateCreate.js"

const cleanups: (() => void)[] = []
const submitEvent = { preventDefault: () => {} } as SubmitEvent

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup()
})

/** A refused request as the HTTP client reports it: the error code plus the response status. */
function refusalCreate(op: string, message: string, code: string, statusCode: number): Result<never> {
  const failure = resultErrorCodedCreate(op, message, code)
  failure.statusCode = statusCode
  return failure
}

function passwordStateCreate(updatePassword: () => Promise<Result<never>>) {
  const adapter = accountDemoAdapterCreate(() => "success")
  return createRoot((dispose) => {
    cleanups.push(dispose)
    return accountPageStateCreate({
      adapter: { ...adapter, updatePassword },
      initialStatus: "ready",
      kind: "password",
    })
  })
}

async function submitPassword(state: ReturnType<typeof passwordStateCreate>, currentPassword: string) {
  flush()
  state.passwordDialogOpenSet(true)
  state.currentPassword.set(currentPassword)
  state.newPassword.set("longenough-123")
  state.confirmPassword.set("longenough-123")
  flush()
  await state.passwordSubmit(submitEvent)
  flush()
}

describe("account password refusals", () => {
  test("a wrong current password (401 passwords.unauthorized) stays in the dialog and does not expire the session", async () => {
    const state = passwordStateCreate(async () =>
      refusalCreate("passwordMeChange", "The current password is incorrect.", "passwords.unauthorized", 401),
    )
    await submitPassword(state, "wrong-current")

    expect(state.status.get()).toBe("ready")
    expect(state.errorDetail.get()?.message).toBe("The current password is incorrect.")
    expect(state.passwordDialogOpen.get()).toBe(true)
    expect(state.currentPassword.get()).toBe("wrong-current")
  })

  test("a lost session (401 sessions.unauthorized) still moves the page to its expired state", async () => {
    const state = passwordStateCreate(async () =>
      refusalCreate("passwordMeChange", "Your session has expired. Sign in again.", "sessions.unauthorized", 401),
    )
    await submitPassword(state, "any-current")

    expect(state.status.get()).toBe("expired")
  })

  test("a 403 refusal is shown in the dialog, not as a page error", async () => {
    const state = passwordStateCreate(async () =>
      refusalCreate("passwordMeChange", "You cannot change this password.", "passwords.forbidden", 403),
    )
    await submitPassword(state, "any-current")

    expect(state.status.get()).toBe("ready")
    expect(state.errorDetail.get()?.message).toBe("You cannot change this password.")
  })
})

describe("account deletion refusals", () => {
  test("a refused deletion keeps the dialog and its form open with the server message", async () => {
    const adapter = accountDemoAdapterCreate(() => "success")
    const state = createRoot((dispose) => {
      cleanups.push(dispose)
      return accountPageStateCreate({
        adapter: {
          ...adapter,
          deleteAccount: async () =>
            refusalCreate(
              "userDelete",
              "The account cannot be deleted while it owns organizations.",
              "users.conflict",
              409,
            ),
        },
        initialStatus: "loading",
        kind: "delete",
      })
    })
    await state.load(true)
    flush()
    state.deletionDialogOpenSet(true)
    flush()
    state.deletionConfirmation.set(state.user.get()?.email ?? "")
    flush()

    const submitted = state.accountDelete(submitEvent)
    flush()
    state.confirmation.accept()
    await submitted
    flush()

    expect(state.status.get()).toBe("ready")
    expect(state.errorDetail.get()?.message).toBe("The account cannot be deleted while it owns organizations.")
    expect(state.deletionDialogOpen.get()).toBe(true)
    expect(state.deletionConfirmation.get()).toBe(state.user.get()?.email ?? "")
    expect(state.deletionPending.get()).toBe(false)
  })

  test("a lost session during deletion still moves the page to its expired state", async () => {
    const adapter = accountDemoAdapterCreate(() => "success")
    const state = createRoot((dispose) => {
      cleanups.push(dispose)
      return accountPageStateCreate({
        adapter: {
          ...adapter,
          deleteAccount: async () =>
            refusalCreate("userDelete", "Your session has expired. Sign in again.", "sessions.unauthorized", 401),
        },
        initialStatus: "loading",
        kind: "delete",
      })
    })
    await state.load(true)
    flush()
    state.deletionDialogOpenSet(true)
    flush()
    state.deletionConfirmation.set(state.user.get()?.email ?? "")
    flush()

    const submitted = state.accountDelete(submitEvent)
    flush()
    state.confirmation.accept()
    await submitted
    flush()

    expect(state.status.get()).toBe("expired")
  })
})

describe("account refusal details", () => {
  test("a refused password change keeps its code, status and request id for the dialog notice", async () => {
    const failure = resultErrorCodedCreate(
      "passwordMeChange",
      "You cannot change this password.",
      "passwords.forbidden",
      {
        requestId: "req-account-refusal",
      },
    )
    failure.statusCode = 403
    const state = passwordStateCreate(async () => failure)
    await submitPassword(state, "any-current")

    expect(state.errorDetail.get()).toEqual({
      code: "passwords.forbidden",
      message: "You cannot change this password.",
      requestId: "req-account-refusal",
      status: 403,
    })
  })
})
