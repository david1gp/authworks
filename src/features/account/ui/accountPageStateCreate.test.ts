import { afterEach, describe, expect, test } from "bun:test"
import { Window } from "happy-dom"
import { createRoot, flush } from "solid-js"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { passwordPolicyDefaults } from "../../passwords/public/passwordPolicyDefaults.js"
import type { UserExportResponse } from "../../users/public/userExportResponseSchema.js"
import { accountDemoAdapterCreate } from "./accountDemoAdapterCreate.js"
import { accountDemoUserFixture } from "./accountDemoUserFixture.js"
import { accountPageStateCreate } from "./accountPageStateCreate.js"

const cleanups: (() => void)[] = []
const submitEvent = { preventDefault: () => {} } as SubmitEvent

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup()
})

function deletionStateCreate() {
  const adapter = accountDemoAdapterCreate(() => "success")
  let deleteCalls = 0
  const state = createRoot((dispose) => {
    cleanups.push(dispose)
    return accountPageStateCreate({
      adapter: {
        ...adapter,
        deleteAccount: async () => {
          deleteCalls += 1
          return adapter.deleteAccount()
        },
      },
      initialStatus: "loading",
      kind: "delete",
    })
  })
  return { state, deleteCalls: () => deleteCalls }
}

describe("account deletion dialog state", () => {
  test("requires an open dialog, matching email and the existing confirmation before deletion", async () => {
    const { state, deleteCalls } = deletionStateCreate()
    await state.load(true)
    flush()
    state.deletionConfirmation.set(state.user.get()?.email ?? "")
    flush()
    await state.accountDelete(submitEvent)
    flush()
    expect(deleteCalls()).toBe(0)

    state.deletionDialogOpenSet(true)
    flush()
    state.deletionConfirmation.set("wrong@example.com")
    flush()
    await state.accountDelete(submitEvent)
    flush()
    expect(state.validationMessage.get()).toBe("The email address does not match.")
    expect(state.confirmation.open()).toBe(false)
    expect(deleteCalls()).toBe(0)

    state.deletionConfirmation.set(state.user.get()?.email ?? "")
    flush()
    const cancelled = state.accountDelete(submitEvent)
    flush()
    expect(state.confirmation.open()).toBe(true)
    expect(state.deletionPending.get()).toBe(true)
    state.deletionDialogOpenSet(false)
    flush()
    expect(state.deletionDialogOpen.get()).toBe(true)
    state.confirmation.cancel()
    await cancelled
    flush()
    expect(state.deletionPending.get()).toBe(false)
    expect(state.deletionDialogOpen.get()).toBe(true)
    expect(deleteCalls()).toBe(0)

    state.deletionDialogOpenSet(false)
    flush()
    expect(state.deletionConfirmation.get()).toBe("")
    expect(state.validationMessage.get()).toBeUndefined()
    state.deletionDialogOpenSet(true)
    flush()
    expect(state.deletionConfirmation.get()).toBe("")
  })

  test("blocks duplicate submissions while confirming and shows success only after accepting", async () => {
    const { state, deleteCalls } = deletionStateCreate()
    await state.load(true)
    flush()
    state.deletionDialogOpenSet(true)
    flush()
    state.deletionConfirmation.set(state.user.get()?.email ?? "")
    flush()

    const submitted = state.accountDelete(submitEvent)
    flush()
    await state.accountDelete(submitEvent)
    flush()
    expect(state.confirmation.open()).toBe(true)
    state.confirmation.accept()
    await submitted

    flush()
    expect(deleteCalls()).toBe(1)
    expect(state.status.get()).toBe("success")
    expect(state.user.get()?.state).toBe("deleted")
    expect(state.deletionDialogOpen.get()).toBe(false)
    expect(state.deletionConfirmation.get()).toBe("")
  })

  test("keeps the dialog open and shows a refused deletion inside it, then allows a retry", async () => {
    const available = accountDemoAdapterCreate(() => "success")
    const failure = accountDemoAdapterCreate(() => "error")
    const retryState = createRoot((dispose) => {
      cleanups.push(dispose)
      return accountPageStateCreate({
        adapter: { ...available, deleteAccount: failure.deleteAccount },
        initialStatus: "loading",
        kind: "delete",
      })
    })
    await retryState.load(true)
    flush()
    retryState.deletionDialogOpenSet(true)
    flush()
    retryState.deletionConfirmation.set(retryState.user.get()?.email ?? "")
    flush()
    const submitted = retryState.accountDelete(submitEvent)
    flush()
    retryState.confirmation.accept()
    await submitted

    flush()
    expect(retryState.status.get()).toBe("ready")
    expect(retryState.errorDetail.get()?.message).toBeTruthy()
    expect(retryState.deletionPending.get()).toBe(false)
    expect(retryState.deletionDialogOpen.get()).toBe(true)
    expect(retryState.deletionConfirmation.get()).not.toBe("")
    await retryState.load(true)
    flush()
    expect(retryState.status.get()).toBe("ready")
    expect(retryState.deletionDialogOpen.get()).toBe(false)
    expect(retryState.deletionConfirmation.get()).toBe("")
  })
})

describe("account password change", () => {
  test("notifies onPasswordChanged only after a successful password save", async () => {
    const adapter = accountDemoAdapterCreate(() => "success")
    let notifications = 0
    const state = createRoot((dispose) => {
      cleanups.push(dispose)
      return accountPageStateCreate({
        adapter,
        initialStatus: "ready",
        kind: "password",
        onPasswordChanged: () => {
          notifications += 1
        },
      })
    })
    flush()
    state.newPassword.set("new-password-12")
    flush()
    state.confirmPassword.set("new-password-12")
    flush()
    await state.passwordSubmit(submitEvent)
    flush()
    expect(state.status.get()).toBe("success")
    expect(notifications).toBe(1)
  })

  test("names the broken realm rule for a password that passes the old 8-character check, without calling the server", async () => {
    const adapter = accountDemoAdapterCreate(() => "success")
    let updates = 0
    const state = createRoot((dispose) => {
      cleanups.push(dispose)
      return accountPageStateCreate({
        adapter: {
          ...adapter,
          passwordPolicy: async () =>
            resultCreate({ ...passwordPolicyDefaults, minimumLength: 12, requireSymbol: true }),
          updatePassword: async () => {
            updates += 1
            return adapter.updatePassword()
          },
        },
        initialStatus: "ready",
        kind: "password",
      })
    })
    flush()
    state.passwordDialogOpenSet(true)
    state.newPassword.set("Too-short-1")
    state.confirmPassword.set("Too-short-1")
    flush()
    await state.passwordSubmit(submitEvent)
    flush()
    expect(state.validationMessage.get()).toBe("The password must contain at least 12 characters.")
    expect(updates).toBe(0)

    state.newPassword.set("longenough123")
    state.confirmPassword.set("longenough123")
    flush()
    await state.passwordSubmit(submitEvent)
    flush()
    expect(state.validationMessage.get()).toBe("The password must contain a symbol (for example ! or -).")
    expect(updates).toBe(0)

    state.newPassword.set("longenough-123")
    state.confirmPassword.set("longenough-123")
    flush()
    await state.passwordSubmit(submitEvent)
    flush()
    expect(state.validationMessage.get()).toBeUndefined()
    expect(updates).toBe(1)
  })

  test("shows the localized policy message when the server rejects a password as non-compliant", async () => {
    const adapter = accountDemoAdapterCreate(() => "success")
    const state = createRoot((dispose) => {
      cleanups.push(dispose)
      return accountPageStateCreate({
        adapter: {
          ...adapter,
          updatePassword: async () =>
            resultErrorCodedCreate(
              "passwordMeChange",
              "The password does not meet the password policy.",
              "passwords.invalid",
            ),
        },
        initialStatus: "ready",
        kind: "password",
      })
    })
    flush()
    state.newPassword.set("long-enough-pass-1")
    state.confirmPassword.set("long-enough-pass-1")
    flush()
    await state.passwordSubmit(submitEvent)
    flush()
    expect(state.errorDetail.get()?.message).toBe("Choose a password that meets the requirements.")
  })

  test("does not notify onPasswordChanged when the password save fails", async () => {
    const adapter = accountDemoAdapterCreate(() => "error")
    let notifications = 0
    const state = createRoot((dispose) => {
      cleanups.push(dispose)
      return accountPageStateCreate({
        adapter,
        initialStatus: "ready",
        kind: "password",
        onPasswordChanged: () => {
          notifications += 1
        },
      })
    })
    flush()
    state.newPassword.set("new-password-12")
    flush()
    state.confirmPassword.set("new-password-12")
    flush()
    await state.passwordSubmit(submitEvent)
    flush()
    expect(state.status.get()).toBe("error")
    expect(notifications).toBe(0)
  })
})

describe("account export download", () => {
  const exportFixture: UserExportResponse = {
    consents: [],
    emails: [],
    externalIdentities: [],
    memberships: [],
    mfa: { emailOtp: false, passkeyCount: 0, password: true, recoveryCodesAvailable: false, totpEnrolled: false },
    passkeys: [],
    phone: null,
    profile: accountDemoUserFixture.profile,
    sessions: [],
    state: "active",
    userId: accountDemoUserFixture.id,
    userName: accountDemoUserFixture.userName,
  }

  const domInstall = () => {
    const browserWindow = new Window()
    const globalValues = globalThis as unknown as Record<string, unknown>
    const previous = new Map<string, unknown>()
    for (const name of ["document", "window"] as const) {
      previous.set(name, globalValues[name])
      globalValues[name] = name === "document" ? browserWindow.document : browserWindow
    }
    const restore = () => {
      for (const [name, value] of previous) {
        if (value === undefined) delete globalValues[name]
        else globalValues[name] = value
      }
    }
    cleanups.push(restore)
    return restore
  }

  test("downloads the export payload through the adapter exactly once", async () => {
    const restore = domInstall()
    let exportCalls = 0
    const downloaded: string[] = []
    const createdUrls: string[] = []
    const urlGlobals = URL as unknown as { revokeObjectURL?: (url: string) => void }
    const originalRevokeObjectURL = urlGlobals.revokeObjectURL
    const originalCreateObjectURL = URL.createObjectURL.bind(URL)
    URL.createObjectURL = (() => {
      createdUrls.push("blob:account-export")
      return "blob:account-export"
    }) as typeof URL.createObjectURL
    urlGlobals.revokeObjectURL = () => {}
    const originalCreateElement = document.createElement.bind(document)
    document.createElement = ((tagName: string, options?: ElementCreationOptions) => {
      const element = originalCreateElement(tagName, options)
      if (tagName === "a") {
        element.addEventListener("click", () => downloaded.push((element as HTMLAnchorElement).href))
      }
      return element
    }) as typeof document.createElement
    try {
      const adapter = {
        ...accountDemoAdapterCreate(() => "success"),
        exportData: async () => {
          exportCalls += 1
          return resultCreate(exportFixture)
        },
      }
      const state = createRoot((dispose) => {
        cleanups.push(dispose)
        return accountPageStateCreate({ adapter, initialStatus: "ready", kind: "overview" })
      })
      await state.load(true)

      await state.exportDownload()

      flush()
      expect(exportCalls).toBe(1)
      expect(state.exportPending.get()).toBe(false)
      expect(state.exportErrorDetail.get()).toBeUndefined()
      expect(downloaded).toEqual(["blob:account-export"])
      expect(createdUrls).toEqual(["blob:account-export"])
    } finally {
      URL.createObjectURL = originalCreateObjectURL
      if (originalRevokeObjectURL === undefined) delete urlGlobals.revokeObjectURL
      else urlGlobals.revokeObjectURL = originalRevokeObjectURL
      document.createElement = originalCreateElement
      restore()
    }
  })

  test("surfaces adapter failures without downloading", async () => {
    const adapter = {
      ...accountDemoAdapterCreate(() => "success"),
      exportData: async () => resultErrorCodedCreate("accountExportGet", "The export failed.", "users.read-failed"),
    }
    const state = createRoot((dispose) => {
      cleanups.push(dispose)
      return accountPageStateCreate({ adapter, initialStatus: "ready", kind: "overview" })
    })
    await state.load(true)

    await state.exportDownload()

    flush()
    expect(state.exportPending.get()).toBe(false)
    expect(state.exportErrorDetail.get()?.message).toBe("The export failed.")
  })

  test("reports an unavailable export when the adapter has no export transport", async () => {
    const { exportData: _removed, ...adapter } = accountDemoAdapterCreate(() => "success")
    const state = createRoot((dispose) => {
      cleanups.push(dispose)
      return accountPageStateCreate({ adapter, initialStatus: "ready", kind: "overview" })
    })
    await state.load(true)

    await state.exportDownload()

    flush()
    expect(state.exportPending.get()).toBe(false)
    expect(state.exportErrorDetail.get()?.message).toBe("The data export is unavailable right now.")
  })
})

describe("account email verification link", () => {
  test("reopens the add-email dialog on its code step even when other account tiles settle first", async () => {
    const browserWindow = new Window({
      url: "http://login.localhost/account?challengeId=01900000-0000-7000-8000-0000000000c1&realmId=r&token=verification-link-token-0000000000#profile",
    })
    const globalValues = globalThis as unknown as Record<string, unknown>
    const previous = new Map<string, unknown>()
    for (const name of ["document", "window"] as const) {
      previous.set(name, globalValues[name])
      globalValues[name] = name === "document" ? browserWindow.document : browserWindow
    }
    cleanups.push(() => {
      for (const [name, value] of previous) {
        if (value === undefined) delete globalValues[name]
        else globalValues[name] = value
      }
    })
    const adapter = accountDemoAdapterCreate(() => "success")
    const states = createRoot((dispose) => {
      cleanups.push(dispose)
      // The password and delete tiles settle before the overview tile, which also loads the address list.
      const password = accountPageStateCreate({ adapter, kind: "password" })
      const deletion = accountPageStateCreate({ adapter, kind: "delete" })
      const overview = accountPageStateCreate({ adapter, kind: "overview" })
      return { deletion, overview, password }
    })
    states.password.emailVerificationLinkConsume()
    states.deletion.emailVerificationLinkConsume()
    expect(browserWindow.location.search).toContain("token=")
    states.overview.emailVerificationLinkConsume()
    flush()

    expect(states.password.emailAddDialogOpen.get()).toBe(false)
    expect(states.deletion.emailAddDialogOpen.get()).toBe(false)
    expect(states.overview.emailAddDialogOpen.get()).toBe(true)
    expect(states.overview.emailToken.get()).toBe("verification-link-token-0000000000")
    expect(browserWindow.location.search).toBe("?realmId=r")
  })
})
